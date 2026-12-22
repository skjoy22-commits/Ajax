-- 0023_platform_admin.sql
-- Ajax Platform Admin v1. Apply AFTER 0022. Payment remains OFF: this
-- migration does not change app_config.payments_enabled and order approval
-- still delegates to admin_set_verification(), which rejects activation
-- while payments are disabled and blocks self-approval.
-- Dry-run: BEGIN; \i this file; inspect admin_snapshot() as an admin; ROLLBACK;
-- Rollback note: dropping new tables loses admin notes/flags/support replies;
-- export them first. Functions can be dropped without touching merchant data.

ALTER TABLE public.platform_admins
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'owner',
  ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS auth_user_id uuid UNIQUE,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
-- Bind existing admins to their confirmed auth user when unambiguous.
-- Preflight must verify every existing row; unbound rows remain email-matched
-- only as a transitional fallback and should be resolved before adding roles.
UPDATE public.platform_admins pa
SET auth_user_id=u.id
FROM auth.users u
WHERE pa.auth_user_id IS NULL
  AND lower(u.email)=pa.email
  AND u.email_confirmed_at IS NOT NULL
  AND (SELECT count(*) FROM auth.users u2 WHERE lower(u2.email)=pa.email)=1;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='platform_admins_role_check') THEN
    ALTER TABLE public.platform_admins ADD CONSTRAINT platform_admins_role_check
      CHECK (role IN ('owner','ops','support','viewer'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.merchant_admin_profiles (
  merchant_id uuid PRIMARY KEY REFERENCES public.merchants(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  suspended_reason text,
  suspended_at timestamptz,
  suspended_by text,
  tags text[] NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.admin_merchant_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 2000),
  author_email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_merchant_notes_merchant_idx
  ON public.admin_merchant_notes (merchant_id, created_at DESC);

ALTER TABLE public.support_tickets
  ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS assigned_to text,
  ADD COLUMN IF NOT EXISTS first_response_at timestamptz,
  ADD COLUMN IF NOT EXISTS resolved_at timestamptz;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='support_tickets_priority_check') THEN
    ALTER TABLE public.support_tickets ADD CONSTRAINT support_tickets_priority_check
      CHECK (priority IN ('low','normal','high','urgent'));
  END IF;
END $$;
CREATE TABLE IF NOT EXISTS public.support_ticket_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  author_type text NOT NULL CHECK (author_type IN ('admin','internal','merchant')),
  author_email text NOT NULL,
  body text NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 5000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS support_ticket_messages_ticket_idx
  ON public.support_ticket_messages (ticket_id, created_at);

CREATE TABLE IF NOT EXISTS public.feature_flags (
  key text PRIMARY KEY CHECK (key ~ '^[a-z][a-z0-9_]{2,63}$'),
  description text NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  rollout_percent integer NOT NULL DEFAULT 0 CHECK (rollout_percent BETWEEN 0 AND 100),
  enforcement_status text NOT NULL DEFAULT 'not_wired'
    CHECK (enforcement_status IN ('not_wired','server_enforced')),
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.feature_flags (key, description, enabled, rollout_percent) VALUES
  ('ai_kill_switch','Emergency stop for AI generation (enforcement wiring pending)',false,0),
  ('whatsapp_kill_switch','Emergency stop for WhatsApp automation (enforcement wiring pending)',false,0),
  ('ads_studio_beta','Ads Studio beta release control (enforcement wiring pending)',false,0),
  ('content_studio_beta','Content Studio beta release control (enforcement wiring pending)',false,0)
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.admin_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid REFERENCES public.merchants(id) ON DELETE SET NULL,
  actor text NOT NULL,
  action text NOT NULL,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_audit_log_created_idx ON public.admin_audit_log(created_at DESC);
CREATE INDEX IF NOT EXISTS admin_audit_log_merchant_idx ON public.admin_audit_log(merchant_id,created_at DESC);
CREATE INDEX IF NOT EXISTS merchants_created_idx ON public.merchants(created_at DESC);
CREATE INDEX IF NOT EXISTS support_tickets_status_created_idx ON public.support_tickets(status,created_at DESC);
CREATE INDEX IF NOT EXISTS support_tickets_merchant_created_idx ON public.support_tickets(merchant_id,created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_created_idx ON public.audit_log(created_at DESC);
CREATE INDEX IF NOT EXISTS mitra_usage_created_idx ON public.mitra_usage(created_at DESC);
CREATE INDEX IF NOT EXISTS sms_queue_status_send_idx ON public.sms_queue(status,send_at);
CREATE INDEX IF NOT EXISTS bookings_merchant_created_idx ON public.bookings(merchant_id,created_at DESC);
CREATE INDEX IF NOT EXISTS conversations_merchant_created_idx ON public.conversations(merchant_id,created_at DESC);

ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.merchant_admin_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_merchant_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_ticket_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feature_flags ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS admin_audit_log_no_direct ON public.admin_audit_log;
DROP POLICY IF EXISTS merchant_admin_profiles_no_direct ON public.merchant_admin_profiles;
DROP POLICY IF EXISTS admin_merchant_notes_no_direct ON public.admin_merchant_notes;
DROP POLICY IF EXISTS support_ticket_messages_no_direct ON public.support_ticket_messages;
DROP POLICY IF EXISTS feature_flags_no_direct ON public.feature_flags;
CREATE POLICY admin_audit_log_no_direct ON public.admin_audit_log FOR ALL USING (false) WITH CHECK (false);
CREATE POLICY merchant_admin_profiles_no_direct ON public.merchant_admin_profiles FOR ALL USING (false) WITH CHECK (false);
CREATE POLICY admin_merchant_notes_no_direct ON public.admin_merchant_notes FOR ALL USING (false) WITH CHECK (false);
CREATE POLICY support_ticket_messages_no_direct ON public.support_ticket_messages FOR ALL USING (false) WITH CHECK (false);
CREATE POLICY feature_flags_no_direct ON public.feature_flags FOR ALL USING (false) WITH CHECK (false);
REVOKE ALL ON public.admin_audit_log, public.merchant_admin_profiles, public.admin_merchant_notes,
  public.support_ticket_messages, public.feature_flags FROM anon, authenticated;

-- Merchants may create/read their tickets only. Admin fields and status are
-- RPC-only; deleting a ticket must not cascade away admin replies/notes.
DROP POLICY IF EXISTS support_tickets_role_access ON public.support_tickets;
DROP POLICY IF EXISTS support_tickets_owner ON public.support_tickets;
DROP POLICY IF EXISTS support_tickets_merchant_select ON public.support_tickets;
DROP POLICY IF EXISTS support_tickets_merchant_insert ON public.support_tickets;
CREATE POLICY support_tickets_merchant_select ON public.support_tickets
  FOR SELECT TO authenticated USING (public.merchant_role(merchant_id) IS NOT NULL);
CREATE POLICY support_tickets_merchant_insert ON public.support_tickets
  FOR INSERT TO authenticated
  WITH CHECK (public.merchant_role(merchant_id) IS NOT NULL AND status='open'
    AND priority='normal' AND assigned_to IS NULL
    AND first_response_at IS NULL AND resolved_at IS NULL);
REVOKE UPDATE, DELETE ON public.support_tickets FROM authenticated;

CREATE OR REPLACE FUNCTION public.admin_role()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$ SELECT role FROM public.platform_admins
      WHERE email=public.current_user_email() AND active=true
        AND (auth_user_id IS NULL OR auth_user_id=auth.uid()) $$;
CREATE OR REPLACE FUNCTION public.admin_is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$ SELECT public.admin_role() IS NOT NULL $$;
CREATE OR REPLACE FUNCTION public.admin_require(p_roles text[])
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$ DECLARE v_role text := public.admin_role(); BEGIN
  IF v_role IS NULL OR NOT (v_role = ANY(p_roles)) THEN RAISE EXCEPTION 'admin permission denied'; END IF;
  RETURN v_role; END $$;
CREATE OR REPLACE FUNCTION public.admin_audit(p_merchant uuid, p_action text, p_meta jsonb)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$ INSERT INTO public.admin_audit_log (merchant_id, actor, action, meta)
      VALUES (p_merchant, public.current_user_email(), p_action, COALESCE(p_meta,'{}'::jsonb)) $$;
REVOKE ALL ON FUNCTION public.admin_role(), public.admin_require(text[]),
  public.admin_audit(uuid,text,jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_is_admin() TO authenticated;

-- Suspension enforcement: new bookings/enquiries are blocked, data retained,
-- merchant login is not blocked. Existing bookings are untouched.
CREATE OR REPLACE FUNCTION public.block_suspended_merchant_activity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.merchant_admin_profiles
             WHERE merchant_id=NEW.merchant_id AND status='suspended') THEN
    RAISE EXCEPTION 'merchant suspended';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_block_suspended_booking ON public.bookings;
CREATE TRIGGER trg_block_suspended_booking BEFORE INSERT ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.block_suspended_merchant_activity();
DROP TRIGGER IF EXISTS trg_block_suspended_conversation ON public.conversations;
CREATE TRIGGER trg_block_suspended_conversation BEFORE INSERT ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.block_suspended_merchant_activity();
DROP TRIGGER IF EXISTS trg_block_suspended_message ON public.messages;
CREATE TRIGGER trg_block_suspended_message BEFORE INSERT ON public.messages
  FOR EACH ROW WHEN (NEW.sender IN ('customer','chatbot'))
  EXECUTE FUNCTION public.block_suspended_merchant_activity();
REVOKE ALL ON FUNCTION public.block_suspended_merchant_activity() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_mask_email(p_value text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path='public','pg_temp'
AS $$ SELECT CASE WHEN p_value IS NULL OR position('@' in p_value)=0 THEN NULL
  ELSE left(split_part(p_value,'@',1),2)||'••••@'||split_part(p_value,'@',2) END $$;
CREATE OR REPLACE FUNCTION public.admin_mask_phone(p_value text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path='public','pg_temp'
AS $$ SELECT CASE WHEN p_value IS NULL OR length(regexp_replace(p_value,'\D','','g'))<7 THEN NULL
  ELSE left(regexp_replace(p_value,'\D','','g'),3)||'••••'||right(regexp_replace(p_value,'\D','','g'),3) END $$;
CREATE OR REPLACE FUNCTION public.admin_mask_trx(p_value text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path='public','pg_temp'
AS $$ SELECT CASE WHEN p_value IS NULL OR length(trim(p_value))<6 THEN NULL
  ELSE left(trim(p_value),3)||'••••'||right(trim(p_value),3) END $$;
REVOKE ALL ON FUNCTION public.admin_mask_email(text), public.admin_mask_phone(text),
  public.admin_mask_trx(text) FROM PUBLIC, anon, authenticated;

-- Legacy 0022 admin RPCs must obey the same RBAC as Admin v1.
CREATE OR REPLACE FUNCTION public.admin_pending_list()
RETURNS TABLE (
  id uuid, merchant_id uuid, merchant_name text, merchant_owner_email text,
  plan_id text, trx_id text, amount_bdt numeric, payment_method text,
  sender_msisdn text, submitted_at timestamptz, started_at timestamptz
) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$ BEGIN
  PERFORM public.admin_require(ARRAY['owner','ops']);
  RETURN QUERY
  SELECT s.id,s.merchant_id,m.name,public.admin_mask_email(m.owner_email),s.plan_id,
    public.admin_mask_trx(s.trx_id),s.amount_bdt,s.payment_method,
    public.admin_mask_phone(s.sender_msisdn),s.submitted_at,s.started_at
  FROM public.subscriptions s JOIN public.merchants m ON m.id=s.merchant_id
  WHERE s.status='pending' AND lower(m.owner_email)<>public.current_user_email()
  ORDER BY s.submitted_at ASC;
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_verification(
  p_sub uuid, p_approve boolean, p_reason text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$ DECLARE v_sub public.subscriptions%ROWTYPE; v_owner text; v_actor text := public.current_user_email(); BEGIN
  PERFORM public.admin_require(ARRAY['owner','ops']);
  IF p_approve IS NULL THEN RAISE EXCEPTION 'approve flag required'; END IF;
  SELECT s.* INTO v_sub FROM public.subscriptions s WHERE s.id=p_sub FOR UPDATE;
  IF v_sub.id IS NULL THEN RAISE EXCEPTION 'subscription not found'; END IF;
  SELECT lower(owner_email) INTO v_owner FROM public.merchants WHERE id=v_sub.merchant_id;
  IF v_owner=v_actor THEN RAISE EXCEPTION 'self approval is not allowed'; END IF;
  IF v_sub.status='active' AND v_sub.verified AND p_approve THEN
    RETURN jsonb_build_object('ok',true,'already_active',true);
  END IF;
  IF v_sub.status<>'pending' THEN RAISE EXCEPTION 'subscription is not pending'; END IF;
  IF p_approve THEN
    IF NOT public.payments_enabled() THEN RAISE EXCEPTION 'payments disabled'; END IF;
    IF COALESCE(v_sub.amount_bdt,0)<=0 OR v_sub.trx_id IS NULL
       OR v_sub.trx_id !~ '^[A-Z0-9]{6,32}$'
       OR v_sub.payment_method IS NULL
       OR (v_sub.sender_msisdn IS NOT NULL AND v_sub.sender_msisdn !~ '^01[3-9][0-9]{8}$') THEN
      RAISE EXCEPTION 'payment integrity check failed';
    END IF;
    RETURN public.activate_subscription_internal(p_sub,v_actor,NULL);
  END IF;
  IF length(trim(COALESCE(p_reason,'')))<3 THEN RAISE EXCEPTION 'rejection reason required'; END IF;
  UPDATE public.subscriptions SET status='rejected',verified=false,rejected_at=now(),
    rejection_reason=left(trim(p_reason),500),verified_by=v_actor,updated_at=now()
  WHERE id=p_sub;
  INSERT INTO public.admin_audit_log(merchant_id,actor,action,meta)
  VALUES(v_sub.merchant_id,v_actor,'subscription_rejected',
    jsonb_build_object('subscription_id',p_sub,'reason',left(trim(p_reason),500)));
  RETURN jsonb_build_object('ok',true,'rejected',true);
END $$;
REVOKE ALL ON FUNCTION public.admin_pending_list(), public.admin_set_verification(uuid,boolean,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_pending_list(), public.admin_set_verification(uuid,boolean,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_snapshot()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_role text := public.admin_require(ARRAY['owner','ops','support','viewer']);
BEGIN
RETURN jsonb_build_object(
 'generated_at', now(),
 'payments_enabled_db', public.payments_enabled(),
 'actor', jsonb_build_object('email', public.current_user_email(), 'role', v_role),
 'counts', jsonb_build_object(
   'merchants',(SELECT count(*) FROM public.merchants),
   'pending_orders',(SELECT count(*) FROM public.subscriptions WHERE status='pending'),
   'active_paid',(SELECT count(*) FROM public.subscriptions WHERE status='active' AND verified=true AND expires_at>now() AND plan_id<>'free'),
   'open_tickets',(SELECT count(*) FROM public.support_tickets WHERE status='open'),
   'expiring_7d',(SELECT count(*) FROM public.subscriptions WHERE status='active' AND verified=true AND expires_at BETWEEN now() AND now()+interval '7 days'),
   'low_credits',(SELECT count(*) FROM public.merchants WHERE credit_balance<=25),
   'bookings_30d',(SELECT count(*) FROM public.bookings WHERE created_at>=now()-interval '30 days'),
   'enquiries_30d',(SELECT count(*) FROM public.conversations WHERE channel='web_enquiry' AND created_at>=now()-interval '30 days'),
   'pending_value_bdt',(SELECT COALESCE(sum(amount_bdt),0) FROM public.subscriptions WHERE status='pending'),
   'verified_collected_bdt',(SELECT COALESCE(sum(amount_bdt),0) FROM public.subscriptions WHERE verified=true AND status IN ('active','expired'))
 ),
 'merchants', COALESCE((SELECT jsonb_agg(row_to_json(x) ORDER BY x.created_at DESC) FROM (
   SELECT m.id,m.name,m.slug,m.business_type,public.admin_mask_email(m.owner_email) owner_email,m.created_at,m.credit_balance,
     m.monthly_credit_cap,m.mitra_paused,COALESCE(p.status,'active') admin_status,
     p.suspended_reason,COALESCE(p.tags,'{}') tags,
     COALESCE(cur.plan_id,'free') plan_id,cur.status subscription_status,cur.expires_at subscription_expires_at,
     (SELECT count(*) FROM public.services s WHERE s.merchant_id=m.id AND s.active) services_count,
     (SELECT count(*) FROM public.booking_hours h WHERE h.merchant_id=m.id) hours_count,
     (SELECT count(*) FROM public.customers c WHERE c.merchant_id=m.id) customers_count,
     (SELECT count(*) FROM public.bookings b WHERE b.merchant_id=m.id) bookings_count,
     (SELECT count(*) FROM public.bookings b WHERE b.merchant_id=m.id AND b.created_at>=now()-interval '30 days') bookings_30d,
     (SELECT count(*) FROM public.conversations c WHERE c.merchant_id=m.id AND c.channel='web_enquiry') enquiries_count,
     (SELECT count(*) FROM public.support_tickets t WHERE t.merchant_id=m.id AND t.status='open') open_tickets,
     (SELECT COALESCE(sum(credits),0) FROM public.mitra_usage u WHERE u.merchant_id=m.id AND u.created_at>=now()-interval '30 days') ai_credits_30d,
     (SELECT count(*) FROM public.sms_queue q WHERE q.merchant_id=m.id AND q.send_at>=now()-interval '30 days' AND q.status IN ('pending','sending','sent')) sms_30d,
     (SELECT max(created_at) FROM public.bookings b WHERE b.merchant_id=m.id) last_booking_at,
     (SELECT max(created_at) FROM public.conversations c WHERE c.merchant_id=m.id AND c.channel='web_enquiry') last_enquiry_at
   FROM public.merchants m
   LEFT JOIN public.merchant_admin_profiles p ON p.merchant_id=m.id
   LEFT JOIN LATERAL (SELECT plan_id,status,expires_at FROM public.subscriptions s
     WHERE s.merchant_id=m.id AND s.status='active' AND s.verified=true AND s.expires_at>now()
     ORDER BY CASE s.plan_id WHEN 'business' THEN 2 WHEN 'growth' THEN 1 ELSE 0 END DESC, s.expires_at DESC LIMIT 1) cur ON true
   ORDER BY m.created_at DESC LIMIT 500) x),'[]'::jsonb),
 'orders', CASE WHEN v_role IN ('owner','ops') THEN COALESCE((SELECT jsonb_agg(row_to_json(x) ORDER BY x.submitted_at ASC NULLS LAST) FROM (
   SELECT s.id,s.merchant_id,m.name merchant_name,m.slug merchant_slug,public.admin_mask_email(m.owner_email) owner_email,s.plan_id,
     s.amount_bdt expected_amount_bdt,s.amount_bdt,s.payment_method,public.admin_mask_phone(s.sender_msisdn) sender_msisdn,public.admin_mask_trx(s.trx_id) trx_id,
     s.status,s.verified,s.submitted_at,s.started_at,s.expires_at,s.verified_at,s.verified_by,
     s.rejected_at,s.rejection_reason,s.cancel_at_period_end,s.scheduled_plan_id,
     lower(m.owner_email)=public.current_user_email() is_self_owned,
     CASE WHEN s.trx_id IS NULL THEN 0 ELSE (SELECT count(*) FROM public.subscriptions d WHERE d.trx_id=s.trx_id) END duplicate_trx_count,
     (SELECT count(*) FROM public.subscriptions d WHERE d.merchant_id=s.merchant_id AND d.status='pending') merchant_pending_count,
     (SELECT count(*) FROM public.subscriptions d WHERE d.merchant_id=s.merchant_id AND d.status='rejected') merchant_rejected_count,
     COALESCE((SELECT d.plan_id FROM public.subscriptions d WHERE d.merchant_id=s.merchant_id AND d.status='active' AND d.verified=true AND d.expires_at>now() ORDER BY d.expires_at DESC LIMIT 1),'free') merchant_active_plan
   FROM public.subscriptions s JOIN public.merchants m ON m.id=s.merchant_id
   LEFT JOIN public.plans pl ON pl.id=s.plan_id
   ORDER BY s.submitted_at DESC NULLS LAST LIMIT 500) x),'[]'::jsonb) ELSE '[]'::jsonb END,
 'plans', COALESCE((SELECT jsonb_agg(row_to_json(x) ORDER BY x.price_bdt) FROM (
   SELECT p.id,p.price_bdt,p.credits,p.sms,p.max_channels,p.active,
     (SELECT count(*) FROM public.subscriptions s WHERE s.plan_id=p.id AND s.status='active' AND s.verified=true AND s.expires_at>now()) subscriber_count,
     (SELECT count(*) FROM public.subscriptions s WHERE s.plan_id=p.id AND s.status='pending') pending_count
   FROM public.plans p) x),'[]'::jsonb),
 'tickets', CASE WHEN v_role IN ('owner','ops','support') THEN COALESCE((SELECT jsonb_agg(row_to_json(x) ORDER BY x.created_at DESC) FROM (
   SELECT t.id,t.merchant_id,m.name merchant_name,t.subject,t.message,t.category,t.status,
     t.priority,t.assigned_to,t.created_at,t.updated_at,t.first_response_at,t.resolved_at,
     COALESCE((SELECT jsonb_agg(jsonb_build_object('id',msg.id,'author_type',msg.author_type,
       'author_email',public.admin_mask_email(msg.author_email),'body',msg.body,'created_at',msg.created_at) ORDER BY msg.created_at)
       FROM public.support_ticket_messages msg WHERE msg.ticket_id=t.id),'[]'::jsonb) messages
   FROM public.support_tickets t JOIN public.merchants m ON m.id=t.merchant_id
   ORDER BY t.created_at DESC LIMIT 300) x),'[]'::jsonb) ELSE '[]'::jsonb END,
 'audit', CASE WHEN v_role IN ('owner','ops') THEN COALESCE((SELECT jsonb_agg(row_to_json(x) ORDER BY x.created_at DESC) FROM (
   SELECT a.id,a.merchant_id,m.name merchant_name,public.admin_mask_email(a.actor) actor,a.action,
     regexp_replace(COALESCE(a.meta,'{}'::jsonb)::text,'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}','[masked-email]','g')::jsonb meta,a.created_at
   FROM (SELECT * FROM public.admin_audit_log
         UNION ALL SELECT * FROM public.audit_log WHERE action NOT LIKE 'admin_%') a
   LEFT JOIN public.merchants m ON m.id=a.merchant_id
   ORDER BY a.created_at DESC LIMIT 300) x),'[]'::jsonb) ELSE '[]'::jsonb END,
 'invoices', CASE WHEN v_role IN ('owner','ops') THEN COALESCE((SELECT jsonb_agg(row_to_json(x) ORDER BY x.created_at DESC) FROM (
   SELECT i.id,i.merchant_id,m.name merchant_name,i.invoice_number,split_part(i.customer_name,' ',1)||CASE WHEN position(' ' in i.customer_name)>0 THEN ' •••' ELSE '' END customer_name,i.service_name,
     i.amount_bdt,i.paid_bdt,i.status,i.due_date,i.created_at
   FROM public.invoices i JOIN public.merchants m ON m.id=i.merchant_id
   ORDER BY i.created_at DESC LIMIT 300) x),'[]'::jsonb) ELSE '[]'::jsonb END,
 'credit_ledger', CASE WHEN v_role IN ('owner','ops') THEN COALESCE((SELECT jsonb_agg(row_to_json(x) ORDER BY x.created_at DESC) FROM (
   SELECT l.id,l.merchant_id,m.name merchant_name,l.subscription_id,l.delta,l.balance_after,
     l.reason,public.admin_mask_email(l.actor) actor,'{}'::jsonb metadata,l.created_at
   FROM public.credit_ledger l JOIN public.merchants m ON m.id=l.merchant_id
   ORDER BY l.created_at DESC LIMIT 300) x),'[]'::jsonb) ELSE '[]'::jsonb END,
 'usage', jsonb_build_object(
   'ai_credits_30d',(SELECT COALESCE(sum(credits),0) FROM public.mitra_usage WHERE created_at>=now()-interval '30 days'),
   'ai_events_30d',(SELECT count(*) FROM public.mitra_usage WHERE created_at>=now()-interval '30 days'),
   'sms_sent_30d',(SELECT count(*) FROM public.sms_queue WHERE status='sent' AND COALESCE(sent_at,send_at)>=now()-interval '30 days'),
   'sms_failed_30d',(SELECT count(*) FROM public.sms_queue WHERE status='failed' AND send_at>=now()-interval '30 days'),
   'sms_pending',(SELECT count(*) FROM public.sms_queue WHERE status IN ('pending','sending')),
   'whatsapp_conversations_30d',(SELECT count(*) FROM public.conversations WHERE channel LIKE '%whatsapp%' AND created_at>=now()-interval '30 days'),
   'top_merchants',COALESCE((SELECT jsonb_agg(row_to_json(x) ORDER BY x.ai_credits DESC) FROM (
      SELECT m.id merchant_id,m.name merchant_name,
        COALESCE((SELECT sum(credits) FROM public.mitra_usage u WHERE u.merchant_id=m.id AND u.created_at>=now()-interval '30 days'),0) ai_credits,
        (SELECT count(*) FROM public.sms_queue q WHERE q.merchant_id=m.id AND q.send_at>=now()-interval '30 days') sms_count
      FROM public.merchants m ORDER BY ai_credits DESC LIMIT 10) x),'[]'::jsonb)
 ),
 'feature_flags', COALESCE((SELECT jsonb_agg(row_to_json(f) ORDER BY f.key) FROM public.feature_flags f),'[]'::jsonb),
 'admins', CASE WHEN v_role IN ('owner','ops') THEN COALESCE((SELECT jsonb_agg(row_to_json(a) ORDER BY a.created_at) FROM (
   SELECT public.admin_mask_email(email) email,role,active,created_at,public.admin_mask_email(created_by) created_by FROM public.platform_admins) a),'[]'::jsonb) ELSE '[]'::jsonb END,
 'notes', CASE WHEN v_role IN ('owner','ops') THEN COALESCE((SELECT jsonb_agg(row_to_json(n) ORDER BY n.created_at DESC) FROM (
   SELECT id,merchant_id,body,public.admin_mask_email(author_email) author_email,created_at FROM public.admin_merchant_notes
   ORDER BY created_at DESC LIMIT 300) n),'[]'::jsonb) ELSE '[]'::jsonb END,
 'health', jsonb_build_object(
   'sms_failed',(SELECT count(*) FROM public.sms_queue WHERE status='failed'),
   'sms_pending',(SELECT count(*) FROM public.sms_queue WHERE status IN ('pending','sending')),
   'whatsapp_connections',(SELECT count(*) FROM public.merchant_whatsapp_connections WHERE active=true),
   'mitra_paused_merchants',(SELECT count(*) FROM public.merchants WHERE mitra_paused=true),
   'suspended_merchants',(SELECT count(*) FROM public.merchant_admin_profiles WHERE status='suspended'),
   'latest_audit_at',(SELECT max(created_at) FROM public.audit_log),
   'latest_booking_at',(SELECT max(created_at) FROM public.bookings),
   'latest_sms_sent_at',(SELECT max(sent_at) FROM public.sms_queue)
 )
);
END $$;

CREATE OR REPLACE FUNCTION public.admin_order_decide(p_sub uuid, p_approve boolean, p_reason_code text, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$ DECLARE v_result jsonb; v_merchant uuid; BEGIN
  PERFORM public.admin_require(ARRAY['owner','ops']);
  IF p_approve IS NULL THEN RAISE EXCEPTION 'approve flag required'; END IF;
  IF NOT p_approve AND COALESCE(trim(p_reason_code),'') NOT IN
    ('amount_mismatch','trx_not_found','duplicate','wrong_number','fraud_suspected','other') THEN
    RAISE EXCEPTION 'reason code required';
  END IF;
  SELECT merchant_id INTO v_merchant FROM public.subscriptions WHERE id=p_sub;
  IF v_merchant IS NULL THEN RAISE EXCEPTION 'subscription not found'; END IF;
  -- Existing RPC preserves payment-off and self-approval blocks.
  v_result := public.admin_set_verification(p_sub, p_approve,
    CASE WHEN p_approve THEN NULL ELSE p_reason_code || ': ' || left(trim(COALESCE(p_reason,'')),450) END);
  PERFORM public.admin_audit(v_merchant, CASE WHEN p_approve THEN 'admin_order_approve_requested' ELSE 'admin_order_rejected' END,
    jsonb_build_object('subscription_id',p_sub,'reason_code',p_reason_code));
  RETURN v_result;
END $$;

CREATE OR REPLACE FUNCTION public.admin_order_reveal(p_sub uuid, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$ DECLARE v_row record; BEGIN
  PERFORM public.admin_require(ARRAY['owner','ops']);
  IF length(trim(COALESCE(p_reason,'')))<3 THEN RAISE EXCEPTION 'reveal reason required'; END IF;
  SELECT s.merchant_id,m.owner_email,s.sender_msisdn,s.trx_id INTO v_row
  FROM public.subscriptions s JOIN public.merchants m ON m.id=s.merchant_id WHERE s.id=p_sub;
  IF v_row.merchant_id IS NULL THEN RAISE EXCEPTION 'subscription not found'; END IF;
  PERFORM public.admin_audit(v_row.merchant_id,'admin_order_pii_revealed',
    jsonb_build_object('subscription_id',p_sub,'reason',left(trim(p_reason),500)));
  RETURN jsonb_build_object('owner_email',v_row.owner_email,'sender_msisdn',v_row.sender_msisdn,'trx_id',v_row.trx_id);
END $$;

CREATE OR REPLACE FUNCTION public.admin_support_update(
  p_ticket uuid, p_status text, p_priority text, p_assigned_to text,
  p_reply text, p_internal_note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$ DECLARE v_ticket public.support_tickets%ROWTYPE; v_actor text := public.current_user_email(); BEGIN
  PERFORM public.admin_require(ARRAY['owner','ops','support']);
  SELECT * INTO v_ticket FROM public.support_tickets WHERE id=p_ticket FOR UPDATE;
  IF v_ticket.id IS NULL THEN RAISE EXCEPTION 'ticket not found'; END IF;
  IF p_status NOT IN ('open','resolved','closed') OR p_priority NOT IN ('low','normal','high','urgent') THEN
    RAISE EXCEPTION 'invalid support update';
  END IF;
  UPDATE public.support_tickets SET status=p_status, priority=p_priority,
    assigned_to=NULLIF(left(trim(COALESCE(p_assigned_to,'')),200),''),
    first_response_at=CASE WHEN NULLIF(trim(COALESCE(p_reply,'')),'') IS NOT NULL
      THEN COALESCE(first_response_at,now()) ELSE first_response_at END,
    resolved_at=CASE WHEN p_status IN ('resolved','closed') THEN COALESCE(resolved_at,now()) ELSE NULL END,
    updated_at=now() WHERE id=p_ticket;
  IF NULLIF(trim(COALESCE(p_reply,'')),'') IS NOT NULL THEN
    INSERT INTO public.support_ticket_messages(ticket_id,author_type,author_email,body)
    VALUES(p_ticket,'admin',v_actor,left(trim(p_reply),5000));
  END IF;
  IF NULLIF(trim(COALESCE(p_internal_note,'')),'') IS NOT NULL THEN
    INSERT INTO public.support_ticket_messages(ticket_id,author_type,author_email,body)
    VALUES(p_ticket,'internal',v_actor,left(trim(p_internal_note),5000));
  END IF;
  PERFORM public.admin_audit(v_ticket.merchant_id,'admin_support_updated',
    jsonb_build_object('ticket_id',p_ticket,'before',jsonb_build_object('status',v_ticket.status,'priority',v_ticket.priority,'assigned_to',v_ticket.assigned_to),
      'after',jsonb_build_object('status',p_status,'priority',p_priority,'assigned_to',left(COALESCE(p_assigned_to,''),200)),
      'reply_added',NULLIF(trim(COALESCE(p_reply,'')),'') IS NOT NULL,
      'internal_note_added',NULLIF(trim(COALESCE(p_internal_note,'')),'') IS NOT NULL));
  RETURN jsonb_build_object('ok',true);
END $$;

CREATE OR REPLACE FUNCTION public.get_support_ticket_messages(p_ticket uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$ DECLARE v_merchant uuid; BEGIN
  SELECT merchant_id INTO v_merchant FROM public.support_tickets WHERE id=p_ticket;
  IF v_merchant IS NULL THEN RETURN '[]'::jsonb; END IF;
  IF public.admin_role() IS NULL AND public.merchant_role(v_merchant) IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;
  RETURN COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'author_type',author_type,
    'body',body,'created_at',created_at) ORDER BY created_at)
    FROM public.support_ticket_messages
    WHERE ticket_id=p_ticket AND (public.admin_role() IS NOT NULL OR author_type<>'internal')),'[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.admin_merchant_manage(
  p_merchant uuid, p_action text, p_reason text, p_tags text[], p_note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$ DECLARE v_actor text := public.current_user_email(); v_before jsonb; BEGIN
  PERFORM public.admin_require(ARRAY['owner','ops']);
  IF NOT EXISTS(SELECT 1 FROM public.merchants WHERE id=p_merchant) THEN RAISE EXCEPTION 'merchant not found'; END IF;
  INSERT INTO public.merchant_admin_profiles(merchant_id) VALUES(p_merchant) ON CONFLICT DO NOTHING;
  SELECT to_jsonb(p) INTO v_before FROM public.merchant_admin_profiles p WHERE merchant_id=p_merchant;
  IF p_action='suspend' THEN
    IF length(trim(COALESCE(p_reason,'')))<3 THEN RAISE EXCEPTION 'suspend reason required'; END IF;
    UPDATE public.merchant_admin_profiles SET status='suspended',suspended_reason=left(trim(p_reason),500),
      suspended_at=now(),suspended_by=v_actor,updated_at=now() WHERE merchant_id=p_merchant;
  ELSIF p_action='reactivate' THEN
    UPDATE public.merchant_admin_profiles SET status='active',suspended_reason=NULL,
      suspended_at=NULL,suspended_by=NULL,updated_at=now() WHERE merchant_id=p_merchant;
  ELSIF p_action='tags' THEN
    IF COALESCE(array_length(p_tags,1),0)>20 OR EXISTS(
      SELECT 1 FROM unnest(COALESCE(p_tags,'{}')) tag WHERE length(trim(tag)) NOT BETWEEN 1 AND 40) THEN
      RAISE EXCEPTION 'invalid tags';
    END IF;
    UPDATE public.merchant_admin_profiles SET tags=COALESCE(p_tags,'{}'),updated_at=now() WHERE merchant_id=p_merchant;
  ELSIF p_action='note' THEN
    IF length(trim(COALESCE(p_note,'')))<1 THEN RAISE EXCEPTION 'note required'; END IF;
    INSERT INTO public.admin_merchant_notes(merchant_id,body,author_email)
    VALUES(p_merchant,left(trim(p_note),2000),v_actor);
  ELSE RAISE EXCEPTION 'invalid merchant action'; END IF;
  PERFORM public.admin_audit(p_merchant,'admin_merchant_'||p_action,
    jsonb_build_object('before',v_before,'reason',left(COALESCE(p_reason,''),500),'tags',p_tags));
  RETURN jsonb_build_object('ok',true);
END $$;

CREATE OR REPLACE FUNCTION public.admin_feature_flag_set(p_key text, p_enabled boolean, p_rollout integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$ DECLARE v_before jsonb; BEGIN
  PERFORM public.admin_require(ARRAY['owner','ops']);
  SELECT to_jsonb(f) INTO v_before FROM public.feature_flags f WHERE key=p_key FOR UPDATE;
  IF v_before IS NULL THEN RAISE EXCEPTION 'flag not found'; END IF;
  UPDATE public.feature_flags SET enabled=p_enabled,
    rollout_percent=LEAST(100,GREATEST(0,COALESCE(p_rollout,0))),
    updated_by=public.current_user_email(),updated_at=now() WHERE key=p_key;
  PERFORM public.admin_audit(NULL,'admin_feature_flag_updated',
    jsonb_build_object('key',p_key,'before',v_before,'after',jsonb_build_object('enabled',p_enabled,'rollout_percent',p_rollout)));
  RETURN jsonb_build_object('ok',true);
END $$;

CREATE OR REPLACE FUNCTION public.admin_plan_update(
  p_plan text, p_price numeric, p_credits integer, p_sms integer,
  p_channels integer, p_active boolean, p_confirm text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$ DECLARE v_before jsonb; BEGIN
  PERFORM public.admin_require(ARRAY['owner']);
  IF p_confirm IS DISTINCT FROM 'UPDATE PLAN' THEN RAISE EXCEPTION 'confirmation required'; END IF;
  IF p_plan NOT IN ('free','growth','business') OR p_price IS NULL OR p_price<0 OR p_price>100000
     OR p_credits IS NULL OR p_credits<0 OR p_credits>1000000 OR p_sms IS NULL OR p_sms<0 OR p_sms>100000
     OR p_channels IS NULL OR p_channels<1 OR p_channels>20 OR p_active IS NULL
     OR (p_plan='free' AND (p_price<>0 OR NOT p_active))
     OR (p_plan<>'free' AND p_active AND p_price<=0) THEN RAISE EXCEPTION 'invalid plan values'; END IF;
  SELECT to_jsonb(p) INTO v_before FROM public.plans p WHERE id=p_plan FOR UPDATE;
  IF v_before IS NULL THEN RAISE EXCEPTION 'plan not found'; END IF;
  UPDATE public.plans SET price_bdt=p_price,credits=p_credits,sms=p_sms,
    max_channels=p_channels,active=p_active WHERE id=p_plan;
  PERFORM public.admin_audit(NULL,'admin_plan_updated',jsonb_build_object('plan_id',p_plan,'before',v_before,
    'after',jsonb_build_object('price_bdt',p_price,'credits',p_credits,'sms',p_sms,'max_channels',p_channels,'active',p_active)));
  RETURN jsonb_build_object('ok',true);
END $$;

CREATE OR REPLACE FUNCTION public.admin_team_manage(p_email text, p_role text, p_active boolean, p_confirm text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$ DECLARE v_email text := lower(trim(COALESCE(p_email,''))); v_before jsonb; v_owners integer; v_user_id uuid; BEGIN
  PERFORM public.admin_require(ARRAY['owner']);
  PERFORM pg_advisory_xact_lock(hashtext('ajax_platform_admins'));
  IF p_confirm IS DISTINCT FROM 'UPDATE ADMIN TEAM' THEN RAISE EXCEPTION 'confirmation required'; END IF;
  IF v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
     OR p_role NOT IN ('owner','ops','support','viewer') THEN RAISE EXCEPTION 'invalid admin'; END IF;
  IF v_email=public.current_user_email() AND (NOT p_active OR p_role<>'owner') THEN
    RAISE EXCEPTION 'cannot demote or deactivate yourself';
  END IF;
  SELECT to_jsonb(a) INTO v_before FROM public.platform_admins a WHERE email=v_email;
  SELECT count(*) INTO v_owners FROM public.platform_admins WHERE role='owner' AND active=true;
  IF v_before IS NOT NULL AND (v_before->>'role')='owner' AND (NOT p_active OR p_role<>'owner') AND v_owners<=1 THEN
    RAISE EXCEPTION 'last owner cannot be removed';
  END IF;
  SELECT id INTO v_user_id FROM auth.users
  WHERE lower(email)=v_email AND email_confirmed_at IS NOT NULL;
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'confirmed auth user required'; END IF;
  INSERT INTO public.platform_admins(email,role,active,created_by,auth_user_id,updated_at)
  VALUES(v_email,p_role,p_active,public.current_user_email(),v_user_id,now())
  ON CONFLICT(email) DO UPDATE SET role=EXCLUDED.role,active=EXCLUDED.active,
    auth_user_id=EXCLUDED.auth_user_id,updated_at=now();
  PERFORM public.admin_audit(NULL,'admin_team_updated',jsonb_build_object('email',v_email,'before',v_before,
    'after',jsonb_build_object('role',p_role,'active',p_active)));
  RETURN jsonb_build_object('ok',true);
END $$;

REVOKE ALL ON FUNCTION public.admin_snapshot(), public.admin_order_decide(uuid,boolean,text,text), public.admin_order_reveal(uuid,text),
  public.admin_support_update(uuid,text,text,text,text,text), public.get_support_ticket_messages(uuid),
  public.admin_merchant_manage(uuid,text,text,text[],text),
  public.admin_feature_flag_set(text,boolean,integer),
  public.admin_plan_update(text,numeric,integer,integer,integer,boolean,text),
  public.admin_team_manage(text,text,boolean,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_snapshot(), public.admin_order_decide(uuid,boolean,text,text), public.admin_order_reveal(uuid,text),
  public.admin_support_update(uuid,text,text,text,text,text), public.get_support_ticket_messages(uuid),
  public.admin_merchant_manage(uuid,text,text,text[],text),
  public.admin_feature_flag_set(text,boolean,integer),
  public.admin_plan_update(text,numeric,integer,integer,integer,boolean,text),
  public.admin_team_manage(text,text,boolean,text) TO authenticated;
