-- 0025_social_publishing.sql
-- Facebook Page / Instagram professional / LinkedIn connections and a
-- multi-tenant content calendar with scheduled publishing.
-- Tokens are AES-256-GCM ciphertext created by the app and stored only in
-- deny-all tables. No provider credential is readable through PostgREST.

CREATE TABLE IF NOT EXISTS public.social_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('facebook','instagram','linkedin')),
  provider_account_id text NOT NULL CHECK (char_length(provider_account_id) BETWEEN 1 AND 160),
  provider_user_id text CHECK (provider_user_id IS NULL OR char_length(provider_user_id) <= 160),
  account_type text NOT NULL CHECK (account_type IN ('facebook_page','instagram_professional','linkedin_person','linkedin_organization')),
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 240),
  username text CHECK (username IS NULL OR char_length(username) <= 160),
  avatar_url text CHECK (avatar_url IS NULL OR avatar_url ~ '^https://'),
  profile_url text CHECK (profile_url IS NULL OR profile_url ~ '^https://'),
  status text NOT NULL DEFAULT 'connected' CHECK (status IN ('connected','expired','revoked','error')),
  scopes text[] NOT NULL DEFAULT '{}',
  token_expires_at timestamptz,
  refresh_expires_at timestamptz,
  last_sync_at timestamptz,
  last_error_code text,
  last_error_message text,
  connected_by_email text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (merchant_id, platform, provider_account_id)
);

CREATE TABLE IF NOT EXISTS public.social_connection_secrets (
  connection_id uuid PRIMARY KEY REFERENCES public.social_connections(id) ON DELETE CASCADE,
  encrypted_access_token text NOT NULL CHECK (encrypted_access_token LIKE 'v1.%'),
  encrypted_refresh_token text CHECK (encrypted_refresh_token IS NULL OR encrypted_refresh_token LIKE 'v1.%'),
  token_type text NOT NULL DEFAULT 'Bearer',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.social_oauth_states (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('meta','linkedin')),
  actor_email text NOT NULL,
  state_hash text NOT NULL UNIQUE CHECK (state_hash ~ '^[0-9a-f]{64}$'),
  encrypted_code_verifier text CHECK (encrypted_code_verifier IS NULL OR encrypted_code_verifier LIKE 'v1.%'),
  redirect_uri text NOT NULL CHECK (redirect_uri ~ '^https://'),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '10 minutes'),
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.social_oauth_pending_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  actor_email text NOT NULL,
  platform text NOT NULL CHECK (platform IN ('facebook','instagram','linkedin')),
  provider_account_id text NOT NULL,
  provider_user_id text,
  account_type text NOT NULL CHECK (account_type IN ('facebook_page','instagram_professional','linkedin_person','linkedin_organization')),
  display_name text NOT NULL,
  username text,
  avatar_url text,
  profile_url text,
  scopes text[] NOT NULL DEFAULT '{}',
  token_expires_at timestamptz,
  refresh_expires_at timestamptz,
  encrypted_access_token text NOT NULL CHECK (encrypted_access_token LIKE 'v1.%'),
  encrypted_refresh_token text CHECK (encrypted_refresh_token IS NULL OR encrypted_refresh_token LIKE 'v1.%'),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 minutes'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (merchant_id, platform, provider_account_id)
);

CREATE TABLE IF NOT EXISTS public.social_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT '' CHECK (char_length(title) <= 240),
  caption text NOT NULL DEFAULT '' CHECK (char_length(caption) <= 10000),
  link_url text CHECK (link_url IS NULL OR link_url ~ '^https?://'),
  hashtags text[] NOT NULL DEFAULT '{}' CHECK (cardinality(hashtags) <= 40),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','publishing','published','partial','failed','cancelled')),
  approval_status text NOT NULL DEFAULT 'approved' CHECK (approval_status IN ('draft','pending','approved','rejected')),
  scheduled_at timestamptz,
  timezone text NOT NULL DEFAULT 'Asia/Dhaka' CHECK (timezone = 'Asia/Dhaka'),
  idempotency_key text NOT NULL CHECK (char_length(idempotency_key) BETWEEN 8 AND 160),
  created_by_email text,
  approved_by_email text,
  approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (merchant_id, idempotency_key),
  CHECK (status <> 'scheduled' OR scheduled_at IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS public.social_post_variants (
  post_id uuid NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('facebook','instagram','linkedin')),
  caption text CHECK (caption IS NULL OR char_length(caption) <= 10000),
  link_url text CHECK (link_url IS NULL OR link_url ~ '^https?://'),
  PRIMARY KEY (post_id, platform)
);

