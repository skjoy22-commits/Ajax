-- 0026_social_publishing_security.sql
-- Security audit fixes for 0025. Privileged scheduler/token RPCs are
-- secret-only (CRON_SECRET is passed by server routes, never the browser);
-- authenticated direct RPC/table access cannot forge publishing state,
-- approval, assets, attempts or provider history. Payment config untouched.

ALTER TABLE public.social_post_targets
  ADD COLUMN IF NOT EXISTS lease_token uuid,
  ADD COLUMN IF NOT EXISTS attempt_limit integer NOT NULL DEFAULT 5 CHECK (attempt_limit >= 1);

-- In-flight claims from before this migration have no lease token; requeue
-- them (attempt history is preserved) so the new complete RPC can own them.
UPDATE public.social_post_targets
SET status='pending', lease_until=NULL, lease_token=NULL, next_attempt_at=now(), updated_at=now()
WHERE status='publishing';

-- Assets that are not own-bucket merchant files (e.g. external URLs) are not
-- publishable; drop the rows (storage files themselves are not deleted).
DELETE FROM public.social_post_assets a
WHERE a.storage_path NOT LIKE a.merchant_id::text || '/%'
   OR a.public_url NOT LIKE 'https://%/storage/v1/object/public/social-media/' || a.storage_path
   OR NOT EXISTS (SELECT 1 FROM storage.objects o
                  WHERE o.bucket_id='social-media' AND o.name=a.storage_path);

-- Approvals not recorded by the merchant owner revert to pending.
UPDATE public.social_posts p SET approval_status='pending',
  approved_by_email=NULL, approved_at=NULL, updated_at=now()
FROM public.merchants m
WHERE m.id=p.merchant_id AND p.approval_status='approved'
  AND lower(COALESCE(p.approved_by_email,'')) <> lower(m.owner_email);

-- ---------------------------------------------------------------------------
-- Internal entitlement helper (no JWT check; callers authorize first).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.social_max_channels(p_merchant_id uuid)
RETURNS integer LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_plan_id text; v_limit integer;
BEGIN
  SELECT s.plan_id INTO v_plan_id FROM public.subscriptions s
  WHERE s.merchant_id=p_merchant_id AND s.status='active' AND s.verified=true
    AND s.plan_id IN ('growth','business') AND s.expires_at > now()
  ORDER BY public.plan_rank(s.plan_id) DESC, s.expires_at DESC LIMIT 1;
  SELECT COALESCE(max_channels,1) INTO v_limit FROM public.plans
  WHERE id=COALESCE(v_plan_id,'free');
  RETURN COALESCE(v_limit,1);
END $$;
REVOKE ALL ON FUNCTION public.social_max_channels(uuid) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- RLS: admin is select-only; writes are owner/manager and post-scoped.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS social_posts_all ON public.social_posts;
DROP POLICY IF EXISTS social_posts_select ON public.social_posts;
CREATE POLICY social_posts_select ON public.social_posts FOR SELECT TO authenticated
  USING (public.has_merchant_access(merchant_id, ARRAY['owner','manager']) OR public.admin_is_admin());
DROP POLICY IF EXISTS social_posts_insert ON public.social_posts;
CREATE POLICY social_posts_insert ON public.social_posts FOR INSERT TO authenticated
  WITH CHECK (public.has_merchant_access(merchant_id, ARRAY['owner','manager']));
DROP POLICY IF EXISTS social_posts_update ON public.social_posts;
CREATE POLICY social_posts_update ON public.social_posts FOR UPDATE TO authenticated
  USING (public.has_merchant_access(merchant_id, ARRAY['owner','manager']))
  WITH CHECK (public.has_merchant_access(merchant_id, ARRAY['owner','manager']));
DROP POLICY IF EXISTS social_posts_delete ON public.social_posts;
CREATE POLICY social_posts_delete ON public.social_posts FOR DELETE TO authenticated
  USING (public.has_merchant_access(merchant_id, ARRAY['owner','manager'])
         AND status IN ('draft','scheduled','cancelled'));

DROP POLICY IF EXISTS social_variants_all ON public.social_post_variants;
DROP POLICY IF EXISTS social_variants_select ON public.social_post_variants;
CREATE POLICY social_variants_select ON public.social_post_variants FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.social_posts p WHERE p.id=post_id
    AND (public.has_merchant_access(p.merchant_id, ARRAY['owner','manager']) OR public.admin_is_admin())));
DROP POLICY IF EXISTS social_variants_write ON public.social_post_variants;
CREATE POLICY social_variants_write ON public.social_post_variants FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.social_posts p WHERE p.id=post_id
    AND p.status IN ('draft','scheduled','cancelled')
    AND public.has_merchant_access(p.merchant_id, ARRAY['owner','manager'])))
  WITH CHECK (EXISTS (SELECT 1 FROM public.social_posts p WHERE p.id=post_id
    AND p.status IN ('draft','scheduled','cancelled')
    AND public.has_merchant_access(p.merchant_id, ARRAY['owner','manager'])));

DROP POLICY IF EXISTS social_assets_all ON public.social_post_assets;
DROP POLICY IF EXISTS social_assets_select ON public.social_post_assets;
CREATE POLICY social_assets_select ON public.social_post_assets FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.social_posts p WHERE p.id=post_id AND p.merchant_id=merchant_id
    AND (public.has_merchant_access(p.merchant_id, ARRAY['owner','manager']) OR public.admin_is_admin())));
DROP POLICY IF EXISTS social_assets_write ON public.social_post_assets;
CREATE POLICY social_assets_write ON public.social_post_assets FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.social_posts p WHERE p.id=post_id AND p.merchant_id=merchant_id
    AND p.status IN ('draft','scheduled','cancelled')
    AND public.has_merchant_access(p.merchant_id, ARRAY['owner','manager'])))
  WITH CHECK (EXISTS (SELECT 1 FROM public.social_posts p WHERE p.id=post_id AND p.merchant_id=merchant_id
    AND p.status IN ('draft','scheduled','cancelled')
    AND public.has_merchant_access(p.merchant_id, ARRAY['owner','manager'])));

DROP POLICY IF EXISTS social_targets_delete ON public.social_post_targets;
CREATE POLICY social_targets_delete ON public.social_post_targets FOR DELETE TO authenticated
  USING (public.has_merchant_access(merchant_id, ARRAY['owner','manager'])
    AND attempts=0 AND provider_post_id IS NULL
    AND EXISTS (SELECT 1 FROM public.social_posts p WHERE p.id=post_id
                AND p.status IN ('draft','scheduled','cancelled')));
REVOKE UPDATE ON public.social_post_targets FROM authenticated;
REVOKE ALL ON public.social_publish_attempts FROM anon, authenticated;
GRANT SELECT ON public.social_publish_attempts TO authenticated;