CREATE TABLE IF NOT EXISTS public.social_post_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  storage_path text NOT NULL CHECK (char_length(storage_path) BETWEEN 1 AND 500),
  public_url text NOT NULL CHECK (public_url ~ '^https://'),
  media_type text NOT NULL CHECK (media_type IN ('image','video','document')),
  mime_type text NOT NULL CHECK (char_length(mime_type) <= 120),
  file_name text NOT NULL DEFAULT '' CHECK (char_length(file_name) <= 240),
  size_bytes bigint NOT NULL DEFAULT 0 CHECK (size_bytes >= 0 AND size_bytes <= 104857600),
  width integer CHECK (width IS NULL OR width > 0),
  height integer CHECK (height IS NULL OR height > 0),
  duration_seconds numeric CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (post_id, storage_path)
);

CREATE TABLE IF NOT EXISTS public.social_post_targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  connection_id uuid NOT NULL REFERENCES public.social_connections(id) ON DELETE RESTRICT,
  platform text NOT NULL CHECK (platform IN ('facebook','instagram','linkedin')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','publishing','published','failed','cancelled')),
  provider_post_id text,
  provider_post_url text CHECK (provider_post_url IS NULL OR provider_post_url ~ '^https://'),
  provider_container_id text,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at timestamptz,
  lease_until timestamptz,
  last_error_code text,
  last_error_message text,
  idempotency_key text NOT NULL UNIQUE CHECK (char_length(idempotency_key) BETWEEN 8 AND 200),
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (post_id, connection_id)
);

CREATE TABLE IF NOT EXISTS public.social_publish_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_id uuid NOT NULL REFERENCES public.social_post_targets(id) ON DELETE CASCADE,
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  attempt_no integer NOT NULL CHECK (attempt_no > 0),
  status text NOT NULL CHECK (status IN ('started','succeeded','failed')),
  provider_status integer,
  error_code text,
  error_message text,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  UNIQUE (target_id, attempt_no)
);