-- ---------------------------------------------------------------------------
-- Post insert/update guards: approval, forgery, immutability, locking.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_social_post_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_actor text := public.current_user_email(); v_role text;
BEGIN
  IF COALESCE(auth.role(),' ')='service_role'
     OR COALESCE(current_setting('ajax.internal', true),'')='1' THEN RETURN NEW; END IF;
  v_role := public.merchant_role(NEW.merchant_id);
  IF v_actor IS NULL OR v_role NOT IN ('owner','manager') THEN
    RAISE EXCEPTION 'owner or manager access required' USING ERRCODE='42501';
  END IF;
  IF NEW.status NOT IN ('draft','scheduled') THEN
    RAISE EXCEPTION 'publishing state is server controlled' USING ERRCODE='42501';
  END IF;
  NEW.created_by_email := v_actor;
  NEW.published_at := NULL;
  NEW.created_at := now(); NEW.updated_at := now();
  IF v_role <> 'owner' THEN
    -- Non-owner create/duplicate is pending only.
    NEW.approval_status := 'pending'; NEW.approved_by_email := NULL; NEW.approved_at := NULL;
  ELSIF NEW.approval_status='approved' THEN
    NEW.approved_by_email := v_actor; NEW.approved_at := now();
  ELSE
    NEW.approved_by_email := NULL; NEW.approved_at := NULL;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_social_post_insert ON public.social_posts;
CREATE TRIGGER guard_social_post_insert BEFORE INSERT ON public.social_posts
  FOR EACH ROW EXECUTE FUNCTION public.guard_social_post_insert();

CREATE OR REPLACE FUNCTION public.guard_social_post_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_actor text := public.current_user_email(); v_role text;
BEGIN
  IF COALESCE(auth.role(),' ')='service_role'
     OR COALESCE(current_setting('ajax.internal', true),'')='1' THEN
    NEW.updated_at := now(); RETURN NEW;
  END IF;
  v_role := public.merchant_role(OLD.merchant_id);
  IF v_actor IS NULL OR v_role NOT IN ('owner','manager') THEN
    RAISE EXCEPTION 'owner or manager access required' USING ERRCODE='42501';
  END IF;
  IF OLD.status IN ('publishing','published','partial') THEN
    RAISE EXCEPTION 'post is locked while publishing or after publication' USING ERRCODE='42501';
  END IF;
  IF NEW.merchant_id IS DISTINCT FROM OLD.merchant_id
     OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
     OR NEW.created_by_email IS DISTINCT FROM OLD.created_by_email
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.published_at IS DISTINCT FROM OLD.published_at THEN
    RAISE EXCEPTION 'immutable social post field' USING ERRCODE='42501';
  END IF;
  IF NEW.status NOT IN ('draft','scheduled','cancelled') THEN
    RAISE EXCEPTION 'publishing state is server controlled' USING ERRCODE='42501';
  END IF;
  IF OLD.status='failed' AND NEW.status <> 'cancelled'
     AND (NEW.title,NEW.caption,NEW.link_url,NEW.hashtags,NEW.scheduled_at)
         IS DISTINCT FROM (OLD.title,OLD.caption,OLD.link_url,OLD.hashtags,OLD.scheduled_at) THEN
    RAISE EXCEPTION 'failed posts keep their history; duplicate to edit or retry' USING ERRCODE='42501';
  END IF;
  IF v_role <> 'owner' THEN
    -- Any non-owner edit returns the post to pending; approval is owner-only.
    NEW.approval_status := 'pending'; NEW.approved_by_email := NULL; NEW.approved_at := NULL;
  ELSIF NEW.approval_status IS DISTINCT FROM OLD.approval_status THEN
    IF NEW.approval_status='approved' THEN
      NEW.approved_by_email := v_actor; NEW.approved_at := now();
    ELSE
      NEW.approved_by_email := NULL; NEW.approved_at := NULL;
    END IF;
  ELSE
    NEW.approved_by_email := OLD.approved_by_email; NEW.approved_at := OLD.approved_at;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_social_post_update ON public.social_posts;
CREATE TRIGGER guard_social_post_update BEFORE UPDATE ON public.social_posts
  FOR EACH ROW EXECUTE FUNCTION public.guard_social_post_update();

-- ---------------------------------------------------------------------------
-- Asset guard: own social-media bucket file only, metadata is authoritative.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_social_asset_write()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_post public.social_posts%ROWTYPE; v_meta jsonb; v_mime text; v_size bigint;
BEGIN
  SELECT * INTO v_post FROM public.social_posts WHERE id=NEW.post_id;
  IF NOT FOUND OR v_post.merchant_id <> NEW.merchant_id THEN
    RAISE EXCEPTION 'asset post does not belong to merchant' USING ERRCODE='42501';
  END IF;
  IF COALESCE(current_setting('ajax.internal', true),'') <> '1'
     AND v_post.status NOT IN ('draft','scheduled','cancelled') THEN
    RAISE EXCEPTION 'assets are locked while publishing or after publication' USING ERRCODE='42501';
  END IF;
  IF NEW.storage_path NOT LIKE NEW.merchant_id::text || '/%'
     OR substring(NEW.storage_path FROM length(NEW.merchant_id::text)+2)
        !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.[a-z0-9]{2,5}$' THEN
    RAISE EXCEPTION 'media must be an uploaded merchant file' USING ERRCODE='22023';
  END IF;
  IF NEW.public_url NOT LIKE 'https://%/storage/v1/object/public/social-media/' || NEW.storage_path
     OR NEW.public_url ~ '[?#]' THEN
    RAISE EXCEPTION 'media URL must match the uploaded file' USING ERRCODE='22023';
  END IF;
  SELECT metadata INTO v_meta FROM storage.objects
  WHERE bucket_id='social-media' AND name=NEW.storage_path;
  IF v_meta IS NULL THEN
    RAISE EXCEPTION 'uploaded media file not found' USING ERRCODE='22023';
  END IF;
  v_mime := v_meta->>'mimetype';
  v_size := NULLIF(v_meta->>'size','')::bigint;
  IF v_mime NOT IN ('image/jpeg','image/png','image/webp','image/gif',
                    'video/mp4','video/quicktime','video/webm','application/pdf')
     OR v_size IS NULL OR v_size <= 0 OR v_size > 104857600 THEN
    RAISE EXCEPTION 'uploaded media type or size is not allowed' USING ERRCODE='22023';
  END IF;
  NEW.mime_type := v_mime;
  NEW.size_bytes := v_size;
  NEW.media_type := CASE WHEN v_mime LIKE 'image/%' THEN 'image'
                         WHEN v_mime LIKE 'video/%' THEN 'video' ELSE 'document' END;
  NEW.file_name := left(COALESCE(NEW.file_name,''),240);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_social_asset_write ON public.social_post_assets;
CREATE TRIGGER guard_social_asset_write BEFORE INSERT OR UPDATE ON public.social_post_assets
  FOR EACH ROW EXECUTE FUNCTION public.guard_social_asset_write();

CREATE OR REPLACE FUNCTION public.guard_social_variant_write()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_status text;
BEGIN
  SELECT status INTO v_status FROM public.social_posts WHERE id=NEW.post_id;
  IF v_status IS NULL THEN RAISE EXCEPTION 'post not found' USING ERRCODE='P0002'; END IF;
  IF COALESCE(current_setting('ajax.internal', true),'') <> '1'
     AND v_status NOT IN ('draft','scheduled','cancelled') THEN
    RAISE EXCEPTION 'post content is locked while publishing or after publication' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_social_variant_write ON public.social_post_variants;
CREATE TRIGGER guard_social_variant_write BEFORE INSERT OR UPDATE ON public.social_post_variants
  FOR EACH ROW EXECUTE FUNCTION public.guard_social_variant_write();

CREATE OR REPLACE FUNCTION public.guard_social_target_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_post public.social_posts%ROWTYPE;
BEGIN
  SELECT * INTO v_post FROM public.social_posts WHERE id=NEW.post_id;
  IF NOT FOUND OR v_post.merchant_id <> NEW.merchant_id THEN
    RAISE EXCEPTION 'target post does not belong to merchant' USING ERRCODE='42501';
  END IF;
  IF COALESCE(current_setting('ajax.internal', true),'') <> '1'
     AND v_post.status NOT IN ('draft','scheduled','cancelled') THEN
    RAISE EXCEPTION 'targets are locked while publishing or after publication' USING ERRCODE='42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.social_connections c
                 WHERE c.id=NEW.connection_id AND c.merchant_id=NEW.merchant_id
                   AND c.platform=NEW.platform AND c.status='connected') THEN
    RAISE EXCEPTION 'selected account is not connected' USING ERRCODE='22023';
  END IF;
  -- Direct inserts can never forge provider/attempt/lease history.
  NEW.status := 'pending'; NEW.provider_post_id := NULL; NEW.provider_post_url := NULL;
  NEW.provider_container_id := NULL; NEW.attempts := 0; NEW.attempt_limit := 5;
  NEW.next_attempt_at := NULL; NEW.lease_until := NULL; NEW.lease_token := NULL;
  NEW.last_error_code := NULL; NEW.last_error_message := NULL; NEW.published_at := NULL;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_social_target_insert ON public.social_post_targets;
CREATE TRIGGER guard_social_target_insert BEFORE INSERT ON public.social_post_targets
  FOR EACH ROW EXECUTE FUNCTION public.guard_social_target_insert();