CREATE TABLE IF NOT EXISTS public.social_scheduler_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  secret_hash text CHECK (secret_hash IS NULL OR secret_hash ~ '^[0-9a-f]{64}$'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.social_scheduler_config (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

CREATE INDEX IF NOT EXISTS social_connections_merchant_idx ON public.social_connections(merchant_id, platform, status);
CREATE INDEX IF NOT EXISTS social_posts_merchant_schedule_idx ON public.social_posts(merchant_id, scheduled_at, status);
CREATE INDEX IF NOT EXISTS social_posts_due_idx ON public.social_posts(status, scheduled_at) WHERE status IN ('scheduled','publishing','failed');
CREATE INDEX IF NOT EXISTS social_targets_due_idx ON public.social_post_targets(status, next_attempt_at, lease_until);
CREATE INDEX IF NOT EXISTS social_targets_merchant_idx ON public.social_post_targets(merchant_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS social_assets_post_idx ON public.social_post_assets(post_id, sort_order);
CREATE INDEX IF NOT EXISTS social_pending_expiry_idx ON public.social_oauth_pending_accounts(expires_at);
CREATE INDEX IF NOT EXISTS social_oauth_state_expiry_idx ON public.social_oauth_states(expires_at);

ALTER TABLE public.social_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_connection_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_oauth_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_oauth_pending_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_post_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_post_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_post_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_publish_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_scheduler_config ENABLE ROW LEVEL SECURITY;

-- Deny-all for secrets/state/pending/scheduler config.
DROP POLICY IF EXISTS social_secrets_deny ON public.social_connection_secrets;
CREATE POLICY social_secrets_deny ON public.social_connection_secrets FOR ALL USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS social_oauth_states_deny ON public.social_oauth_states;
CREATE POLICY social_oauth_states_deny ON public.social_oauth_states FOR ALL USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS social_pending_deny ON public.social_oauth_pending_accounts;
CREATE POLICY social_pending_deny ON public.social_oauth_pending_accounts FOR ALL USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS social_scheduler_deny ON public.social_scheduler_config;
CREATE POLICY social_scheduler_deny ON public.social_scheduler_config FOR ALL USING (false) WITH CHECK (false);
REVOKE ALL ON public.social_connection_secrets, public.social_oauth_states,
  public.social_oauth_pending_accounts, public.social_scheduler_config FROM anon, authenticated;

DROP POLICY IF EXISTS social_connections_select ON public.social_connections;
CREATE POLICY social_connections_select ON public.social_connections FOR SELECT TO authenticated
  USING (public.has_merchant_access(merchant_id, ARRAY['owner','manager']) OR public.admin_is_admin());
REVOKE ALL ON public.social_connections FROM anon, authenticated;
GRANT SELECT ON public.social_connections TO authenticated;

DROP POLICY IF EXISTS social_posts_all ON public.social_posts;
CREATE POLICY social_posts_all ON public.social_posts FOR ALL TO authenticated
  USING (public.has_merchant_access(merchant_id, ARRAY['owner','manager']) OR public.admin_is_admin())
  WITH CHECK (public.has_merchant_access(merchant_id, ARRAY['owner','manager']));
DROP POLICY IF EXISTS social_variants_all ON public.social_post_variants;
CREATE POLICY social_variants_all ON public.social_post_variants FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.social_posts p WHERE p.id=post_id AND (public.has_merchant_access(p.merchant_id, ARRAY['owner','manager']) OR public.admin_is_admin())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.social_posts p WHERE p.id=post_id AND public.has_merchant_access(p.merchant_id, ARRAY['owner','manager'])));
DROP POLICY IF EXISTS social_assets_all ON public.social_post_assets;
CREATE POLICY social_assets_all ON public.social_post_assets FOR ALL TO authenticated
  USING (public.has_merchant_access(merchant_id, ARRAY['owner','manager']) OR public.admin_is_admin())
  WITH CHECK (public.has_merchant_access(merchant_id, ARRAY['owner','manager']));
DROP POLICY IF EXISTS social_targets_select ON public.social_post_targets;
CREATE POLICY social_targets_select ON public.social_post_targets FOR SELECT TO authenticated
  USING (public.has_merchant_access(merchant_id, ARRAY['owner','manager']) OR public.admin_is_admin());
DROP POLICY IF EXISTS social_targets_insert ON public.social_post_targets;
CREATE POLICY social_targets_insert ON public.social_post_targets FOR INSERT TO authenticated
  WITH CHECK (
    public.has_merchant_access(merchant_id, ARRAY['owner','manager'])
    AND EXISTS (SELECT 1 FROM public.social_posts p WHERE p.id=post_id AND p.merchant_id=merchant_id AND p.status IN ('draft','scheduled','failed'))
    AND EXISTS (SELECT 1 FROM public.social_connections c WHERE c.id=connection_id AND c.merchant_id=merchant_id AND c.platform=platform AND c.status='connected')
  );
DROP POLICY IF EXISTS social_targets_delete ON public.social_post_targets;
CREATE POLICY social_targets_delete ON public.social_post_targets FOR DELETE TO authenticated
  USING (
    public.has_merchant_access(merchant_id, ARRAY['owner','manager'])
    AND EXISTS (SELECT 1 FROM public.social_posts p WHERE p.id=post_id AND p.status IN ('draft','scheduled','failed','cancelled'))
  );
DROP POLICY IF EXISTS social_attempts_select ON public.social_publish_attempts;
CREATE POLICY social_attempts_select ON public.social_publish_attempts FOR SELECT TO authenticated
  USING (public.has_merchant_access(merchant_id, ARRAY['owner','manager']) OR public.admin_is_admin());
REVOKE ALL ON public.social_posts, public.social_post_variants, public.social_post_assets,
  public.social_post_targets, public.social_publish_attempts FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.social_posts, public.social_post_variants, public.social_post_assets TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.social_post_targets TO authenticated;
GRANT SELECT ON public.social_publish_attempts TO authenticated;

-- Direct clients may edit content, but may not forge a published state.
CREATE OR REPLACE FUNCTION public.guard_social_post_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
BEGIN
  IF COALESCE(auth.role(),' ')='service_role' OR current_user IN ('supabase_admin')
     OR COALESCE(current_setting('ajax.internal', true),'')='1' THEN RETURN NEW; END IF;
  IF OLD.status IN ('publishing','published','partial') AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'post is locked while publishing or after publication' USING ERRCODE='42501';
  END IF;
  IF NEW.status IN ('publishing','published','partial') AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'publishing state is server controlled' USING ERRCODE='42501';
  END IF;
  IF NEW.merchant_id IS DISTINCT FROM OLD.merchant_id OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key THEN
    RAISE EXCEPTION 'immutable social post field' USING ERRCODE='42501';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_social_post_update ON public.social_posts;
CREATE TRIGGER guard_social_post_update BEFORE UPDATE ON public.social_posts
  FOR EACH ROW EXECUTE FUNCTION public.guard_social_post_update();

CREATE OR REPLACE FUNCTION public.social_scheduler_authorized(p_secret text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='public','pg_temp' AS $$
  SELECT p_secret IS NOT NULL AND length(p_secret) >= 32 AND EXISTS (
    SELECT 1 FROM public.social_scheduler_config
    WHERE id=true AND secret_hash IS NOT NULL
      AND secret_hash = encode(extensions.digest(p_secret, 'sha256'), 'hex')
  )
$$;
REVOKE ALL ON FUNCTION public.social_scheduler_authorized(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.social_create_oauth_state(
  p_merchant_id uuid, p_platform text, p_state_hash text,
  p_encrypted_code_verifier text, p_redirect_uri text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_id uuid; v_actor text := public.current_user_email();
BEGIN
  IF v_actor IS NULL OR NOT public.has_merchant_access(p_merchant_id, ARRAY['owner','manager']) THEN
    RAISE EXCEPTION 'owner or manager access required' USING ERRCODE='42501';
  END IF;
  IF p_platform NOT IN ('meta','linkedin') OR p_state_hash !~ '^[0-9a-f]{64}$'
     OR p_redirect_uri !~ '^https://(www\.)?socialpark\.site/api/social/oauth/(meta|linkedin)/callback$' THEN
    RAISE EXCEPTION 'invalid oauth state' USING ERRCODE='22023';
  END IF;
  DELETE FROM public.social_oauth_states WHERE expires_at < now() OR used_at IS NOT NULL;
  INSERT INTO public.social_oauth_states(merchant_id,platform,actor_email,state_hash,encrypted_code_verifier,redirect_uri)
  VALUES(p_merchant_id,p_platform,v_actor,p_state_hash,p_encrypted_code_verifier,p_redirect_uri)
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.social_consume_oauth_state(p_state_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_row public.social_oauth_states%ROWTYPE; v_actor text := public.current_user_email();
BEGIN
  SELECT * INTO v_row FROM public.social_oauth_states
  WHERE state_hash=p_state_hash FOR UPDATE;
  IF NOT FOUND OR v_row.used_at IS NOT NULL OR v_row.expires_at <= now()
     OR v_actor IS NULL OR lower(v_row.actor_email) <> v_actor
     OR NOT public.has_merchant_access(v_row.merchant_id, ARRAY['owner','manager']) THEN
    RAISE EXCEPTION 'invalid or expired oauth state' USING ERRCODE='42501';
  END IF;
  UPDATE public.social_oauth_states SET used_at=now() WHERE id=v_row.id;
  RETURN jsonb_build_object('merchant_id',v_row.merchant_id,'platform',v_row.platform,
    'actor_email',v_row.actor_email,'encrypted_code_verifier',v_row.encrypted_code_verifier,
    'redirect_uri',v_row.redirect_uri);
END $$;

CREATE OR REPLACE FUNCTION public.social_stage_pending_accounts(p_merchant_id uuid, p_accounts jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_actor text := public.current_user_email(); v_count integer := 0; v_item jsonb;
BEGIN
  IF v_actor IS NULL OR NOT public.has_merchant_access(p_merchant_id, ARRAY['owner','manager']) THEN
    RAISE EXCEPTION 'owner or manager access required' USING ERRCODE='42501';
  END IF;
  IF jsonb_typeof(p_accounts) <> 'array' OR jsonb_array_length(p_accounts) > 50 THEN
    RAISE EXCEPTION 'invalid accounts' USING ERRCODE='22023';
  END IF;
  DELETE FROM public.social_oauth_pending_accounts WHERE merchant_id=p_merchant_id AND expires_at < now();
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_accounts) LOOP
    INSERT INTO public.social_oauth_pending_accounts(
      merchant_id,actor_email,platform,provider_account_id,provider_user_id,account_type,
      display_name,username,avatar_url,profile_url,scopes,token_expires_at,refresh_expires_at,
      encrypted_access_token,encrypted_refresh_token,metadata,expires_at)
    VALUES(
      p_merchant_id,v_actor,v_item->>'platform',v_item->>'provider_account_id',v_item->>'provider_user_id',
      v_item->>'account_type',left(v_item->>'display_name',240),v_item->>'username',v_item->>'avatar_url',
      v_item->>'profile_url',COALESCE(ARRAY(SELECT jsonb_array_elements_text(COALESCE(v_item->'scopes','[]'::jsonb))),'{}'),
      NULLIF(v_item->>'token_expires_at','')::timestamptz,NULLIF(v_item->>'refresh_expires_at','')::timestamptz,
      v_item->>'encrypted_access_token',v_item->>'encrypted_refresh_token',
      COALESCE(v_item->'metadata','{}'::jsonb),now()+interval '30 minutes')
    ON CONFLICT (merchant_id,platform,provider_account_id) DO UPDATE SET
      actor_email=EXCLUDED.actor_email,provider_user_id=EXCLUDED.provider_user_id,
      display_name=EXCLUDED.display_name,username=EXCLUDED.username,avatar_url=EXCLUDED.avatar_url,
      profile_url=EXCLUDED.profile_url,scopes=EXCLUDED.scopes,token_expires_at=EXCLUDED.token_expires_at,
      refresh_expires_at=EXCLUDED.refresh_expires_at,encrypted_access_token=EXCLUDED.encrypted_access_token,
      encrypted_refresh_token=EXCLUDED.encrypted_refresh_token,metadata=EXCLUDED.metadata,
      expires_at=EXCLUDED.expires_at,created_at=now();
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END $$;

CREATE OR REPLACE FUNCTION public.social_list_pending_accounts(p_merchant_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public','pg_temp' AS $$
BEGIN
  IF NOT public.has_merchant_access(p_merchant_id, ARRAY['owner','manager']) THEN
    RAISE EXCEPTION 'owner or manager access required' USING ERRCODE='42501';
  END IF;
  RETURN COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'id',id,'platform',platform,'provider_account_id',provider_account_id,'account_type',account_type,
    'display_name',display_name,'username',username,'avatar_url',avatar_url,'profile_url',profile_url,
    'scopes',scopes,'token_expires_at',token_expires_at,'expires_at',expires_at) ORDER BY platform,display_name)
    FROM public.social_oauth_pending_accounts
    WHERE merchant_id=p_merchant_id AND expires_at>now()),'[]'::jsonb);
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
     OR NOT public.has_merchant_access(v_pending.merchant_id, ARRAY['owner','manager']) THEN
    RAISE EXCEPTION 'pending account unavailable' USING ERRCODE='42501';
  END IF;
  SELECT COALESCE((public.get_merchant_entitlement(v_pending.merchant_id)->>'max_channels')::integer,1) INTO v_limit;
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

CREATE OR REPLACE FUNCTION public.social_get_connection_secret(p_connection_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_conn public.social_connections%ROWTYPE; v_secret public.social_connection_secrets%ROWTYPE;
BEGIN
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
  IF NOT FOUND OR v_actor IS NULL OR NOT public.has_merchant_access(v_conn.merchant_id, ARRAY['owner','manager']) THEN
    RAISE EXCEPTION 'connection unavailable' USING ERRCODE='42501';
  END IF;
  DELETE FROM public.social_connection_secrets WHERE connection_id=p_connection_id;
  UPDATE public.social_connections SET status='revoked',updated_at=now() WHERE id=p_connection_id;
  UPDATE public.social_post_targets SET status='cancelled',updated_at=now()
   WHERE connection_id=p_connection_id AND status IN ('pending','failed');
  INSERT INTO public.audit_log(merchant_id,actor,action,meta)
  VALUES(v_conn.merchant_id,v_actor,'social_account_disconnected',jsonb_build_object(
    'platform',v_conn.platform,'connection_id',p_connection_id));
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.social_delete_provider_user(p_platform text,p_provider_user_id text,p_secret text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_count integer;
BEGIN
  IF NOT public.social_scheduler_authorized(p_secret) THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
  WITH affected AS (
    UPDATE public.social_connections SET status='revoked',updated_at=now()
    WHERE platform=p_platform AND provider_user_id=p_provider_user_id RETURNING id
  ), deleted AS (
    DELETE FROM public.social_connection_secrets WHERE connection_id IN (SELECT id FROM affected) RETURNING connection_id
  ) SELECT count(*) INTO v_count FROM affected;
  DELETE FROM public.social_oauth_pending_accounts WHERE platform=p_platform AND provider_user_id=p_provider_user_id;
  RETURN v_count;
END $$;

CREATE OR REPLACE FUNCTION public.social_claim_targets(
  p_post_id uuid DEFAULT NULL, p_secret text DEFAULT NULL, p_limit integer DEFAULT 20
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_result jsonb; v_actor text := public.current_user_email(); v_scheduler boolean := public.social_scheduler_authorized(p_secret);
BEGIN
  IF p_post_id IS NOT NULL AND NOT v_scheduler THEN
    IF v_actor IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.social_posts p WHERE p.id=p_post_id
      AND public.has_merchant_access(p.merchant_id, ARRAY['owner','manager'])) THEN
      RAISE EXCEPTION 'post unavailable' USING ERRCODE='42501';
    END IF;
  ELSIF NOT v_scheduler THEN
    RAISE EXCEPTION 'scheduler unauthorized' USING ERRCODE='42501';
  END IF;
  PERFORM set_config('ajax.internal','1',true);
  WITH candidates AS (
    SELECT t.id
    FROM public.social_post_targets t
    JOIN public.social_posts p ON p.id=t.post_id
    JOIN public.social_connections c ON c.id=t.connection_id AND c.status='connected'
    WHERE (p_post_id IS NOT NULL AND p.id=p_post_id OR p_post_id IS NULL AND p.scheduled_at<=now())
      AND p.status IN ('draft','scheduled','publishing','failed')
      AND p.approval_status='approved'
      AND t.status IN ('pending','failed','publishing')
      AND (t.next_attempt_at IS NULL OR t.next_attempt_at<=now())
      AND (t.lease_until IS NULL OR t.lease_until<=now())
      AND t.attempts < 5
    ORDER BY COALESCE(p.scheduled_at,p.created_at),t.created_at
    FOR UPDATE OF t SKIP LOCKED
    LIMIT LEAST(GREATEST(p_limit,1),50)
  ), claimed AS (
    UPDATE public.social_post_targets t SET status='publishing',attempts=t.attempts+1,
      lease_until=now()+interval '10 minutes',updated_at=now()
    FROM candidates WHERE t.id=candidates.id RETURNING t.*
  ), attempts AS (
    INSERT INTO public.social_publish_attempts(target_id,merchant_id,attempt_no,status)
    SELECT id,merchant_id,attempts,'started' FROM claimed
    ON CONFLICT (target_id,attempt_no) DO NOTHING RETURNING target_id
  ), posts AS (
    UPDATE public.social_posts p SET status='publishing',scheduled_at=COALESCE(p.scheduled_at,now()),updated_at=now()
    WHERE p.id IN (SELECT post_id FROM claimed) RETURNING p.id
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'target_id',t.id,'post_id',p.id,'merchant_id',p.merchant_id,'attempt_no',t.attempts,
    'platform',t.platform,'caption',COALESCE(v.caption,p.caption),'link_url',COALESCE(v.link_url,p.link_url),
    'hashtags',p.hashtags,'title',p.title,'connection_id',c.id,
    'provider_account_id',c.provider_account_id,'provider_user_id',c.provider_user_id,
    'account_type',c.account_type,'display_name',c.display_name,'scopes',c.scopes,
    'token_expires_at',c.token_expires_at,'refresh_expires_at',c.refresh_expires_at,
    'encrypted_access_token',s.encrypted_access_token,'encrypted_refresh_token',s.encrypted_refresh_token,
    'assets',COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'public_url',a.public_url,'media_type',a.media_type,'mime_type',a.mime_type,
      'file_name',a.file_name,'size_bytes',a.size_bytes) ORDER BY a.sort_order,a.created_at)
      FROM public.social_post_assets a WHERE a.post_id=p.id),'[]'::jsonb)
  ) ORDER BY t.created_at),'[]'::jsonb) INTO v_result
  FROM claimed t
  JOIN public.social_posts p ON p.id=t.post_id
  JOIN public.social_connections c ON c.id=t.connection_id
  JOIN public.social_connection_secrets s ON s.connection_id=c.id
  LEFT JOIN public.social_post_variants v ON v.post_id=p.id AND v.platform=t.platform;
  RETURN COALESCE(v_result,'[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.social_complete_target(
  p_target_id uuid,p_success boolean,p_provider_post_id text DEFAULT NULL,
  p_provider_post_url text DEFAULT NULL,p_provider_container_id text DEFAULT NULL,
  p_error_code text DEFAULT NULL,p_error_message text DEFAULT NULL,
  p_retryable boolean DEFAULT false,p_secret text DEFAULT NULL
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_target public.social_post_targets%ROWTYPE; v_post_status text; v_actor text := public.current_user_email();
BEGIN
  SELECT * INTO v_target FROM public.social_post_targets WHERE id=p_target_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'target unavailable' USING ERRCODE='P0002'; END IF;
  IF NOT public.social_scheduler_authorized(p_secret)
     AND (v_actor IS NULL OR NOT public.has_merchant_access(v_target.merchant_id, ARRAY['owner','manager'])) THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501';
  END IF;
  PERFORM set_config('ajax.internal','1',true);
  UPDATE public.social_publish_attempts SET
    status=CASE WHEN p_success THEN 'succeeded' ELSE 'failed' END,
    error_code=left(p_error_code,160),error_message=left(p_error_message,1000),finished_at=now()
   WHERE target_id=p_target_id AND attempt_no=v_target.attempts;
  IF p_success THEN
    UPDATE public.social_post_targets SET status='published',provider_post_id=left(p_provider_post_id,240),
      provider_post_url=p_provider_post_url,provider_container_id=left(p_provider_container_id,240),
      lease_until=NULL,next_attempt_at=NULL,last_error_code=NULL,last_error_message=NULL,
      published_at=now(),updated_at=now() WHERE id=p_target_id;
  ELSE
    UPDATE public.social_post_targets SET
      status=CASE WHEN p_retryable AND attempts<5 THEN 'failed' ELSE 'failed' END,
      provider_container_id=COALESCE(left(p_provider_container_id,240),provider_container_id),
      lease_until=NULL,
      next_attempt_at=CASE WHEN p_retryable AND attempts<5
        THEN now() + make_interval(mins => LEAST(60, power(2,attempts)::integer * 2)) ELSE NULL END,
      last_error_code=left(p_error_code,160),last_error_message=left(p_error_message,1000),updated_at=now()
     WHERE id=p_target_id;
    IF p_error_code IN ('token_expired','invalid_token','permission_revoked') THEN
      UPDATE public.social_connections SET status='expired',last_error_code=left(p_error_code,160),
        last_error_message=left(p_error_message,1000),updated_at=now() WHERE id=v_target.connection_id;
    END IF;
  END IF;
  SELECT CASE
    WHEN count(*) FILTER (WHERE status='published')=count(*) THEN 'published'
    WHEN count(*) FILTER (WHERE status='published')>0 AND count(*) FILTER (WHERE status IN ('pending','publishing'))=0 THEN 'partial'
    WHEN count(*) FILTER (WHERE status IN ('pending','publishing'))>0 THEN 'publishing'
    ELSE 'failed' END INTO v_post_status
  FROM public.social_post_targets WHERE post_id=v_target.post_id;
  UPDATE public.social_posts SET status=v_post_status,
    published_at=CASE WHEN v_post_status IN ('published','partial') THEN COALESCE(published_at,now()) ELSE published_at END,
    updated_at=now() WHERE id=v_target.post_id;
  INSERT INTO public.audit_log(merchant_id,actor,action,meta)
  VALUES(v_target.merchant_id,COALESCE(v_actor,'social-scheduler'),
    CASE WHEN p_success THEN 'social_post_published' ELSE 'social_post_failed' END,
    jsonb_build_object('platform',v_target.platform,'target_id',p_target_id,'post_id',v_target.post_id,
      'provider_post_id',p_provider_post_id,'error_code',p_error_code));
  RETURN v_post_status;
END $$;

CREATE OR REPLACE FUNCTION public.social_update_connection_token(
  p_connection_id uuid,p_encrypted_access_token text,p_encrypted_refresh_token text,
  p_token_expires_at timestamptz,p_refresh_expires_at timestamptz,p_secret text DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
DECLARE v_conn public.social_connections%ROWTYPE;
BEGIN
  SELECT * INTO v_conn FROM public.social_connections WHERE id=p_connection_id FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF NOT public.social_scheduler_authorized(p_secret)
     AND NOT public.has_merchant_access(v_conn.merchant_id, ARRAY['owner','manager']) THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501';
  END IF;
  UPDATE public.social_connection_secrets SET encrypted_access_token=p_encrypted_access_token,
    encrypted_refresh_token=COALESCE(p_encrypted_refresh_token,encrypted_refresh_token),updated_at=now()
   WHERE connection_id=p_connection_id;
  UPDATE public.social_connections SET status='connected',token_expires_at=p_token_expires_at,
    refresh_expires_at=COALESCE(p_refresh_expires_at,refresh_expires_at),last_sync_at=now(),
    last_error_code=NULL,last_error_message=NULL,updated_at=now() WHERE id=p_connection_id;
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.social_claim_token_refresh(p_secret text,p_limit integer DEFAULT 20)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp' AS $$
BEGIN
  IF NOT public.social_scheduler_authorized(p_secret) THEN RAISE EXCEPTION 'unauthorized' USING ERRCODE='42501'; END IF;
  RETURN COALESCE((SELECT jsonb_agg(row_to_json(x)::jsonb) FROM (
    SELECT c.id AS connection_id,c.merchant_id,c.platform,c.provider_account_id,c.account_type,
      c.token_expires_at,c.refresh_expires_at,s.encrypted_access_token,s.encrypted_refresh_token
    FROM public.social_connections c JOIN public.social_connection_secrets s ON s.connection_id=c.id
    WHERE c.status IN ('connected','expired')
      AND c.token_expires_at IS NOT NULL AND c.token_expires_at < now()+interval '7 days'
    ORDER BY c.token_expires_at LIMIT LEAST(GREATEST(p_limit,1),50)
  ) x),'[]'::jsonb);
END $$;

REVOKE ALL ON FUNCTION public.social_create_oauth_state(uuid,text,text,text,text),
  public.social_consume_oauth_state(text),public.social_stage_pending_accounts(uuid,jsonb),
  public.social_list_pending_accounts(uuid),public.social_select_pending_account(uuid),
  public.social_get_connection_secret(uuid),public.social_disconnect_connection(uuid),
  public.social_delete_provider_user(text,text,text),
  public.social_claim_targets(uuid,text,integer),
  public.social_complete_target(uuid,boolean,text,text,text,text,text,boolean,text),
  public.social_update_connection_token(uuid,text,text,timestamptz,timestamptz,text),
  public.social_claim_token_refresh(text,integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.social_create_oauth_state(uuid,text,text,text,text),
  public.social_consume_oauth_state(text),public.social_stage_pending_accounts(uuid,jsonb),
  public.social_list_pending_accounts(uuid),public.social_select_pending_account(uuid),
  public.social_get_connection_secret(uuid),public.social_disconnect_connection(uuid),
  public.social_claim_targets(uuid,text,integer),
  public.social_complete_target(uuid,boolean,text,text,text,text,text,boolean,text),
  public.social_update_connection_token(uuid,text,text,timestamptz,timestamptz,text)
  TO authenticated;
-- Scheduler/data-deletion RPCs are called by the app server with the
-- authenticated anon-key client plus the internal secret; the secret hash
-- check inside each function is the authorization boundary.
GRANT EXECUTE ON FUNCTION public.social_delete_provider_user(text,text,text),
  public.social_claim_token_refresh(text,integer) TO anon, authenticated;

-- Public-read media bucket: assets are intended for publication and provider
-- fetch. Paths are merchant-scoped random UUIDs; listing is not granted.
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES('social-media','social-media',true,104857600,ARRAY[
  'image/jpeg','image/png','image/webp','image/gif',
  'video/mp4','video/quicktime','video/webm','application/pdf'])
ON CONFLICT (id) DO UPDATE SET public=true,file_size_limit=104857600,
  allowed_mime_types=EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS social_media_public_read ON storage.objects;
CREATE POLICY social_media_public_read ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id='social-media');
DROP POLICY IF EXISTS social_media_insert ON storage.objects;
CREATE POLICY social_media_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id='social-media'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND public.has_merchant_access(((storage.foldername(name))[1])::uuid, ARRAY['owner','manager'])
  );
DROP POLICY IF EXISTS social_media_update ON storage.objects;
CREATE POLICY social_media_update ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id='social-media'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND public.has_merchant_access(((storage.foldername(name))[1])::uuid, ARRAY['owner','manager'])
  ) WITH CHECK (
    bucket_id='social-media'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND public.has_merchant_access(((storage.foldername(name))[1])::uuid, ARRAY['owner','manager'])
  );
DROP POLICY IF EXISTS social_media_delete ON storage.objects;
CREATE POLICY social_media_delete ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id='social-media'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND public.has_merchant_access(((storage.foldername(name))[1])::uuid, ARRAY['owner','manager'])
  );