REVOKE ALL ON FUNCTION public.guard_social_post_insert(), public.guard_social_post_update(),
  public.guard_social_asset_write(), public.guard_social_variant_write(),
  public.guard_social_target_insert() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Atomic save / duplicate / cancel / retry (actor-checked, history-safe).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.social_save_post(
  p_merchant_id uuid, p_post_id uuid, p_payload jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE
  v_actor text := public.current_user_email(); v_role text;
  v_post public.social_posts%ROWTYPE; v_item jsonb; v_conn uuid;
  v_connections uuid[]; v_assets jsonb := COALESCE(p_payload->'assets','[]'::jsonb);
  v_variants jsonb := COALESCE(p_payload->'variants','{}'::jsonb);
BEGIN
  v_role := public.merchant_role(p_merchant_id);
  IF v_actor IS NULL OR v_role NOT IN ('owner','manager') THEN
    RAISE EXCEPTION 'owner or manager access required' USING ERRCODE='42501';
  END IF;
  IF jsonb_typeof(p_payload) <> 'object' OR jsonb_typeof(v_assets) <> 'array'
     OR jsonb_array_length(v_assets) > 10 OR jsonb_typeof(v_variants) <> 'object' THEN
    RAISE EXCEPTION 'invalid post payload' USING ERRCODE='22023';
  END IF;
  SELECT COALESCE(array_agg(DISTINCT x::uuid),'{}') INTO v_connections
  FROM jsonb_array_elements_text(COALESCE(p_payload->'connection_ids','[]'::jsonb)) AS x;
  IF cardinality(v_connections) > 20 THEN
    RAISE EXCEPTION 'too many accounts selected' USING ERRCODE='22023';
  END IF;
  FOREACH v_conn IN ARRAY v_connections LOOP
    IF NOT EXISTS (SELECT 1 FROM public.social_connections
                   WHERE id=v_conn AND merchant_id=p_merchant_id AND status='connected') THEN
      RAISE EXCEPTION 'selected account is not connected' USING ERRCODE='22023';
    END IF;
  END LOOP;

  IF p_post_id IS NOT NULL THEN
    SELECT * INTO v_post FROM public.social_posts
    WHERE id=p_post_id AND merchant_id=p_merchant_id FOR UPDATE;
    IF NOT FOUND OR v_post.status NOT IN ('draft','scheduled','cancelled') THEN
      RAISE EXCEPTION 'this post can no longer be edited' USING ERRCODE='42501';
    END IF;
    IF EXISTS (SELECT 1 FROM public.social_post_targets
               WHERE post_id=p_post_id AND (attempts>0 OR provider_post_id IS NOT NULL)) THEN
      RAISE EXCEPTION 'post has publishing history; duplicate it to edit' USING ERRCODE='42501';
    END IF;
    DELETE FROM public.social_post_targets WHERE post_id=p_post_id;
    DELETE FROM public.social_post_assets WHERE post_id=p_post_id;
    DELETE FROM public.social_post_variants WHERE post_id=p_post_id;
    UPDATE public.social_posts SET
      title=left(COALESCE(p_payload->>'title',''),240),
      caption=left(COALESCE(p_payload->>'caption',''),10000),
      link_url=NULLIF(p_payload->>'link_url',''),
      hashtags=COALESCE(ARRAY(SELECT jsonb_array_elements_text(COALESCE(p_payload->'hashtags','[]'::jsonb))),'{}'),
      status=CASE WHEN p_payload->>'status'='scheduled' THEN 'scheduled' ELSE 'draft' END,
      approval_status=CASE WHEN p_payload->>'approval_status'='pending' THEN 'pending' ELSE 'approved' END,
      scheduled_at=NULLIF(p_payload->>'scheduled_at','')::timestamptz
    WHERE id=p_post_id RETURNING * INTO v_post;
  ELSE
    INSERT INTO public.social_posts(merchant_id,title,caption,link_url,hashtags,status,
      approval_status,scheduled_at,idempotency_key,created_by_email)
    VALUES(p_merchant_id,left(COALESCE(p_payload->>'title',''),240),
      left(COALESCE(p_payload->>'caption',''),10000),NULLIF(p_payload->>'link_url',''),
      COALESCE(ARRAY(SELECT jsonb_array_elements_text(COALESCE(p_payload->'hashtags','[]'::jsonb))),'{}'),
      CASE WHEN p_payload->>'status'='scheduled' THEN 'scheduled' ELSE 'draft' END,
      CASE WHEN p_payload->>'approval_status'='pending' THEN 'pending' ELSE 'approved' END,
      NULLIF(p_payload->>'scheduled_at','')::timestamptz,gen_random_uuid()::text,v_actor)
    RETURNING * INTO v_post;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(v_assets) LOOP
    INSERT INTO public.social_post_assets(post_id,merchant_id,storage_path,public_url,
      media_type,mime_type,file_name,size_bytes,sort_order)
    VALUES(v_post.id,p_merchant_id,v_item->>'storage_path',v_item->>'public_url',
      COALESCE(v_item->>'media_type','image'),COALESCE(v_item->>'mime_type','image/jpeg'),
      left(COALESCE(v_item->>'file_name',''),240),0,
      COALESCE((v_item->>'sort_order')::integer,0));
  END LOOP;
  FOR v_item IN SELECT jsonb_build_object('platform',key,'caption',value)
                FROM jsonb_each_text(v_variants) WHERE btrim(value) <> '' LOOP
    IF v_item->>'platform' NOT IN ('facebook','instagram','linkedin') THEN
      RAISE EXCEPTION 'invalid variant platform' USING ERRCODE='22023';
    END IF;
    INSERT INTO public.social_post_variants(post_id,platform,caption,link_url)
    VALUES(v_post.id,v_item->>'platform',left(v_item->>'caption',10000),
           NULLIF(p_payload->>'link_url',''));
  END LOOP;
  INSERT INTO public.social_post_targets(post_id,merchant_id,connection_id,platform,idempotency_key)
  SELECT v_post.id,p_merchant_id,c.id,c.platform,v_post.id::text||':'||c.id::text
  FROM public.social_connections c WHERE c.id=ANY(v_connections);

  SELECT * INTO v_post FROM public.social_posts WHERE id=v_post.id;
  RETURN jsonb_build_object('post_id',v_post.id,'status',v_post.status,
                            'approval_status',v_post.approval_status);
END $$;

CREATE OR REPLACE FUNCTION public.social_duplicate_post(p_post_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_actor text := public.current_user_email(); v_src public.social_posts%ROWTYPE; v_id uuid;
BEGIN
  SELECT * INTO v_src FROM public.social_posts WHERE id=p_post_id;
  IF NOT FOUND OR v_actor IS NULL
     OR public.merchant_role(v_src.merchant_id) NOT IN ('owner','manager') THEN
    RAISE EXCEPTION 'post unavailable' USING ERRCODE='42501';
  END IF;
  INSERT INTO public.social_posts(merchant_id,title,caption,link_url,hashtags,status,
    approval_status,scheduled_at,idempotency_key,created_by_email)
  VALUES(v_src.merchant_id,left(COALESCE(NULLIF(v_src.title,''),'Untitled')||' (copy)',240),
    v_src.caption,v_src.link_url,v_src.hashtags,'draft','approved',NULL,
    gen_random_uuid()::text,v_actor)
  RETURNING id INTO v_id;
  INSERT INTO public.social_post_assets(post_id,merchant_id,storage_path,public_url,
    media_type,mime_type,file_name,size_bytes,sort_order)
  SELECT v_id,merchant_id,storage_path,public_url,media_type,mime_type,file_name,size_bytes,sort_order
  FROM public.social_post_assets WHERE post_id=p_post_id;
  INSERT INTO public.social_post_variants(post_id,platform,caption,link_url)
  SELECT v_id,platform,caption,link_url FROM public.social_post_variants WHERE post_id=p_post_id;
  INSERT INTO public.social_post_targets(post_id,merchant_id,connection_id,platform,idempotency_key)
  SELECT v_id,t.merchant_id,t.connection_id,t.platform,v_id::text||':'||t.connection_id::text
  FROM public.social_post_targets t
  JOIN public.social_connections c ON c.id=t.connection_id AND c.status='connected'
  WHERE t.post_id=p_post_id;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.social_cancel_post(p_post_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_post public.social_posts%ROWTYPE;
BEGIN
  SELECT * INTO v_post FROM public.social_posts WHERE id=p_post_id FOR UPDATE;
  IF NOT FOUND OR public.current_user_email() IS NULL
     OR public.merchant_role(v_post.merchant_id) NOT IN ('owner','manager') THEN
    RAISE EXCEPTION 'post unavailable' USING ERRCODE='42501';
  END IF;
  IF v_post.status IN ('publishing','published','partial') THEN
    RAISE EXCEPTION 'this post can no longer be cancelled' USING ERRCODE='42501';
  END IF;
  PERFORM set_config('ajax.internal','1',true);
  UPDATE public.social_posts SET status='cancelled',scheduled_at=NULL,updated_at=now()
  WHERE id=p_post_id;
  UPDATE public.social_post_targets SET status='cancelled',lease_until=NULL,lease_token=NULL,
    next_attempt_at=NULL,updated_at=now()
  WHERE post_id=p_post_id AND status IN ('pending','failed');
  PERFORM set_config('ajax.internal','',true);
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.social_retry_post(p_post_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_post public.social_posts%ROWTYPE; v_count integer;
BEGIN
  SELECT * INTO v_post FROM public.social_posts WHERE id=p_post_id FOR UPDATE;
  IF NOT FOUND OR public.current_user_email() IS NULL
     OR public.merchant_role(v_post.merchant_id) NOT IN ('owner','manager') THEN
    RAISE EXCEPTION 'post unavailable' USING ERRCODE='42501';
  END IF;
  IF v_post.status NOT IN ('failed','partial') OR v_post.approval_status <> 'approved' THEN
    RAISE EXCEPTION 'only an approved failed or partial post can be retried' USING ERRCODE='42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.social_post_targets t
             JOIN public.social_connections c ON c.id=t.connection_id
             WHERE t.post_id=p_post_id AND t.status='failed' AND c.status <> 'connected') THEN
    RAISE EXCEPTION 'reconnect the account before retrying' USING ERRCODE='42501';
  END IF;
  PERFORM set_config('ajax.internal','1',true);
  -- Only failed targets requeue; published targets and attempt history stay.
  UPDATE public.social_post_targets SET status='pending',next_attempt_at=NULL,
    lease_until=NULL,lease_token=NULL,attempt_limit=attempts+5,updated_at=now()
  WHERE post_id=p_post_id AND status='failed';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count=0 THEN RAISE EXCEPTION 'no failed target to retry' USING ERRCODE='P0002'; END IF;
  UPDATE public.social_posts SET status='scheduled',scheduled_at=now(),updated_at=now()
  WHERE id=p_post_id;
  PERFORM set_config('ajax.internal','',true);
  RETURN v_count;
END $$;

-- ---------------------------------------------------------------------------
-- Pending accounts: actor-bound, entitlement locked, expired cleaned.
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.social_stage_pending_accounts(uuid,jsonb);
CREATE OR REPLACE FUNCTION public.social_stage_pending_accounts(
  p_merchant_id uuid, p_accounts jsonb, p_secret text
) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_actor text := public.current_user_email(); v_count integer := 0; v_item jsonb;
BEGIN
  IF NOT public.social_scheduler_authorized(p_secret) THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501';
  END IF;
  IF v_actor IS NULL OR NOT public.has_merchant_access(p_merchant_id, ARRAY['owner','manager']) THEN
    RAISE EXCEPTION 'owner or manager access required' USING ERRCODE='42501';
  END IF;
  IF jsonb_typeof(p_accounts) <> 'array' OR jsonb_array_length(p_accounts) > 50 THEN
    RAISE EXCEPTION 'invalid accounts' USING ERRCODE='22023';
  END IF;
  DELETE FROM public.social_oauth_pending_accounts WHERE expires_at < now();
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_accounts) LOOP
    IF NOT ((v_item->>'platform'='facebook' AND v_item->>'account_type'='facebook_page')
         OR (v_item->>'platform'='instagram' AND v_item->>'account_type'='instagram_professional')
         OR (v_item->>'platform'='linkedin' AND v_item->>'account_type' IN ('linkedin_person','linkedin_organization')))
       OR COALESCE(v_item->>'encrypted_access_token','') NOT LIKE 'v1.%'
       OR (v_item->>'encrypted_refresh_token' IS NOT NULL AND v_item->>'encrypted_refresh_token' NOT LIKE 'v1.%')
       OR length(COALESCE(v_item->'metadata','{}'::jsonb)::text) > 8192
       OR (v_item->>'avatar_url' IS NOT NULL AND v_item->>'avatar_url' !~ '^https://')
       OR (v_item->>'profile_url' IS NOT NULL AND v_item->>'profile_url' !~ '^https://') THEN
      RAISE EXCEPTION 'invalid pending account' USING ERRCODE='22023';
    END IF;
    INSERT INTO public.social_oauth_pending_accounts(
      merchant_id,actor_email,platform,provider_account_id,provider_user_id,account_type,
      display_name,username,avatar_url,profile_url,scopes,token_expires_at,refresh_expires_at,
      encrypted_access_token,encrypted_refresh_token,metadata,expires_at)
    VALUES(p_merchant_id,v_actor,v_item->>'platform',left(v_item->>'provider_account_id',160),
      left(v_item->>'provider_user_id',160),v_item->>'account_type',
      left(v_item->>'display_name',240),left(v_item->>'username',160),v_item->>'avatar_url',
      v_item->>'profile_url',
      COALESCE(ARRAY(SELECT left(x,80) FROM jsonb_array_elements_text(COALESCE(v_item->'scopes','[]'::jsonb)) x LIMIT 20),'{}'),
      NULLIF(v_item->>'token_expires_at','')::timestamptz,
      NULLIF(v_item->>'refresh_expires_at','')::timestamptz,
      v_item->>'encrypted_access_token',v_item->>'encrypted_refresh_token',
      COALESCE(v_item->'metadata','{}'::jsonb),now()+interval '30 minutes')
    ON CONFLICT (merchant_id,platform,provider_account_id) DO UPDATE SET
      actor_email=EXCLUDED.actor_email,provider_user_id=EXCLUDED.provider_user_id,
      account_type=EXCLUDED.account_type,display_name=EXCLUDED.display_name,
      username=EXCLUDED.username,avatar_url=EXCLUDED.avatar_url,profile_url=EXCLUDED.profile_url,
      scopes=EXCLUDED.scopes,token_expires_at=EXCLUDED.token_expires_at,
      refresh_expires_at=EXCLUDED.refresh_expires_at,
      encrypted_access_token=EXCLUDED.encrypted_access_token,
      encrypted_refresh_token=EXCLUDED.encrypted_refresh_token,metadata=EXCLUDED.metadata,
      expires_at=EXCLUDED.expires_at,created_at=now();
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END $$;

CREATE OR REPLACE FUNCTION public.social_list_pending_accounts(p_merchant_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_actor text := public.current_user_email();
BEGIN
  IF v_actor IS NULL OR NOT public.has_merchant_access(p_merchant_id, ARRAY['owner','manager']) THEN
    RAISE EXCEPTION 'owner or manager access required' USING ERRCODE='42501';
  END IF;
  DELETE FROM public.social_oauth_pending_accounts WHERE expires_at < now();
  RETURN COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'id',id,'platform',platform,'provider_account_id',provider_account_id,'account_type',account_type,
    'display_name',display_name,'username',username,'avatar_url',avatar_url,'profile_url',profile_url,
    'scopes',scopes,'token_expires_at',token_expires_at,'expires_at',expires_at)
    ORDER BY platform,display_name)
    FROM public.social_oauth_pending_accounts
    WHERE merchant_id=p_merchant_id AND lower(actor_email)=v_actor AND expires_at>now()),'[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.social_select_pending_account(p_pending_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE
  v_pending public.social_oauth_pending_accounts%ROWTYPE;
  v_actor text := public.current_user_email();
  v_connection_id uuid; v_limit integer; v_connected integer;
BEGIN
  SELECT * INTO v_pending FROM public.social_oauth_pending_accounts WHERE id=p_pending_id FOR UPDATE;
  IF NOT FOUND OR v_pending.expires_at<=now() OR v_actor IS NULL
     OR lower(v_pending.actor_email) <> v_actor
     OR NOT public.has_merchant_access(v_pending.merchant_id, ARRAY['owner','manager']) THEN
    RAISE EXCEPTION 'pending account unavailable' USING ERRCODE='42501';
  END IF;
  -- Serialize entitlement checks per merchant so parallel selects cannot
  -- both pass the channel limit.
  PERFORM 1 FROM public.merchants WHERE id=v_pending.merchant_id FOR UPDATE;
  DELETE FROM public.social_oauth_pending_accounts
  WHERE merchant_id=v_pending.merchant_id AND expires_at < now() AND id <> v_pending.id;
  v_limit := public.social_max_channels(v_pending.merchant_id);
  SELECT count(*) INTO v_connected FROM public.social_connections
  WHERE merchant_id=v_pending.merchant_id AND status='connected'
    AND NOT (platform=v_pending.platform AND provider_account_id=v_pending.provider_account_id);
  IF v_connected >= v_limit THEN
    RAISE EXCEPTION 'social channel limit reached for current plan' USING ERRCODE='P0001';
  END IF;
  INSERT INTO public.social_connections(
    merchant_id,platform,provider_account_id,provider_user_id,account_type,display_name,username,
    avatar_url,profile_url,status,scopes,token_expires_at,refresh_expires_at,last_sync_at,
    connected_by_email,metadata,updated_at)
  VALUES(v_pending.merchant_id,v_pending.platform,v_pending.provider_account_id,v_pending.provider_user_id,
    v_pending.account_type,v_pending.display_name,v_pending.username,v_pending.avatar_url,v_pending.profile_url,
    'connected',v_pending.scopes,v_pending.token_expires_at,v_pending.refresh_expires_at,now(),v_actor,
    v_pending.metadata,now())
  ON CONFLICT (merchant_id,platform,provider_account_id) DO UPDATE SET
    provider_user_id=EXCLUDED.provider_user_id,account_type=EXCLUDED.account_type,
    display_name=EXCLUDED.display_name,username=EXCLUDED.username,avatar_url=EXCLUDED.avatar_url,
    profile_url=EXCLUDED.profile_url,status='connected',scopes=EXCLUDED.scopes,
    token_expires_at=EXCLUDED.token_expires_at,refresh_expires_at=EXCLUDED.refresh_expires_at,
    last_sync_at=now(),last_error_code=NULL,last_error_message=NULL,
    connected_by_email=EXCLUDED.connected_by_email,metadata=EXCLUDED.metadata,updated_at=now()
  RETURNING id INTO v_connection_id;
  INSERT INTO public.social_connection_secrets(connection_id,encrypted_access_token,encrypted_refresh_token,updated_at)
  VALUES(v_connection_id,v_pending.encrypted_access_token,v_pending.encrypted_refresh_token,now())
  ON CONFLICT (connection_id) DO UPDATE SET encrypted_access_token=EXCLUDED.encrypted_access_token,
    encrypted_refresh_token=EXCLUDED.encrypted_refresh_token,updated_at=now();
  DELETE FROM public.social_oauth_pending_accounts WHERE id=v_pending.id;
  INSERT INTO public.audit_log(merchant_id,actor,action,meta)
  VALUES(v_pending.merchant_id,v_actor,'social_account_connected',jsonb_build_object(
    'platform',v_pending.platform,'account_type',v_pending.account_type,'connection_id',v_connection_id));
  RETURN v_connection_id;
END $$;

DROP FUNCTION IF EXISTS public.social_get_connection_secret(uuid);
CREATE OR REPLACE FUNCTION public.social_get_connection_secret(p_connection_id uuid, p_secret text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_conn public.social_connections%ROWTYPE; v_secret public.social_connection_secrets%ROWTYPE;
BEGIN
  IF NOT public.social_scheduler_authorized(p_secret) THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501';
  END IF;
  SELECT * INTO v_conn FROM public.social_connections WHERE id=p_connection_id;
  IF NOT FOUND OR NOT public.has_merchant_access(v_conn.merchant_id, ARRAY['owner','manager']) THEN
    RAISE EXCEPTION 'connection unavailable' USING ERRCODE='42501';
  END IF;
  SELECT * INTO v_secret FROM public.social_connection_secrets WHERE connection_id=p_connection_id;
  RETURN jsonb_build_object('platform',v_conn.platform,'provider_account_id',v_conn.provider_account_id,
    'provider_user_id',v_conn.provider_user_id,'account_type',v_conn.account_type,
    'encrypted_access_token',v_secret.encrypted_access_token,
    'encrypted_refresh_token',v_secret.encrypted_refresh_token);
END $$;

CREATE OR REPLACE FUNCTION public.social_disconnect_connection(p_connection_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_conn public.social_connections%ROWTYPE; v_actor text := public.current_user_email();
BEGIN
  SELECT * INTO v_conn FROM public.social_connections WHERE id=p_connection_id FOR UPDATE;
  IF NOT FOUND OR v_actor IS NULL
     OR NOT public.has_merchant_access(v_conn.merchant_id, ARRAY['owner','manager']) THEN
    RAISE EXCEPTION 'connection unavailable' USING ERRCODE='42501';
  END IF;
  -- Local disconnect only: provider permission is the account owner's to
  -- revoke in platform settings (whole-app revoke would break other
  -- merchants sharing the same provider user).
  DELETE FROM public.social_connection_secrets WHERE connection_id=p_connection_id;
  UPDATE public.social_connections SET status='revoked',scopes='{}',metadata='{}'::jsonb,
    last_error_code=NULL,last_error_message=NULL,updated_at=now() WHERE id=p_connection_id;
  UPDATE public.social_post_targets SET status='cancelled',lease_until=NULL,lease_token=NULL,
    next_attempt_at=NULL,updated_at=now()
  WHERE connection_id=p_connection_id AND status IN ('pending','failed','publishing');
  INSERT INTO public.audit_log(merchant_id,actor,action,meta)
  VALUES(v_conn.merchant_id,v_actor,'social_account_disconnected',jsonb_build_object(
    'platform',v_conn.platform,'connection_id',p_connection_id));
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.social_delete_provider_user(
  p_platform text, p_provider_user_id text, p_secret text
) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_count integer;
BEGIN
  IF NOT public.social_scheduler_authorized(p_secret) THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501';
  END IF;
  IF p_platform NOT IN ('facebook','instagram','linkedin')
     OR COALESCE(p_provider_user_id,'')='' THEN
    RAISE EXCEPTION 'invalid provider user' USING ERRCODE='22023';
  END IF;
  WITH affected AS (
    UPDATE public.social_connections SET status='revoked',display_name='Deleted account',
      username=NULL,avatar_url=NULL,profile_url=NULL,scopes='{}',metadata='{}'::jsonb,
      connected_by_email=NULL,last_error_code=NULL,last_error_message=NULL,updated_at=now()
    WHERE platform=p_platform AND provider_user_id=p_provider_user_id RETURNING id,merchant_id
  ), cancelled AS (
    UPDATE public.social_post_targets SET status='cancelled',lease_until=NULL,lease_token=NULL,
      next_attempt_at=NULL,updated_at=now()
    WHERE connection_id IN (SELECT id FROM affected)
      AND status IN ('pending','failed','publishing') RETURNING id
  ), deleted AS (
    DELETE FROM public.social_connection_secrets
    WHERE connection_id IN (SELECT id FROM affected) RETURNING connection_id
  ), audited AS (
    INSERT INTO public.audit_log(merchant_id,actor,action,meta)
    SELECT merchant_id,'provider-callback','social_provider_data_deleted',
      jsonb_build_object('platform',p_platform,'connection_id',id) FROM affected RETURNING id
  ) SELECT count(*) INTO v_count FROM affected;
  DELETE FROM public.social_oauth_pending_accounts
  WHERE platform=p_platform AND provider_user_id=p_provider_user_id;
  RETURN v_count;
END $$;

CREATE OR REPLACE FUNCTION public.social_cleanup_expired(p_secret text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_pending integer; v_states integer;
BEGIN
  IF NOT public.social_scheduler_authorized(p_secret) THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501';
  END IF;
  DELETE FROM public.social_oauth_pending_accounts WHERE expires_at < now();
  GET DIAGNOSTICS v_pending = ROW_COUNT;
  DELETE FROM public.social_oauth_states WHERE expires_at < now() OR used_at IS NOT NULL;
  GET DIAGNOSTICS v_states = ROW_COUNT;
  RETURN jsonb_build_object('pending_deleted',v_pending,'states_deleted',v_states);
END $$;

-- ---------------------------------------------------------------------------
-- Scheduler claim/complete/heartbeat/token: secret-only, lease-owned.
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.social_claim_targets(uuid,text,integer);
CREATE OR REPLACE FUNCTION public.social_claim_targets(
  p_secret text, p_post_id uuid DEFAULT NULL, p_merchant_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 3
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_result jsonb;
BEGIN
  IF NOT public.social_scheduler_authorized(p_secret) THEN
    RAISE EXCEPTION 'scheduler unauthorized' USING ERRCODE='42501';
  END IF;
  IF p_post_id IS NOT NULL AND (p_merchant_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.social_posts WHERE id=p_post_id AND merchant_id=p_merchant_id)) THEN
    RAISE EXCEPTION 'post unavailable' USING ERRCODE='42501';
  END IF;
  PERFORM set_config('ajax.internal','1',true);
  DELETE FROM public.social_oauth_pending_accounts WHERE expires_at < now();
  WITH ranked AS (
    SELECT c.id, row_number() OVER (PARTITION BY c.merchant_id ORDER BY c.created_at,c.id) AS rn,
           public.social_max_channels(c.merchant_id) AS max_channels
    FROM public.social_connections c WHERE c.status='connected'
  ), candidates AS (
    SELECT t.id
    FROM public.social_post_targets t
    JOIN public.social_posts p ON p.id=t.post_id
    JOIN public.social_connections c ON c.id=t.connection_id AND c.status='connected'
    JOIN ranked r ON r.id=c.id AND r.rn <= r.max_channels
    WHERE p.approval_status='approved'
      AND t.status IN ('pending','failed','publishing')
      AND (t.next_attempt_at IS NULL OR t.next_attempt_at<=now())
      AND (t.lease_until IS NULL OR t.lease_until<=now())
      AND t.attempts < t.attempt_limit
      AND CASE WHEN p_post_id IS NOT NULL
            THEN p.id=p_post_id AND p.merchant_id=p_merchant_id
                 AND p.status IN ('draft','scheduled','failed','partial','publishing')
            ELSE p.scheduled_at IS NOT NULL AND p.scheduled_at<=now()
                 AND p.status IN ('scheduled','publishing','failed','partial')
          END
    ORDER BY COALESCE(p.scheduled_at,p.created_at),t.created_at
    FOR UPDATE OF t SKIP LOCKED
    LIMIT LEAST(GREATEST(COALESCE(p_limit,3),1),5)
  ), claimed AS (
    UPDATE public.social_post_targets t SET status='publishing',attempts=t.attempts+1,
      lease_until=now()+interval '15 minutes',lease_token=gen_random_uuid(),updated_at=now()
    FROM candidates WHERE t.id=candidates.id RETURNING t.*
  ), attempts AS (
    INSERT INTO public.social_publish_attempts(target_id,merchant_id,attempt_no,status)
    SELECT id,merchant_id,attempts,'started' FROM claimed
    ON CONFLICT (target_id,attempt_no) DO NOTHING RETURNING target_id
  ), posts AS (
    UPDATE public.social_posts p SET status='publishing',
      scheduled_at=COALESCE(p.scheduled_at,now()),updated_at=now()
    WHERE p.id IN (SELECT post_id FROM claimed) RETURNING p.id
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'target_id',t.id,'post_id',p.id,'merchant_id',p.merchant_id,'attempt_no',t.attempts,
    'lease_token',t.lease_token,'platform',t.platform,
    'caption',COALESCE(v.caption,p.caption),'link_url',COALESCE(v.link_url,p.link_url),
    'hashtags',p.hashtags,'title',p.title,'connection_id',c.id,
    'provider_account_id',c.provider_account_id,'provider_user_id',c.provider_user_id,
    'account_type',c.account_type,'display_name',c.display_name,'scopes',c.scopes,
    'token_expires_at',c.token_expires_at,'refresh_expires_at',c.refresh_expires_at,
    'encrypted_access_token',s.encrypted_access_token,
    'encrypted_refresh_token',s.encrypted_refresh_token,
    'assets',COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'storage_path',a.storage_path,'public_url',a.public_url,'media_type',a.media_type,
      'mime_type',a.mime_type,'file_name',a.file_name,'size_bytes',a.size_bytes)
      ORDER BY a.sort_order,a.created_at)
      FROM public.social_post_assets a WHERE a.post_id=p.id AND a.merchant_id=p.merchant_id),'[]'::jsonb)
  ) ORDER BY t.created_at),'[]'::jsonb) INTO v_result
  FROM claimed t
  JOIN public.social_posts p ON p.id=t.post_id
  JOIN public.social_connections c ON c.id=t.connection_id
  JOIN public.social_connection_secrets s ON s.connection_id=c.id
  LEFT JOIN public.social_post_variants v ON v.post_id=p.id AND v.platform=t.platform;
  PERFORM set_config('ajax.internal','',true);
  RETURN COALESCE(v_result,'[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.social_heartbeat_target(
  p_secret text, p_target_id uuid, p_lease_token uuid
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_count integer;
BEGIN
  IF NOT public.social_scheduler_authorized(p_secret) THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501';
  END IF;
  UPDATE public.social_post_targets SET lease_until=now()+interval '15 minutes',updated_at=now()
  WHERE id=p_target_id AND status='publishing' AND lease_token=p_lease_token;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count=1;
END $$;

DROP FUNCTION IF EXISTS public.social_complete_target(uuid,boolean,text,text,text,text,text,boolean,text);
CREATE OR REPLACE FUNCTION public.social_complete_target(
  p_secret text, p_target_id uuid, p_attempt_no integer, p_lease_token uuid,
  p_success boolean, p_provider_post_id text DEFAULT NULL,
  p_provider_post_url text DEFAULT NULL, p_provider_container_id text DEFAULT NULL,
  p_error_code text DEFAULT NULL, p_error_message text DEFAULT NULL,
  p_retryable boolean DEFAULT false
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_target public.social_post_targets%ROWTYPE; v_post_status text;
BEGIN
  IF NOT public.social_scheduler_authorized(p_secret) THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501';
  END IF;
  SELECT * INTO v_target FROM public.social_post_targets WHERE id=p_target_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'target unavailable' USING ERRCODE='P0002'; END IF;
  IF v_target.status <> 'publishing' OR v_target.attempts <> p_attempt_no
     OR v_target.lease_token IS NULL OR v_target.lease_token <> p_lease_token THEN
    RAISE EXCEPTION 'attempt lease not owned' USING ERRCODE='42501';
  END IF;
  IF p_success AND COALESCE(btrim(p_provider_post_id),'')='' THEN
    RAISE EXCEPTION 'provider post id required' USING ERRCODE='22023';
  END IF;
  IF p_provider_post_url IS NOT NULL AND p_provider_post_url !~ '^https://' THEN
    RAISE EXCEPTION 'invalid provider post url' USING ERRCODE='22023';
  END IF;
  PERFORM set_config('ajax.internal','1',true);
  UPDATE public.social_publish_attempts SET
    status=CASE WHEN p_success THEN 'succeeded' ELSE 'failed' END,
    error_code=left(p_error_code,160),error_message=left(p_error_message,1000),finished_at=now()
  WHERE target_id=p_target_id AND attempt_no=p_attempt_no;
  IF p_success THEN
    UPDATE public.social_post_targets SET status='published',
      provider_post_id=left(p_provider_post_id,240),provider_post_url=p_provider_post_url,
      provider_container_id=left(p_provider_container_id,240),lease_until=NULL,lease_token=NULL,
      next_attempt_at=NULL,last_error_code=NULL,last_error_message=NULL,
      published_at=now(),updated_at=now() WHERE id=p_target_id;
  ELSE
    UPDATE public.social_post_targets SET status='failed',
      provider_container_id=COALESCE(left(p_provider_container_id,240),provider_container_id),
      lease_until=NULL,lease_token=NULL,
      next_attempt_at=CASE WHEN p_retryable AND attempts<attempt_limit
        THEN now() + make_interval(mins => LEAST(60, power(2,attempts)::integer * 2)) ELSE NULL END,
      last_error_code=left(p_error_code,160),last_error_message=left(p_error_message,1000),
      updated_at=now() WHERE id=p_target_id;
    IF p_error_code IN ('token_expired','invalid_token','permission_revoked') THEN
      UPDATE public.social_connections SET status='expired',last_error_code=left(p_error_code,160),
        last_error_message=left(p_error_message,1000),updated_at=now()
      WHERE id=v_target.connection_id;
    END IF;
  END IF;
  SELECT CASE
    WHEN count(*) FILTER (WHERE status<>'cancelled')>0
         AND count(*) FILTER (WHERE status='published')
             = count(*) FILTER (WHERE status<>'cancelled') THEN 'published'
    WHEN count(*) FILTER (WHERE status IN ('pending','publishing'))>0 THEN 'publishing'
    WHEN count(*) FILTER (WHERE status='published')>0 THEN 'partial'
    ELSE 'failed' END INTO v_post_status
  FROM public.social_post_targets WHERE post_id=v_target.post_id;
  UPDATE public.social_posts SET status=v_post_status,
    published_at=CASE WHEN v_post_status IN ('published','partial')
                      THEN COALESCE(published_at,now()) ELSE published_at END,
    updated_at=now() WHERE id=v_target.post_id;
  INSERT INTO public.audit_log(merchant_id,actor,action,meta)
  VALUES(v_target.merchant_id,'social-scheduler',
    CASE WHEN p_success THEN 'social_post_published' ELSE 'social_post_failed' END,
    jsonb_build_object('platform',v_target.platform,'target_id',p_target_id,
      'post_id',v_target.post_id,'provider_post_id',p_provider_post_id,'error_code',p_error_code));
  PERFORM set_config('ajax.internal','',true);
  RETURN v_post_status;
END $$;

CREATE OR REPLACE FUNCTION public.social_update_connection_token(
  p_connection_id uuid, p_encrypted_access_token text, p_encrypted_refresh_token text,
  p_token_expires_at timestamptz, p_refresh_expires_at timestamptz, p_secret text DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_count integer;
BEGIN
  IF NOT public.social_scheduler_authorized(p_secret) THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501';
  END IF;
  IF COALESCE(p_encrypted_access_token,'') NOT LIKE 'v1.%'
     OR (p_encrypted_refresh_token IS NOT NULL AND p_encrypted_refresh_token NOT LIKE 'v1.%') THEN
    RAISE EXCEPTION 'invalid encrypted token' USING ERRCODE='22023';
  END IF;
  UPDATE public.social_connection_secrets SET encrypted_access_token=p_encrypted_access_token,
    encrypted_refresh_token=COALESCE(p_encrypted_refresh_token,encrypted_refresh_token),updated_at=now()
  WHERE connection_id=p_connection_id;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count=0 THEN RETURN false; END IF;
  UPDATE public.social_connections SET status='connected',token_expires_at=p_token_expires_at,
    refresh_expires_at=COALESCE(p_refresh_expires_at,refresh_expires_at),last_sync_at=now(),
    last_error_code=NULL,last_error_message=NULL,updated_at=now() WHERE id=p_connection_id;
  RETURN true;
END $$;

-- ---------------------------------------------------------------------------
-- Grants: secret RPCs are callable by the server's anon/authenticated client
-- only with the secret; actor RPCs are authenticated-only. No PUBLIC.
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION
  public.social_create_oauth_state(uuid,text,text,text,text),
  public.social_consume_oauth_state(text),
  public.social_stage_pending_accounts(uuid,jsonb,text),
  public.social_list_pending_accounts(uuid),
  public.social_select_pending_account(uuid),
  public.social_get_connection_secret(uuid,text),
  public.social_disconnect_connection(uuid),
  public.social_delete_provider_user(text,text,text),
  public.social_cleanup_expired(text),
  public.social_claim_targets(text,uuid,uuid,integer),
  public.social_heartbeat_target(text,uuid,uuid),
  public.social_complete_target(text,uuid,integer,uuid,boolean,text,text,text,text,text,boolean),
  public.social_update_connection_token(uuid,text,text,timestamptz,timestamptz,text),
  public.social_claim_token_refresh(text,integer),
  public.social_save_post(uuid,uuid,jsonb),
  public.social_duplicate_post(uuid),
  public.social_cancel_post(uuid),
  public.social_retry_post(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.social_create_oauth_state(uuid,text,text,text,text),
  public.social_consume_oauth_state(text),
  public.social_list_pending_accounts(uuid),
  public.social_select_pending_account(uuid),
  public.social_disconnect_connection(uuid),
  public.social_save_post(uuid,uuid,jsonb),
  public.social_duplicate_post(uuid),
  public.social_cancel_post(uuid),
  public.social_retry_post(uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION
  public.social_stage_pending_accounts(uuid,jsonb,text),
  public.social_get_connection_secret(uuid,text),
  public.social_delete_provider_user(text,text,text),
  public.social_cleanup_expired(text),
  public.social_claim_targets(text,uuid,uuid,integer),
  public.social_heartbeat_target(text,uuid,uuid),
  public.social_complete_target(text,uuid,integer,uuid,boolean,text,text,text,text,text,boolean),
  public.social_update_connection_token(uuid,text,text,timestamptz,timestamptz,text),
  public.social_claim_token_refresh(text,integer)
  TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- Storage: public bucket fetch stays (providers fetch by URL), but there is
-- no listing policy. Owners/managers may list only their merchant folder
-- (server metadata validation) and cannot update/delete referenced media.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS social_media_public_read ON storage.objects;
DROP POLICY IF EXISTS social_media_select_own ON storage.objects;
CREATE POLICY social_media_select_own ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id='social-media'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND public.has_merchant_access(((storage.foldername(name))[1])::uuid, ARRAY['owner','manager']));
DROP POLICY IF EXISTS social_media_update ON storage.objects;
DROP POLICY IF EXISTS social_media_delete ON storage.objects;
CREATE POLICY social_media_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id='social-media'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND public.has_merchant_access(((storage.foldername(name))[1])::uuid, ARRAY['owner','manager'])
    AND NOT EXISTS (SELECT 1 FROM public.social_post_assets a WHERE a.storage_path=name));
