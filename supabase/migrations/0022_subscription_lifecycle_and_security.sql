-- 0022_subscription_lifecycle_and_security.sql
-- Phase 2: natural Free -> paid SaaS lifecycle + security hardening.
-- IMPORTANT: local migration only; not applied live by this work.
-- Deployment order: review duplicate TrxIDs / overlapping bookings first,
-- apply 0021 then 0022, configure env with AJAX_PAYMENTS_ENABLED=false,
-- deploy app + Edge Functions, then rotate/reconnect integrations. This
-- migration also sets app_config.payments_enabled=false; payment submission,
-- plan changes and activation reject until Sheikh separately approves launch.
-- Existing integration keys are revoked because at least one was exposed.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ---------------------------------------------------------------------------
-- Plans: single source of truth. Insert missing rows only; never silently
-- overwrite live commercial values Sheikh may already have configured.
-- Free allowances below preserve existing defaults (500 credits / 10 SMS)
-- and still require Sheikh's business confirmation.
-- ---------------------------------------------------------------------------
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;
INSERT INTO public.plans (id, price_bdt, credits, sms, max_channels, active) VALUES
  ('free', 0, 500, 10, 1, true),
  ('growth', 1990, 7500, 300, 3, true),
  ('business', 4990, 25000, 1000, 5, true)
ON CONFLICT (id) DO NOTHING;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='plans_nonnegative_check') THEN
    ALTER TABLE public.plans ADD CONSTRAINT plans_nonnegative_check
      CHECK (price_bdt >= 0 AND credits >= 0 AND sms >= 0 AND max_channels > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='plans_known_id_check') THEN
    ALTER TABLE public.plans ADD CONSTRAINT plans_known_id_check
      CHECK (id IN ('free','growth','business'));
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Subscription lifecycle columns and constraints
-- ---------------------------------------------------------------------------
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS amount_bdt numeric,
  ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'BDT',
  ADD COLUMN IF NOT EXISTS payment_method text,
  ADD COLUMN IF NOT EXISTS sender_msisdn text,
  ADD COLUMN IF NOT EXISTS submitted_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS verified_by text,
  ADD COLUMN IF NOT EXISTS rejected_at timestamptz,
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS cancel_at_period_end boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS scheduled_plan_id text REFERENCES public.plans(id),
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.subscriptions DROP CONSTRAINT IF EXISTS subscriptions_status_check;
ALTER TABLE public.subscriptions ADD CONSTRAINT subscriptions_status_check
  CHECK (status IN ('pending','active','expired','cancelled','rejected'));
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='subscriptions_amount_check') THEN
    ALTER TABLE public.subscriptions ADD CONSTRAINT subscriptions_amount_check
      CHECK (amount_bdt IS NULL OR amount_bdt > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='subscriptions_currency_check') THEN
    ALTER TABLE public.subscriptions ADD CONSTRAINT subscriptions_currency_check CHECK (currency='BDT');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='subscriptions_payment_method_check') THEN
    ALTER TABLE public.subscriptions ADD CONSTRAINT subscriptions_payment_method_check
      CHECK (payment_method IS NULL OR payment_method IN ('bkash','nagad','bkash_checkout'));
  END IF;
END $$;

UPDATE public.subscriptions
SET trx_id = upper(regexp_replace(trx_id, '[\s-]', '', 'g'))
WHERE trx_id IS NOT NULL;
-- Fails closed if historical duplicate TrxIDs exist; resolve them manually.
CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_trx_id_unique
  ON public.subscriptions (trx_id) WHERE trx_id IS NOT NULL AND trx_id <> '';
CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_one_pending_per_merchant
  ON public.subscriptions (merchant_id) WHERE status='pending';
CREATE INDEX IF NOT EXISTS subscriptions_merchant_status_expiry_idx
  ON public.subscriptions (merchant_id, status, expires_at DESC);
CREATE INDEX IF NOT EXISTS subscriptions_pending_submitted_idx
  ON public.subscriptions (submitted_at) WHERE status='pending';

ALTER TABLE public.merchants
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS credit_refilled_at timestamptz;

-- ---------------------------------------------------------------------------
-- Platform admin + app config (deny direct access)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_config (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- Live projects created before this migration may already have app_config
-- with a text value and no updated_at column. Reconcile that shape without
-- losing existing settings such as admin_email.
ALTER TABLE public.app_config
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'app_config'
      AND column_name = 'value'
      AND data_type = 'text'
  ) THEN
    ALTER TABLE public.app_config
      ALTER COLUMN value DROP DEFAULT,
      ALTER COLUMN value TYPE jsonb USING to_jsonb(value),
      ALTER COLUMN value SET DEFAULT '{}'::jsonb,
      ALTER COLUMN value SET NOT NULL;
  END IF;
END
$$;
ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS app_config_no_direct_access ON public.app_config;
CREATE POLICY app_config_no_direct_access ON public.app_config FOR ALL USING (false) WITH CHECK (false);
REVOKE ALL ON public.app_config FROM anon, authenticated;
-- Payment kill switch defaults OFF for this deployment. Enabling payments later
-- requires BOTH this DB value and AJAX_PAYMENTS_ENABLED=true in app/Edge env.
INSERT INTO public.app_config (key, value, updated_at)
VALUES ('payments_enabled', 'false'::jsonb, now())
ON CONFLICT (key) DO UPDATE SET value='false'::jsonb, updated_at=now();

CREATE OR REPLACE FUNCTION public.payments_enabled()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$ SELECT COALESCE((SELECT value='true'::jsonb FROM public.app_config WHERE key='payments_enabled'), false) $$;
REVOKE ALL ON FUNCTION public.payments_enabled() FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.platform_admins (
  email text PRIMARY KEY CHECK (email = lower(email)),
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS platform_admins_no_direct_access ON public.platform_admins;
CREATE POLICY platform_admins_no_direct_access ON public.platform_admins FOR ALL USING (false) WITH CHECK (false);
REVOKE ALL ON public.platform_admins FROM anon, authenticated;
-- Preserve the existing live admin_email setting, if present, in the new
-- platform_admins table. Self-approval is still blocked by the admin RPCs.
INSERT INTO public.platform_admins (email, created_by)
SELECT lower(value #>> '{}'), 'migration_0022_app_config'
FROM public.app_config
WHERE key = 'admin_email'
  AND value #>> '{}' ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
ON CONFLICT (email) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Credit ledger, payment intents, secrets, WhatsApp mapping
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.credit_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  subscription_id uuid REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  delta integer NOT NULL,
  balance_after integer NOT NULL CHECK (balance_after >= 0),
  reason text NOT NULL,
  actor text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subscription_id, reason)
);
CREATE INDEX IF NOT EXISTS credit_ledger_merchant_created_idx
  ON public.credit_ledger (merchant_id, created_at DESC);
ALTER TABLE public.credit_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.credit_ledger FROM anon, authenticated;
GRANT SELECT ON public.credit_ledger TO authenticated;

CREATE TABLE IF NOT EXISTS public.payment_intents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  subscription_id uuid REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  plan_id text NOT NULL REFERENCES public.plans(id),
  amount_bdt numeric NOT NULL CHECK (amount_bdt > 0),
  currency text NOT NULL DEFAULT 'BDT' CHECK (currency='BDT'),
  provider text NOT NULL DEFAULT 'bkash' CHECK (provider='bkash'),
  merchant_invoice_number text NOT NULL UNIQUE,
  provider_payment_id text UNIQUE,
  provider_trx_id text UNIQUE,
  payer_reference text,
  status text NOT NULL DEFAULT 'created'
    CHECK (status IN ('created','provider_created','completed','failed','expired')),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 minutes'),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payment_intents_merchant_created_idx
  ON public.payment_intents (merchant_id, created_at DESC);
ALTER TABLE public.payment_intents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS payment_intents_no_direct_access ON public.payment_intents;
CREATE POLICY payment_intents_no_direct_access ON public.payment_intents FOR ALL USING (false) WITH CHECK (false);
REVOKE ALL ON public.payment_intents FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.merchant_secrets (
  merchant_id uuid PRIMARY KEY REFERENCES public.merchants(id) ON DELETE CASCADE,
  integration_key_hash text UNIQUE,
  integration_key_prefix text,
  integration_key_rotated_at timestamptz,
  gemini_api_key_encrypted text,
  openrouter_api_key_encrypted text,
  google_calendar_id text NOT NULL DEFAULT 'primary',
  google_access_token_encrypted text,
  google_refresh_token_encrypted text,
  google_sync_enabled boolean NOT NULL DEFAULT false,
  google_updated_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.merchant_secrets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS merchant_secrets_no_direct_access ON public.merchant_secrets;
CREATE POLICY merchant_secrets_no_direct_access ON public.merchant_secrets FOR ALL USING (false) WITH CHECK (false);
REVOKE ALL ON public.merchant_secrets FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.merchant_whatsapp_connections (
  phone_number_id text PRIMARY KEY,
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.merchant_whatsapp_connections ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS whatsapp_connections_no_direct_access ON public.merchant_whatsapp_connections;
CREATE POLICY whatsapp_connections_no_direct_access ON public.merchant_whatsapp_connections FOR ALL USING (false) WITH CHECK (false);
REVOKE ALL ON public.merchant_whatsapp_connections FROM anon, authenticated;

-- Move legacy AI/Google secrets out of merchant-readable tables. Values are
-- legacy plaintext until owner re-saves through the encrypted app flow;
-- Google legacy values are never returned to the public booking page.
INSERT INTO public.merchant_secrets (
  merchant_id, gemini_api_key_encrypted, openrouter_api_key_encrypted,
  google_calendar_id, google_access_token_encrypted,
  google_refresh_token_encrypted, google_sync_enabled, google_updated_at
)
SELECT m.id, m.gemini_api_key, m.openrouter_api_key,
       COALESCE(g.calendar_id,'primary'), g.access_token, g.refresh_token,
       COALESCE(g.sync_enabled,false), g.updated_at
FROM public.merchants m
LEFT JOIN public.google_calendar_connections g ON g.merchant_id=m.id
ON CONFLICT (merchant_id) DO UPDATE SET
  gemini_api_key_encrypted=COALESCE(public.merchant_secrets.gemini_api_key_encrypted, EXCLUDED.gemini_api_key_encrypted),
  openrouter_api_key_encrypted=COALESCE(public.merchant_secrets.openrouter_api_key_encrypted, EXCLUDED.openrouter_api_key_encrypted),
  google_calendar_id=EXCLUDED.google_calendar_id,
  google_access_token_encrypted=COALESCE(public.merchant_secrets.google_access_token_encrypted, EXCLUDED.google_access_token_encrypted),
  google_refresh_token_encrypted=COALESCE(public.merchant_secrets.google_refresh_token_encrypted, EXCLUDED.google_refresh_token_encrypted),
  google_sync_enabled=EXCLUDED.google_sync_enabled,
  google_updated_at=EXCLUDED.google_updated_at,
  updated_at=now();

UPDATE public.merchants
SET gemini_api_key=NULL, openrouter_api_key=NULL,
    integration_key=encode(gen_random_bytes(32),'hex')
WHERE gemini_api_key IS NOT NULL OR openrouter_api_key IS NOT NULL OR integration_key IS NOT NULL;
DELETE FROM public.google_calendar_connections;
DROP POLICY IF EXISTS gcal_owner ON public.google_calendar_connections;
CREATE POLICY gcal_no_direct_access ON public.google_calendar_connections FOR ALL USING (false) WITH CHECK (false);
REVOKE ALL ON public.google_calendar_connections FROM anon, authenticated;

-- ---------------------------------------------------------------------------
-- Identity / role helpers. SECURITY DEFINER avoids RLS recursion; every
-- function pins search_path and checks the JWT identity itself.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_email()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$ SELECT lower(NULLIF(auth.jwt() ->> 'email','')) $$;

CREATE OR REPLACE FUNCTION public.is_owner(p_merchant uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.merchants
    WHERE id=p_merchant AND lower(owner_email)=public.current_user_email()
  )
$$;

CREATE OR REPLACE FUNCTION public.merchant_role(p_merchant_id uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_email text := public.current_user_email(); v_role text;
BEGIN
  IF v_email IS NULL THEN RETURN NULL; END IF;
  IF EXISTS (SELECT 1 FROM public.merchants WHERE id=p_merchant_id AND lower(owner_email)=v_email) THEN
    RETURN 'owner';
  END IF;
  SELECT CASE WHEN role IN ('manager','receptionist','accountant') THEN role ELSE 'receptionist' END
    INTO v_role
  FROM public.staff_members
  WHERE merchant_id=p_merchant_id AND lower(email)=v_email AND active=true
  ORDER BY created_at LIMIT 1;
  RETURN v_role;
END $$;

CREATE OR REPLACE FUNCTION public.has_merchant_access(p_merchant_id uuid, p_roles text[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$ SELECT public.merchant_role(p_merchant_id) = ANY(p_roles) $$;

CREATE OR REPLACE FUNCTION public.admin_is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
  SELECT public.current_user_email() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.platform_admins WHERE email=public.current_user_email()
  )
$$;
REVOKE ALL ON FUNCTION public.current_user_email(), public.is_owner(uuid),
  public.merchant_role(uuid), public.has_merchant_access(uuid,text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_email(), public.is_owner(uuid),
  public.merchant_role(uuid), public.has_merchant_access(uuid,text[]) TO authenticated;
REVOKE ALL ON FUNCTION public.admin_is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_is_admin() TO authenticated;

-- Protect sensitive merchant columns from every direct authenticated update.
CREATE OR REPLACE FUNCTION public.protect_merchant_sensitive_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
BEGIN
  IF COALESCE(auth.role(),' ')='service_role'
     OR current_user IN ('postgres','supabase_admin')
     OR COALESCE(current_setting('ajax.internal', true),'')='1' THEN
    RETURN NEW;
  END IF;
  IF NEW.owner_email IS DISTINCT FROM OLD.owner_email
     OR NEW.slug IS DISTINCT FROM OLD.slug
     OR NEW.credit_balance IS DISTINCT FROM OLD.credit_balance
     OR NEW.monthly_credit_cap IS DISTINCT FROM OLD.monthly_credit_cap
     OR NEW.credit_refilled_at IS DISTINCT FROM OLD.credit_refilled_at
     OR NEW.integration_key IS DISTINCT FROM OLD.integration_key
     OR NEW.gemini_api_key IS DISTINCT FROM OLD.gemini_api_key
     OR NEW.openrouter_api_key IS DISTINCT FROM OLD.openrouter_api_key THEN
    RAISE EXCEPTION 'protected merchant field';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_protect_merchant_sensitive_fields ON public.merchants;
CREATE TRIGGER trg_protect_merchant_sensitive_fields
  BEFORE UPDATE ON public.merchants FOR EACH ROW
  EXECUTE FUNCTION public.protect_merchant_sensitive_fields();

CREATE OR REPLACE FUNCTION public.create_merchant_secret_row()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
BEGIN
  INSERT INTO public.merchant_secrets (merchant_id) VALUES (NEW.id)
  ON CONFLICT (merchant_id) DO NOTHING;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_create_merchant_secret_row ON public.merchants;
CREATE TRIGGER trg_create_merchant_secret_row
  AFTER INSERT ON public.merchants FOR EACH ROW
  EXECUTE FUNCTION public.create_merchant_secret_row();
REVOKE ALL ON FUNCTION public.protect_merchant_sensitive_fields(), public.create_merchant_secret_row() FROM PUBLIC, anon, authenticated;

-- Merchant column privileges: authenticated users can never select/update
-- legacy secret columns, even for their own row.
REVOKE ALL ON public.merchants FROM anon, authenticated;
GRANT SELECT (id, owner_email, name, slug, locale, advance_percent, cancel_policy,
  slot_minutes, mitra_paused, created_at, credit_balance, monthly_credit_cap,
  ai_provider, ai_model, business_type, metadata)
  ON public.merchants TO authenticated;
GRANT INSERT (owner_email, name, slug, locale, advance_percent, cancel_policy,
  slot_minutes, business_type) ON public.merchants TO authenticated;
GRANT UPDATE (name, locale, advance_percent, cancel_policy, slot_minutes,
  mitra_paused, ai_provider, ai_model, business_type, metadata)
  ON public.merchants TO authenticated;
GRANT DELETE ON public.merchants TO authenticated;
DROP POLICY IF EXISTS merchants_self_select ON public.merchants;
DROP POLICY IF EXISTS merchants_self_insert ON public.merchants;
DROP POLICY IF EXISTS merchants_self_update ON public.merchants;
DROP POLICY IF EXISTS merchants_member_select ON public.merchants;
DROP POLICY IF EXISTS merchants_owner_insert ON public.merchants;
DROP POLICY IF EXISTS merchants_owner_update ON public.merchants;
DROP POLICY IF EXISTS merchants_owner_delete ON public.merchants;
CREATE POLICY merchants_member_select ON public.merchants FOR SELECT TO authenticated
  USING (public.merchant_role(id) IS NOT NULL);
CREATE POLICY merchants_owner_insert ON public.merchants FOR INSERT TO authenticated
  WITH CHECK (lower(owner_email)=public.current_user_email());
CREATE POLICY merchants_owner_update ON public.merchants FOR UPDATE TO authenticated
  USING (public.is_owner(id)) WITH CHECK (public.is_owner(id));
CREATE POLICY merchants_owner_delete ON public.merchants FOR DELETE TO authenticated
  USING (public.is_owner(id));

-- Staff can read their own membership (required to resolve active store);
-- only owner manages staff, and staff records can never claim owner role.
UPDATE public.staff_members SET role='manager' WHERE role='owner';
ALTER TABLE public.staff_members DROP CONSTRAINT IF EXISTS staff_members_role_check;
ALTER TABLE public.staff_members ADD CONSTRAINT staff_members_role_check
  CHECK (role IN ('manager','receptionist','accountant'));
DROP POLICY IF EXISTS staff_members_owner ON public.staff_members;
DROP POLICY IF EXISTS staff_members_self_or_owner_select ON public.staff_members;
DROP POLICY IF EXISTS staff_members_owner_write ON public.staff_members;
CREATE POLICY staff_members_self_or_owner_select ON public.staff_members FOR SELECT TO authenticated
  USING (lower(email)=public.current_user_email() OR public.is_owner(merchant_id));
CREATE POLICY staff_members_owner_write ON public.staff_members FOR ALL TO authenticated
  USING (public.is_owner(merchant_id)) WITH CHECK (public.is_owner(merchant_id));
REVOKE ALL ON public.staff_members FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_members TO authenticated;

-- Role-scoped operational RLS. This replaces owner-only policies that made
-- staff RBAC unusable while keeping billing/settings/accounting separated.
DO $$
DECLARE
  item record;
  roles text;
BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('services', ARRAY['owner','manager','receptionist']),
    ('booking_hours', ARRAY['owner','manager','receptionist']),
    ('customers', ARRAY['owner','manager','receptionist']),
    ('bookings', ARRAY['owner','manager','receptionist']),
    ('conversations', ARRAY['owner','manager','receptionist']),
    ('messages', ARRAY['owner','manager','receptionist']),
    ('contact_fields', ARRAY['owner','manager','receptionist']),
    ('merchant_enquiry_settings', ARRAY['owner','manager']),
    ('pipeline_deals', ARRAY['owner','manager']),
    ('coupons', ARRAY['owner','manager']),
    ('marketing_campaigns', ARRAY['owner','manager']),
    ('nova_faq', ARRAY['owner','manager']),
    ('ai_decisions', ARRAY['owner','manager']),
    ('mitra_nudges', ARRAY['owner','manager']),
    ('invoices', ARRAY['owner','manager','accountant']),
    ('financial_accounts', ARRAY['owner','accountant']),
    ('ledger_entries', ARRAY['owner','accountant'])
  ) AS t(table_name, allowed_roles)
  LOOP
    IF to_regclass('public.' || item.table_name) IS NULL THEN CONTINUE; END IF;
    roles := quote_literal(item.allowed_roles::text) || '::text[]';
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', item.table_name);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', item.table_name || '_owner', item.table_name);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', item.table_name || '_role_access', item.table_name);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.has_merchant_access(merchant_id,%s)) WITH CHECK (public.has_merchant_access(merchant_id,%s))',
      item.table_name || '_role_access', item.table_name, roles, roles
    );
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', item.table_name);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', item.table_name);
  END LOOP;
END $$;

-- Read-only / restricted tables.
DROP POLICY IF EXISTS enquiry_settings_public_read ON public.merchant_enquiry_settings;
DROP POLICY IF EXISTS enquiry_settings_owner ON public.merchant_enquiry_settings;
DROP POLICY IF EXISTS contact_fields_owner ON public.contact_fields;
DROP POLICY IF EXISTS merchant_addons_public_read ON public.merchant_addons;
DROP POLICY IF EXISTS merchant_addons_owner ON public.merchant_addons;
DROP POLICY IF EXISTS merchant_addons_owner_access ON public.merchant_addons;
CREATE POLICY merchant_addons_owner_access ON public.merchant_addons FOR ALL TO authenticated
  USING (public.is_owner(merchant_id)) WITH CHECK (public.is_owner(merchant_id));
REVOKE ALL ON public.merchant_addons FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.merchant_addons TO authenticated;

DROP POLICY IF EXISTS coupons_public_select ON public.coupons;
DROP POLICY IF EXISTS plans_public_read ON public.plans;
DROP POLICY IF EXISTS plans_active_public_read ON public.plans;
CREATE POLICY plans_active_public_read ON public.plans FOR SELECT TO anon, authenticated USING (active=true);
REVOKE ALL ON public.plans FROM anon, authenticated;
GRANT SELECT ON public.plans TO anon, authenticated;

DROP POLICY IF EXISTS subs_owner_select ON public.subscriptions;
DROP POLICY IF EXISTS subs_owner_insert ON public.subscriptions;
DROP POLICY IF EXISTS subscriptions_billing_select ON public.subscriptions;
CREATE POLICY subscriptions_billing_select ON public.subscriptions FOR SELECT TO authenticated
  USING (public.has_merchant_access(merchant_id, ARRAY['owner','accountant']));
REVOKE ALL ON public.subscriptions FROM anon, authenticated;
GRANT SELECT ON public.subscriptions TO authenticated;

DROP POLICY IF EXISTS credit_ledger_billing_select ON public.credit_ledger;
CREATE POLICY credit_ledger_billing_select ON public.credit_ledger FOR SELECT TO authenticated
  USING (public.has_merchant_access(merchant_id, ARRAY['owner','accountant','manager']));

DROP POLICY IF EXISTS mitra_usage_owner ON public.mitra_usage;
DROP POLICY IF EXISTS mitra_usage_select ON public.mitra_usage;
CREATE POLICY mitra_usage_select ON public.mitra_usage FOR SELECT TO authenticated
  USING (public.has_merchant_access(merchant_id, ARRAY['owner','manager','accountant']));
REVOKE ALL ON public.mitra_usage FROM anon, authenticated;
GRANT SELECT ON public.mitra_usage TO authenticated;

DROP POLICY IF EXISTS receipts_owner ON public.ai_receipts;
DROP POLICY IF EXISTS ai_receipts_select ON public.ai_receipts;
CREATE POLICY ai_receipts_select ON public.ai_receipts FOR SELECT TO authenticated
  USING (public.has_merchant_access(merchant_id, ARRAY['owner','manager','accountant']));
REVOKE ALL ON public.ai_receipts FROM anon, authenticated;
GRANT SELECT ON public.ai_receipts TO authenticated;

DROP POLICY IF EXISTS audit_owner ON public.audit_log;
DROP POLICY IF EXISTS audit_log_owner_select ON public.audit_log;
CREATE POLICY audit_log_owner_select ON public.audit_log FOR SELECT TO authenticated
  USING (merchant_id IS NOT NULL AND public.is_owner(merchant_id));
REVOKE ALL ON public.audit_log FROM anon, authenticated;
GRANT SELECT ON public.audit_log TO authenticated;

DROP POLICY IF EXISTS sms_owner ON public.sms_queue;
DROP POLICY IF EXISTS sms_queue_role_access ON public.sms_queue;
CREATE POLICY sms_queue_role_access ON public.sms_queue FOR ALL TO authenticated
  USING (public.has_merchant_access(merchant_id, ARRAY['owner','manager','receptionist']))
  WITH CHECK (public.has_merchant_access(merchant_id, ARRAY['owner','manager','receptionist']));
REVOKE ALL ON public.sms_queue FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sms_queue TO authenticated;

-- ---------------------------------------------------------------------------
-- Canonical entitlement + subscription lifecycle RPCs
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.plan_rank(p_plan_id text)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path='public','pg_temp'
AS $$ SELECT CASE p_plan_id WHEN 'free' THEN 0 WHEN 'growth' THEN 1 WHEN 'business' THEN 2 ELSE -1 END $$;
REVOKE ALL ON FUNCTION public.plan_rank(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.plan_rank(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_merchant_entitlement(p_merchant_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_sub public.subscriptions%ROWTYPE; v_plan public.plans%ROWTYPE;
BEGIN
  IF COALESCE(auth.role(),' ') <> 'service_role'
     AND public.merchant_role(p_merchant_id) IS NULL
     AND NOT public.admin_is_admin() THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;
  SELECT * INTO v_sub FROM public.subscriptions
  WHERE merchant_id=p_merchant_id AND status='active' AND verified=true
    AND plan_id IN ('growth','business') AND expires_at > now()
  ORDER BY public.plan_rank(plan_id) DESC, expires_at DESC LIMIT 1;
  IF v_sub.id IS NULL THEN
    SELECT * INTO v_plan FROM public.plans WHERE id='free';
    RETURN jsonb_build_object(
      'plan_id','free','is_paid',false,'price_bdt',COALESCE(v_plan.price_bdt,0),
      'credits',COALESCE(v_plan.credits,0),'sms',COALESCE(v_plan.sms,0),
      'max_channels',COALESCE(v_plan.max_channels,1),'subscription_id',NULL,
      'started_at',NULL,'expires_at',NULL,'period_start',date_trunc('month',now()),
      'cancel_at_period_end',false,'scheduled_plan_id',NULL
    );
  END IF;
  SELECT * INTO v_plan FROM public.plans WHERE id=v_sub.plan_id;
  RETURN jsonb_build_object(
    'plan_id',v_sub.plan_id,'is_paid',true,'price_bdt',COALESCE(v_plan.price_bdt,0),
    'credits',COALESCE(v_plan.credits,0),'sms',COALESCE(v_plan.sms,0),
    'max_channels',COALESCE(v_plan.max_channels,1),'subscription_id',v_sub.id,
    'started_at',v_sub.started_at,'expires_at',v_sub.expires_at,
    'period_start',LEAST(v_sub.started_at, now()),
    'cancel_at_period_end',v_sub.cancel_at_period_end,
    'scheduled_plan_id',v_sub.scheduled_plan_id
  );
END $$;
REVOKE ALL ON FUNCTION public.get_merchant_entitlement(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_merchant_entitlement(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.submit_subscription_payment(
  p_merchant_id uuid, p_plan_id text, p_trx_id text,
  p_payment_method text, p_sender_msisdn text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE
  v_plan public.plans%ROWTYPE; v_current jsonb; v_current_plan text;
  v_trx text := upper(regexp_replace(COALESCE(p_trx_id,''), '[\s-]', '', 'g'));
  v_sender text := regexp_replace(COALESCE(p_sender_msisdn,''), '[\s-]', '', 'g');
  v_id uuid;
BEGIN
  IF NOT public.payments_enabled() THEN RAISE EXCEPTION 'payments disabled'; END IF;
  IF NOT public.is_owner(p_merchant_id) THEN RAISE EXCEPTION 'owner only'; END IF;
  IF p_plan_id NOT IN ('growth','business') THEN RAISE EXCEPTION 'invalid plan'; END IF;
  IF p_payment_method NOT IN ('bkash','nagad') THEN RAISE EXCEPTION 'invalid payment method'; END IF;
  IF v_trx !~ '^[A-Z0-9]{6,32}$' THEN RAISE EXCEPTION 'invalid trx id'; END IF;
  IF v_sender <> '' AND v_sender !~ '^01[3-9][0-9]{8}$' THEN RAISE EXCEPTION 'invalid sender'; END IF;
  SELECT * INTO v_plan FROM public.plans WHERE id=p_plan_id AND active=true;
  IF v_plan.id IS NULL OR v_plan.price_bdt <= 0 THEN RAISE EXCEPTION 'plan unavailable'; END IF;
  v_current := public.get_merchant_entitlement(p_merchant_id);
  v_current_plan := v_current ->> 'plan_id';
  IF public.plan_rank(p_plan_id) < public.plan_rank(v_current_plan) THEN
    RAISE EXCEPTION 'downgrade does not require payment now';
  END IF;
  IF EXISTS (SELECT 1 FROM public.subscriptions WHERE merchant_id=p_merchant_id AND status='pending') THEN
    RAISE EXCEPTION 'pending payment exists';
  END IF;
  INSERT INTO public.subscriptions (
    merchant_id, plan_id, status, started_at, expires_at, trx_id, verified,
    amount_bdt, currency, payment_method, sender_msisdn, submitted_at
  ) VALUES (
    p_merchant_id, p_plan_id, 'pending', now(), now() + interval '30 days', v_trx, false,
    v_plan.price_bdt, 'BDT', p_payment_method, NULLIF(v_sender,''), now()
  ) RETURNING id INTO v_id;
  INSERT INTO public.audit_log (merchant_id, actor, action, meta)
  VALUES (p_merchant_id, public.current_user_email(), 'subscription_payment_submitted',
    jsonb_build_object('subscription_id',v_id,'plan_id',p_plan_id,'amount_bdt',v_plan.price_bdt,'method',p_payment_method));
  RETURN jsonb_build_object('ok',true,'subscription_id',v_id,'amount_bdt',v_plan.price_bdt);
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'duplicate trx id or pending payment exists';
END $$;

CREATE OR REPLACE FUNCTION public.cancel_pending_subscription(p_merchant_id uuid, p_sub uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_count integer;
BEGIN
  IF NOT public.is_owner(p_merchant_id) THEN RAISE EXCEPTION 'owner only'; END IF;
  UPDATE public.subscriptions
  SET status='cancelled', updated_at=now()
  WHERE id=p_sub AND merchant_id=p_merchant_id AND status='pending';
  GET DIAGNOSTICS v_count=ROW_COUNT;
  IF v_count=0 THEN RAISE EXCEPTION 'pending subscription not found'; END IF;
  INSERT INTO public.audit_log (merchant_id, actor, action, meta)
  VALUES (p_merchant_id, public.current_user_email(), 'subscription_payment_cancelled',
    jsonb_build_object('subscription_id',p_sub));
  RETURN jsonb_build_object('ok',true);
END $$;

CREATE OR REPLACE FUNCTION public.schedule_subscription_plan_change(
  p_merchant_id uuid, p_target_plan_id text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_current jsonb; v_current_plan text; v_sub_id uuid;
BEGIN
  IF NOT public.payments_enabled() THEN RAISE EXCEPTION 'payments disabled'; END IF;
  IF NOT public.is_owner(p_merchant_id) THEN RAISE EXCEPTION 'owner only'; END IF;
  IF p_target_plan_id NOT IN ('free','growth','business') THEN RAISE EXCEPTION 'invalid plan'; END IF;
  v_current := public.get_merchant_entitlement(p_merchant_id);
  v_current_plan := v_current ->> 'plan_id';
  v_sub_id := NULLIF(v_current ->> 'subscription_id','')::uuid;
  IF v_sub_id IS NULL THEN RAISE EXCEPTION 'no active paid plan'; END IF;
  IF public.plan_rank(p_target_plan_id) > public.plan_rank(v_current_plan) THEN
    RAISE EXCEPTION 'upgrade requires payment';
  END IF;
  UPDATE public.subscriptions
  SET scheduled_plan_id=CASE WHEN p_target_plan_id=v_current_plan THEN NULL ELSE p_target_plan_id END,
      cancel_at_period_end=(p_target_plan_id='free'), updated_at=now()
  WHERE id=v_sub_id AND merchant_id=p_merchant_id AND status='active' AND verified=true;
  INSERT INTO public.audit_log (merchant_id, actor, action, meta)
  VALUES (p_merchant_id, public.current_user_email(), 'subscription_plan_change_scheduled',
    jsonb_build_object('subscription_id',v_sub_id,'from_plan',v_current_plan,'to_plan',p_target_plan_id));
  RETURN jsonb_build_object('ok',true,'scheduled_plan_id',p_target_plan_id);
END $$;

-- Internal activation shared by manual admin approval and verified bKash.
-- Not executable by anon/authenticated; period starts at approval, same-plan
-- renewal stacks from current expiry, upgrade supersedes lower active plan.
CREATE OR REPLACE FUNCTION public.activate_subscription_internal(
  p_sub uuid, p_actor text, p_trx_id text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE
  v_sub public.subscriptions%ROWTYPE; v_plan public.plans%ROWTYPE;
  v_current public.subscriptions%ROWTYPE; v_start timestamptz; v_expiry timestamptz;
  v_balance integer; v_cap integer;
BEGIN
  SELECT * INTO v_sub FROM public.subscriptions WHERE id=p_sub FOR UPDATE;
  IF v_sub.id IS NULL THEN RAISE EXCEPTION 'subscription not found'; END IF;
  IF v_sub.status='active' AND v_sub.verified THEN
    RETURN jsonb_build_object('ok',true,'already_active',true,'subscription_id',v_sub.id,
      'started_at',v_sub.started_at,'expires_at',v_sub.expires_at);
  END IF;
  IF v_sub.status <> 'pending' THEN RAISE EXCEPTION 'subscription is not pending'; END IF;
  IF NOT public.payments_enabled() THEN RAISE EXCEPTION 'payments disabled'; END IF;
  SELECT * INTO v_plan FROM public.plans WHERE id=v_sub.plan_id AND active=true;
  IF v_plan.id IS NULL THEN RAISE EXCEPTION 'plan unavailable'; END IF;
  SELECT * INTO v_current FROM public.subscriptions
  WHERE merchant_id=v_sub.merchant_id AND id<>v_sub.id AND status='active' AND verified=true
    AND expires_at > now()
  ORDER BY public.plan_rank(plan_id) DESC, expires_at DESC LIMIT 1 FOR UPDATE;
  IF v_current.id IS NOT NULL AND v_current.plan_id=v_sub.plan_id AND v_current.expires_at > now() THEN
    v_start := v_current.expires_at;
  ELSE
    v_start := now();
    IF v_current.id IS NOT NULL AND public.plan_rank(v_sub.plan_id) > public.plan_rank(v_current.plan_id) THEN
      UPDATE public.subscriptions SET status='expired', expires_at=LEAST(expires_at,now()), updated_at=now()
      WHERE merchant_id=v_sub.merchant_id AND id<>v_sub.id AND status='active' AND verified=true
        AND public.plan_rank(plan_id) < public.plan_rank(v_sub.plan_id);
    END IF;
  END IF;
  v_expiry := v_start + interval '30 days';
  UPDATE public.subscriptions SET
    status='active', verified=true, started_at=v_start, expires_at=v_expiry,
    trx_id=COALESCE(NULLIF(p_trx_id,''), trx_id), verified_at=now(), verified_by=p_actor,
    rejected_at=NULL, rejection_reason=NULL, updated_at=now()
  WHERE id=v_sub.id;

  PERFORM set_config('ajax.internal','1',true);
  UPDATE public.merchants SET
    credit_balance=credit_balance + v_plan.credits,
    monthly_credit_cap=GREATEST(monthly_credit_cap, v_plan.credits)
  WHERE id=v_sub.merchant_id
  RETURNING credit_balance, monthly_credit_cap INTO v_balance, v_cap;
  INSERT INTO public.credit_ledger (merchant_id, subscription_id, delta, balance_after, reason, actor, metadata)
  VALUES (v_sub.merchant_id, v_sub.id, v_plan.credits, v_balance, 'subscription_grant', p_actor,
    jsonb_build_object('plan_id',v_sub.plan_id,'monthly_credit_cap',v_cap))
  ON CONFLICT (subscription_id, reason) DO NOTHING;
  INSERT INTO public.audit_log (merchant_id, actor, action, meta)
  VALUES (v_sub.merchant_id, p_actor, 'subscription_activated',
    jsonb_build_object('subscription_id',v_sub.id,'plan_id',v_sub.plan_id,'started_at',v_start,'expires_at',v_expiry));
  RETURN jsonb_build_object('ok',true,'already_active',false,'subscription_id',v_sub.id,
    'started_at',v_start,'expires_at',v_expiry,'credit_balance',v_balance);
END $$;
REVOKE ALL ON FUNCTION public.activate_subscription_internal(uuid,text,text) FROM PUBLIC, anon, authenticated;

DROP FUNCTION IF EXISTS public.admin_pending_list();
CREATE FUNCTION public.admin_pending_list()
RETURNS TABLE (
  id uuid, merchant_id uuid, merchant_name text, merchant_owner_email text,
  plan_id text, trx_id text, amount_bdt numeric, payment_method text,
  sender_msisdn text, submitted_at timestamptz, started_at timestamptz
) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
BEGIN
  IF NOT public.admin_is_admin() THEN RAISE EXCEPTION 'admin only'; END IF;
  RETURN QUERY
  SELECT s.id, s.merchant_id, m.name, m.owner_email, s.plan_id, s.trx_id,
         s.amount_bdt, s.payment_method, s.sender_msisdn, s.submitted_at, s.started_at
  FROM public.subscriptions s JOIN public.merchants m ON m.id=s.merchant_id
  WHERE s.status='pending' AND lower(m.owner_email) <> public.current_user_email()
  ORDER BY s.submitted_at ASC;
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_verification(
  p_sub uuid, p_approve boolean, p_reason text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_sub public.subscriptions%ROWTYPE; v_owner text; v_actor text := public.current_user_email();
BEGIN
  IF NOT public.admin_is_admin() THEN RAISE EXCEPTION 'admin only'; END IF;
  SELECT s.* INTO v_sub FROM public.subscriptions s WHERE s.id=p_sub FOR UPDATE;
  IF v_sub.id IS NULL THEN RAISE EXCEPTION 'subscription not found'; END IF;
  SELECT lower(owner_email) INTO v_owner FROM public.merchants WHERE id=v_sub.merchant_id;
  IF v_owner=v_actor THEN RAISE EXCEPTION 'self approval is not allowed'; END IF;
  IF v_sub.status='active' AND v_sub.verified AND p_approve THEN
    RETURN jsonb_build_object('ok',true,'already_active',true);
  END IF;
  IF v_sub.status <> 'pending' THEN RAISE EXCEPTION 'subscription is not pending'; END IF;
  IF p_approve THEN
    IF NOT public.payments_enabled() THEN RAISE EXCEPTION 'payments disabled'; END IF;
    RETURN public.activate_subscription_internal(p_sub, v_actor, NULL);
  END IF;
  UPDATE public.subscriptions SET status='rejected', verified=false, rejected_at=now(),
    rejection_reason=NULLIF(left(trim(COALESCE(p_reason,'')),500),''), verified_by=v_actor, updated_at=now()
  WHERE id=p_sub;
  INSERT INTO public.audit_log (merchant_id, actor, action, meta)
  VALUES (v_sub.merchant_id, v_actor, 'subscription_rejected',
    jsonb_build_object('subscription_id',p_sub,'reason',left(COALESCE(p_reason,''),500)));
  RETURN jsonb_build_object('ok',true,'rejected',true);
END $$;
DROP FUNCTION IF EXISTS public.admin_set_verification(uuid,boolean);

REVOKE ALL ON FUNCTION public.submit_subscription_payment(uuid,text,text,text,text),
  public.cancel_pending_subscription(uuid,uuid),
  public.schedule_subscription_plan_change(uuid,text),
  public.admin_pending_list(), public.admin_set_verification(uuid,boolean,text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_subscription_payment(uuid,text,text,text,text),
  public.cancel_pending_subscription(uuid,uuid),
  public.schedule_subscription_plan_change(uuid,text),
  public.admin_pending_list(), public.admin_set_verification(uuid,boolean,text)
  TO authenticated;

-- Expiry + Free monthly refill. Service-role/cron only.
CREATE OR REPLACE FUNCTION public.process_subscription_transitions()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_expired integer; v_refilled integer; v_free public.plans%ROWTYPE;
BEGIN
  IF COALESCE(auth.role(),' ') <> 'service_role' AND current_user NOT IN ('postgres','supabase_admin') THEN
    RAISE EXCEPTION 'service role only';
  END IF;
  UPDATE public.subscriptions SET status='expired', updated_at=now()
  WHERE status='active' AND expires_at <= now();
  GET DIAGNOSTICS v_expired=ROW_COUNT;
  SELECT * INTO v_free FROM public.plans WHERE id='free';
  PERFORM set_config('ajax.internal','1',true);
  WITH due AS (
    SELECT m.id FROM public.merchants m
    WHERE (m.credit_refilled_at IS NULL OR m.credit_refilled_at <= now() - interval '30 days')
      AND NOT EXISTS (
        SELECT 1 FROM public.subscriptions s WHERE s.merchant_id=m.id
          AND s.status='active' AND s.verified=true AND s.expires_at > now()
      )
  ), updated AS (
    UPDATE public.merchants m SET
      credit_balance=GREATEST(m.credit_balance, COALESCE(v_free.credits,0)),
      monthly_credit_cap=COALESCE(v_free.credits,0), credit_refilled_at=now()
    FROM due WHERE m.id=due.id RETURNING m.id, m.credit_balance
  )
  INSERT INTO public.credit_ledger (merchant_id, delta, balance_after, reason, actor)
  SELECT id, 0, credit_balance, 'free_monthly_refill', 'system' FROM updated;
  GET DIAGNOSTICS v_refilled=ROW_COUNT;
  RETURN jsonb_build_object('ok',true,'expired',v_expired,'free_refilled',v_refilled);
END $$;
REVOKE ALL ON FUNCTION public.process_subscription_transitions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_subscription_transitions() TO service_role;

-- Atomic, server-priced credit spend.
CREATE OR REPLACE FUNCTION public.spend_mitra_credits(
  p_merchant_id uuid, p_feature text, p_credits integer,
  p_model text DEFAULT 'unknown', p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_cost integer; v_balance integer;
BEGIN
  IF COALESCE(auth.role(),' ') <> 'service_role'
     AND NOT public.has_merchant_access(p_merchant_id, ARRAY['owner','manager']) THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;
  v_cost := CASE p_feature WHEN 'mitra_chat' THEN 1 WHEN 'promo_writer' THEN 1 WHEN 'chatbot_reply' THEN 1 ELSE NULL END;
  IF v_cost IS NULL OR p_credits <> v_cost THEN RAISE EXCEPTION 'invalid feature cost'; END IF;
  PERFORM set_config('ajax.internal','1',true);
  UPDATE public.merchants SET credit_balance=credit_balance-v_cost
  WHERE id=p_merchant_id AND credit_balance >= v_cost
  RETURNING credit_balance INTO v_balance;
  IF v_balance IS NULL THEN
    SELECT credit_balance INTO v_balance FROM public.merchants WHERE id=p_merchant_id;
    RETURN jsonb_build_object('ok',false,'balance',COALESCE(v_balance,0),'error','insufficient_credits');
  END IF;
  INSERT INTO public.mitra_usage (merchant_id, feature, credits, model, metadata)
  VALUES (p_merchant_id, p_feature, v_cost, left(COALESCE(p_model,'unknown'),120),
          COALESCE(p_metadata,'{}'::jsonb));
  INSERT INTO public.credit_ledger (merchant_id, delta, balance_after, reason, actor, metadata)
  VALUES (p_merchant_id, -v_cost, v_balance, 'mitra_spend:' || p_feature,
          COALESCE(public.current_user_email(),'system'), jsonb_build_object('model',left(COALESCE(p_model,'unknown'),120)));
  RETURN jsonb_build_object('ok',true,'balance',v_balance);
END $$;
REVOKE ALL ON FUNCTION public.spend_mitra_credits(uuid,text,integer,text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.spend_mitra_credits(uuid,text,integer,text,jsonb) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- bKash payment intents: service-role Edge Functions only. Amount, merchant,
-- plan and invoice are derived/stored server-side before provider checkout.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_bkash_payment_intent(
  p_owner_email text, p_merchant_id uuid, p_plan_id text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_merchant public.merchants%ROWTYPE; v_plan public.plans%ROWTYPE;
  v_sub_id uuid; v_intent_id uuid; v_invoice text; v_current jsonb;
BEGIN
  IF NOT public.payments_enabled() THEN RAISE EXCEPTION 'payments disabled'; END IF;
  IF COALESCE(auth.role(),' ') <> 'service_role' THEN RAISE EXCEPTION 'service role only'; END IF;
  IF p_plan_id NOT IN ('growth','business') THEN RAISE EXCEPTION 'invalid plan'; END IF;
  SELECT * INTO v_merchant FROM public.merchants
  WHERE lower(owner_email)=lower(p_owner_email)
    AND (p_merchant_id IS NULL OR id=p_merchant_id)
  ORDER BY created_at LIMIT 1;
  IF v_merchant.id IS NULL THEN RAISE EXCEPTION 'merchant not found for owner'; END IF;
  SELECT * INTO v_plan FROM public.plans WHERE id=p_plan_id AND active=true;
  IF v_plan.id IS NULL OR v_plan.price_bdt <= 0 THEN RAISE EXCEPTION 'plan unavailable'; END IF;
  v_current := public.get_merchant_entitlement(v_merchant.id);
  IF public.plan_rank(p_plan_id) < public.plan_rank(v_current ->> 'plan_id') THEN
    RAISE EXCEPTION 'downgrade does not require payment now';
  END IF;
  IF EXISTS (SELECT 1 FROM public.subscriptions WHERE merchant_id=v_merchant.id AND status='pending') THEN
    RAISE EXCEPTION 'pending payment exists';
  END IF;
  INSERT INTO public.subscriptions (
    merchant_id, plan_id, status, started_at, expires_at, verified, amount_bdt,
    currency, payment_method, submitted_at
  ) VALUES (
    v_merchant.id, p_plan_id, 'pending', now(), now()+interval '30 days', false,
    v_plan.price_bdt, 'BDT', 'bkash_checkout', now()
  ) RETURNING id INTO v_sub_id;
  v_invoice := 'AJX-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,20));
  INSERT INTO public.payment_intents (
    merchant_id, subscription_id, plan_id, amount_bdt, currency, merchant_invoice_number
  ) VALUES (v_merchant.id, v_sub_id, p_plan_id, v_plan.price_bdt, 'BDT', v_invoice)
  RETURNING id INTO v_intent_id;
  INSERT INTO public.audit_log (merchant_id, actor, action, meta)
  VALUES (v_merchant.id, lower(p_owner_email), 'bkash_payment_intent_created',
    jsonb_build_object('intent_id',v_intent_id,'subscription_id',v_sub_id,'plan_id',p_plan_id,'amount_bdt',v_plan.price_bdt));
  RETURN jsonb_build_object('intent_id',v_intent_id,'subscription_id',v_sub_id,
    'merchant_id',v_merchant.id,'plan_id',p_plan_id,'amount_bdt',v_plan.price_bdt,
    'currency','BDT','merchant_invoice_number',v_invoice);
END $$;

CREATE OR REPLACE FUNCTION public.attach_bkash_provider_payment(
  p_intent_id uuid, p_provider_payment_id text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_count integer;
BEGIN
  IF COALESCE(auth.role(),' ') <> 'service_role' THEN RAISE EXCEPTION 'service role only'; END IF;
  IF length(trim(COALESCE(p_provider_payment_id,''))) NOT BETWEEN 6 AND 128 THEN
    RAISE EXCEPTION 'invalid provider payment id';
  END IF;
  UPDATE public.payment_intents SET provider_payment_id=trim(p_provider_payment_id),
    status='provider_created', updated_at=now()
  WHERE id=p_intent_id AND status='created' AND expires_at > now();
  GET DIAGNOSTICS v_count=ROW_COUNT;
  IF v_count=0 THEN RAISE EXCEPTION 'payment intent not attachable'; END IF;
  RETURN jsonb_build_object('ok',true);
END $$;

CREATE OR REPLACE FUNCTION public.complete_bkash_payment(
  p_provider_payment_id text, p_provider_trx_id text, p_amount numeric,
  p_currency text, p_merchant_invoice_number text, p_payer_reference text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_intent public.payment_intents%ROWTYPE; v_result jsonb;
BEGIN
  IF NOT public.payments_enabled() THEN RAISE EXCEPTION 'payments disabled'; END IF;
  IF COALESCE(auth.role(),' ') <> 'service_role' THEN RAISE EXCEPTION 'service role only'; END IF;
  SELECT * INTO v_intent FROM public.payment_intents
  WHERE provider_payment_id=p_provider_payment_id FOR UPDATE;
  IF v_intent.id IS NULL THEN RAISE EXCEPTION 'payment intent not found'; END IF;
  IF v_intent.status='completed' THEN
    IF v_intent.provider_trx_id=p_provider_trx_id
       AND v_intent.amount_bdt=p_amount AND v_intent.currency=p_currency
       AND v_intent.merchant_invoice_number=p_merchant_invoice_number THEN
      RETURN jsonb_build_object('ok',true,'already_completed',true,'subscription_id',v_intent.subscription_id);
    END IF;
    RAISE EXCEPTION 'completed payment binding mismatch';
  END IF;
  IF v_intent.status <> 'provider_created' OR v_intent.expires_at <= now() THEN
    RAISE EXCEPTION 'payment intent expired or not payable';
  END IF;
  IF v_intent.amount_bdt <> p_amount OR v_intent.currency <> p_currency
     OR v_intent.merchant_invoice_number <> p_merchant_invoice_number THEN
    RAISE EXCEPTION 'payment binding mismatch';
  END IF;
  IF length(trim(COALESCE(p_provider_trx_id,''))) NOT BETWEEN 6 AND 64 THEN
    RAISE EXCEPTION 'invalid provider trx id';
  END IF;
  UPDATE public.payment_intents SET status='completed', provider_trx_id=trim(p_provider_trx_id),
    payer_reference=NULLIF(left(COALESCE(p_payer_reference,''),128),''), completed_at=now(), updated_at=now()
  WHERE id=v_intent.id;
  v_result := public.activate_subscription_internal(v_intent.subscription_id, 'bkash_checkout', trim(p_provider_trx_id));
  INSERT INTO public.audit_log (merchant_id, actor, action, meta)
  VALUES (v_intent.merchant_id, 'bkash_checkout', 'bkash_payment_completed',
    jsonb_build_object('intent_id',v_intent.id,'subscription_id',v_intent.subscription_id,
      'plan_id',v_intent.plan_id,'amount_bdt',v_intent.amount_bdt));
  RETURN v_result || jsonb_build_object('intent_id',v_intent.id);
END $$;
REVOKE ALL ON FUNCTION public.create_bkash_payment_intent(text,uuid,text),
  public.attach_bkash_provider_payment(uuid,text),
  public.complete_bkash_payment(text,text,numeric,text,text,text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_bkash_payment_intent(text,uuid,text),
  public.attach_bkash_provider_payment(uuid,text),
  public.complete_bkash_payment(text,text,numeric,text,text,text) TO service_role;

-- ---------------------------------------------------------------------------
-- Secret RPCs. Integration plaintext is returned once on rotation; only its
-- SHA-256 hash is stored. AI/Google values are app-encrypted before storage.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rotate_integration_key(p_merchant_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_key text := 'ajax_' || encode(gen_random_bytes(32),'hex');
BEGIN
  IF NOT public.is_owner(p_merchant_id) THEN RAISE EXCEPTION 'owner only'; END IF;
  INSERT INTO public.merchant_secrets (
    merchant_id, integration_key_hash, integration_key_prefix, integration_key_rotated_at, updated_at
  ) VALUES (
    p_merchant_id, encode(extensions.digest(v_key,'sha256'),'hex'), left(v_key,12), now(), now()
  ) ON CONFLICT (merchant_id) DO UPDATE SET
    integration_key_hash=EXCLUDED.integration_key_hash,
    integration_key_prefix=EXCLUDED.integration_key_prefix,
    integration_key_rotated_at=now(), updated_at=now();
  INSERT INTO public.audit_log (merchant_id, actor, action, meta)
  VALUES (p_merchant_id, public.current_user_email(), 'integration_key_rotated', '{}'::jsonb);
  RETURN jsonb_build_object('integration_key',v_key,'prefix',left(v_key,12));
END $$;

CREATE OR REPLACE FUNCTION public.get_merchant_secret_status(p_merchant_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_row public.merchant_secrets%ROWTYPE;
BEGIN
  IF NOT public.is_owner(p_merchant_id) THEN RAISE EXCEPTION 'owner only'; END IF;
  SELECT * INTO v_row FROM public.merchant_secrets WHERE merchant_id=p_merchant_id;
  RETURN jsonb_build_object(
    'has_gemini_key', v_row.gemini_api_key_encrypted IS NOT NULL,
    'has_openrouter_key', v_row.openrouter_api_key_encrypted IS NOT NULL,
    'gemini_preview', CASE WHEN v_row.gemini_api_key_encrypted IS NULL THEN NULL ELSE 'Configured' END,
    'openrouter_preview', CASE WHEN v_row.openrouter_api_key_encrypted IS NULL THEN NULL ELSE 'Configured' END,
    'integration_key_prefix', v_row.integration_key_prefix,
    'integration_key_rotated_at', v_row.integration_key_rotated_at
  );
END $$;

CREATE OR REPLACE FUNCTION public.set_merchant_ai_secrets(
  p_merchant_id uuid, p_gemini_api_key text DEFAULT NULL,
  p_openrouter_api_key text DEFAULT NULL, p_clear_gemini boolean DEFAULT false,
  p_clear_openrouter boolean DEFAULT false
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
BEGIN
  IF NOT public.is_owner(p_merchant_id) THEN RAISE EXCEPTION 'owner only'; END IF;
  INSERT INTO public.merchant_secrets (merchant_id) VALUES (p_merchant_id)
  ON CONFLICT (merchant_id) DO NOTHING;
  UPDATE public.merchant_secrets SET
    gemini_api_key_encrypted=CASE WHEN p_clear_gemini THEN NULL
      WHEN NULLIF(p_gemini_api_key,'') IS NOT NULL THEN p_gemini_api_key
      ELSE gemini_api_key_encrypted END,
    openrouter_api_key_encrypted=CASE WHEN p_clear_openrouter THEN NULL
      WHEN NULLIF(p_openrouter_api_key,'') IS NOT NULL THEN p_openrouter_api_key
      ELSE openrouter_api_key_encrypted END,
    updated_at=now()
  WHERE merchant_id=p_merchant_id;
  INSERT INTO public.audit_log (merchant_id, actor, action, meta)
  VALUES (p_merchant_id, public.current_user_email(), 'ai_secrets_updated', '{}'::jsonb);
  RETURN jsonb_build_object('ok',true);
END $$;

CREATE OR REPLACE FUNCTION public.get_merchant_ai_credentials(p_merchant_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_row public.merchant_secrets%ROWTYPE;
BEGIN
  -- Owner only: a manager can use platform AI, but cannot extract BYOK keys
  -- by calling this RPC directly.
  IF NOT public.is_owner(p_merchant_id) THEN RETURN '{}'::jsonb; END IF;
  SELECT * INTO v_row FROM public.merchant_secrets WHERE merchant_id=p_merchant_id;
  RETURN jsonb_build_object(
    'gemini_api_key', v_row.gemini_api_key_encrypted,
    'openrouter_api_key', v_row.openrouter_api_key_encrypted
  );
END $$;

CREATE OR REPLACE FUNCTION public.get_google_calendar_status(p_merchant_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_row public.merchant_secrets%ROWTYPE;
BEGIN
  IF NOT public.is_owner(p_merchant_id) THEN RAISE EXCEPTION 'owner only'; END IF;
  SELECT * INTO v_row FROM public.merchant_secrets WHERE merchant_id=p_merchant_id;
  RETURN jsonb_build_object(
    'calendar_id', COALESCE(v_row.google_calendar_id,'primary'),
    'sync_enabled', COALESCE(v_row.google_sync_enabled,false),
    'has_token', v_row.google_access_token_encrypted IS NOT NULL,
    'updated_at', v_row.google_updated_at
  );
END $$;

CREATE OR REPLACE FUNCTION public.set_google_calendar_connection(
  p_merchant_id uuid, p_calendar_id text, p_sync_enabled boolean,
  p_access_token text DEFAULT NULL, p_clear_token boolean DEFAULT false
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
BEGIN
  IF NOT public.is_owner(p_merchant_id) THEN RAISE EXCEPTION 'owner only'; END IF;
  INSERT INTO public.merchant_secrets (merchant_id) VALUES (p_merchant_id)
  ON CONFLICT (merchant_id) DO NOTHING;
  UPDATE public.merchant_secrets SET
    google_calendar_id=COALESCE(NULLIF(left(trim(p_calendar_id),320),''),'primary'),
    google_sync_enabled=COALESCE(p_sync_enabled,false),
    google_access_token_encrypted=CASE WHEN p_clear_token THEN NULL
      WHEN NULLIF(p_access_token,'') IS NOT NULL THEN p_access_token
      ELSE google_access_token_encrypted END,
    google_updated_at=now(), updated_at=now()
  WHERE merchant_id=p_merchant_id;
  INSERT INTO public.audit_log (merchant_id, actor, action, meta)
  VALUES (p_merchant_id, public.current_user_email(), 'google_calendar_connection_updated', '{}'::jsonb);
  RETURN jsonb_build_object('ok',true);
END $$;

-- Public booking may receive only app-encrypted Google token ciphertext.
CREATE OR REPLACE FUNCTION public.get_public_google_calendar_ciphertext(p_slug text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
  SELECT CASE WHEN s.google_sync_enabled
                   AND s.google_access_token_encrypted LIKE 'v1.%'
              THEN jsonb_build_object('calendar_id',s.google_calendar_id,
                                      'access_token_encrypted',s.google_access_token_encrypted)
              ELSE NULL END
  FROM public.merchants m JOIN public.merchant_secrets s ON s.merchant_id=m.id
  WHERE m.slug=p_slug
$$;
REVOKE ALL ON FUNCTION public.rotate_integration_key(uuid),
  public.get_merchant_secret_status(uuid),
  public.set_merchant_ai_secrets(uuid,text,text,boolean,boolean),
  public.get_merchant_ai_credentials(uuid),
  public.get_google_calendar_status(uuid),
  public.set_google_calendar_connection(uuid,text,boolean,text,boolean)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rotate_integration_key(uuid),
  public.get_merchant_secret_status(uuid),
  public.set_merchant_ai_secrets(uuid,text,text,boolean,boolean),
  public.get_merchant_ai_credentials(uuid),
  public.get_google_calendar_status(uuid),
  public.set_google_calendar_connection(uuid,text,boolean,text,boolean)
  TO authenticated;
REVOKE ALL ON FUNCTION public.get_public_google_calendar_ciphertext(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_google_calendar_ciphertext(text) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- Scoped public storefront + coupon RPCs; broad public views are removed.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_public_storefront(p_slug text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_merchant public.merchants%ROWTYPE; v_result jsonb;
BEGIN
  IF p_slug IS NULL OR p_slug !~ '^[a-z0-9][a-z0-9-]{1,80}$' THEN RETURN NULL; END IF;
  SELECT * INTO v_merchant FROM public.merchants WHERE slug=p_slug;
  IF v_merchant.id IS NULL THEN RETURN NULL; END IF;
  SELECT jsonb_build_object(
    'merchant', jsonb_build_object(
      'id',v_merchant.id,'name',v_merchant.name,'slug',v_merchant.slug,
      'slot_minutes',v_merchant.slot_minutes,'advance_percent',v_merchant.advance_percent,
      'business_type',v_merchant.business_type,'cancel_policy',v_merchant.cancel_policy
    ),
    'services', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'id',s.id,'merchant_id',s.merchant_id,'name',s.name,'name_en',s.name_en,
      'name_bn',s.name_bn,'price_mode',s.price_mode,'price_min',s.price_min,
      'price_max',s.price_max,'duration_min',s.duration_min,'active',s.active
    ) ORDER BY s.name) FROM public.services s
      WHERE s.merchant_id=v_merchant.id AND s.active=true), '[]'::jsonb),
    'hours', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'merchant_id',h.merchant_id,'weekday',h.weekday,'start_time',h.start_time,'end_time',h.end_time
    ) ORDER BY h.weekday) FROM public.booking_hours h WHERE h.merchant_id=v_merchant.id), '[]'::jsonb),
    'addons', COALESCE((SELECT jsonb_build_object('meta_pixel_id',a.meta_pixel_id,'gtm_id',a.gtm_id)
      FROM public.merchant_addons a WHERE a.merchant_id=v_merchant.id), '{}'::jsonb),
    'enquiry_settings', COALESCE((SELECT to_jsonb(e) - 'merchant_id'
      FROM public.merchant_enquiry_settings e WHERE e.merchant_id=v_merchant.id), '{}'::jsonb)
  ) INTO v_result;
  RETURN v_result;
END $$;

CREATE OR REPLACE FUNCTION public.get_public_busy(p_slug text, p_date date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_merchant_id uuid; v_result jsonb;
BEGIN
  IF p_date IS NULL OR p_date < CURRENT_DATE - 1 OR p_date > CURRENT_DATE + 90 THEN
    RETURN '[]'::jsonb;
  END IF;
  SELECT id INTO v_merchant_id FROM public.merchants WHERE slug=p_slug;
  IF v_merchant_id IS NULL THEN RETURN '[]'::jsonb; END IF;
  SELECT COALESCE(jsonb_agg(jsonb_build_object('start_at',b.start_at,'end_at',b.end_at)
    ORDER BY b.start_at), '[]'::jsonb)
  INTO v_result FROM public.bookings b
  WHERE b.merchant_id=v_merchant_id AND b.status <> 'cancelled'
    AND b.start_at >= p_date::timestamp AT TIME ZONE 'UTC'
    AND b.start_at < (p_date + 1)::timestamp AT TIME ZONE 'UTC';
  RETURN v_result;
END $$;

CREATE OR REPLACE FUNCTION public.validate_public_coupon(p_slug text, p_code text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
  SELECT jsonb_build_object('code',c.code,'discount_percent',c.discount_percent)
  FROM public.merchants m JOIN public.coupons c ON c.merchant_id=m.id
  WHERE m.slug=p_slug AND c.code=upper(trim(COALESCE(p_code,''))) AND c.active=true
$$;
REVOKE ALL ON FUNCTION public.get_public_storefront(text),
  public.get_public_busy(text,date), public.validate_public_coupon(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_storefront(text),
  public.get_public_busy(text,date), public.validate_public_coupon(text,text)
  TO anon, authenticated;

-- Race-safe booking exclusion. Fails if historical overlapping bookings exist.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='bookings_no_overlap') THEN
    ALTER TABLE public.bookings ADD CONSTRAINT bookings_no_overlap
      EXCLUDE USING gist (
        merchant_id WITH =,
        tstzrange(start_at,end_at,'[)') WITH &&
      ) WHERE (status <> 'cancelled');
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.create_booking(
  p_slug text, p_service uuid, p_start timestamptz, p_name text, p_phone text,
  p_coupon_code text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE
  v_merchant public.merchants%ROWTYPE; v_service public.services%ROWTYPE;
  v_customer_id uuid; v_booking_id uuid; v_end timestamptz;
  v_name text := trim(COALESCE(p_name,'')); v_phone text := regexp_replace(COALESCE(p_phone,''),'[\s-]','','g');
  v_weekday integer; v_hours public.booking_hours%ROWTYPE;
  v_base_price numeric; v_final_price numeric; v_coupon public.coupons%ROWTYPE;
BEGIN
  IF p_slug IS NULL OR p_slug !~ '^[a-z0-9][a-z0-9-]{1,80}$'
     OR length(v_name) NOT BETWEEN 2 AND 120
     OR v_phone !~ '^\+?[0-9]{10,15}$'
     OR p_start IS NULL OR p_start <= now() - interval '5 minutes'
     OR p_start > now() + interval '90 days' THEN
    RETURN jsonb_build_object('error','invalid_booking');
  END IF;
  SELECT * INTO v_merchant FROM public.merchants WHERE slug=p_slug;
  IF v_merchant.id IS NULL THEN RETURN jsonb_build_object('error','merchant_not_found'); END IF;
  SELECT * INTO v_service FROM public.services
  WHERE id=p_service AND merchant_id=v_merchant.id AND active=true;
  IF v_service.id IS NULL THEN RETURN jsonb_build_object('error','service_not_found'); END IF;
  v_end := p_start + make_interval(mins => v_service.duration_min);
  v_weekday := extract(dow FROM p_start AT TIME ZONE 'UTC')::integer;
  SELECT * INTO v_hours FROM public.booking_hours
  WHERE merchant_id=v_merchant.id AND weekday=v_weekday;
  IF v_hours.merchant_id IS NULL
     OR mod(extract(epoch FROM ((p_start AT TIME ZONE 'UTC')::time - v_hours.start_time))::bigint,
            GREATEST(COALESCE(v_merchant.slot_minutes,30),1) * 60) <> 0
     OR (p_start AT TIME ZONE 'UTC')::time < v_hours.start_time
     OR (v_end AT TIME ZONE 'UTC')::time > v_hours.end_time
     OR (v_end AT TIME ZONE 'UTC')::date <> (p_start AT TIME ZONE 'UTC')::date THEN
    RETURN jsonb_build_object('error','outside_business_hours');
  END IF;
  -- Basic abuse control per merchant + phone.
  IF (SELECT count(*) FROM public.bookings b JOIN public.customers c ON c.id=b.customer_id
      WHERE b.merchant_id=v_merchant.id AND c.phone=v_phone
        AND b.created_at > now() - interval '1 hour') >= 5 THEN
    RETURN jsonb_build_object('error','rate_limited');
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_merchant.id::text,0));
  IF EXISTS (SELECT 1 FROM public.bookings WHERE merchant_id=v_merchant.id
      AND status <> 'cancelled' AND tstzrange(start_at,end_at,'[)') && tstzrange(p_start,v_end,'[)')) THEN
    RETURN jsonb_build_object('error','slot_taken');
  END IF;
  v_base_price := COALESCE(v_service.price_min,0);
  v_final_price := v_base_price;
  IF NULLIF(trim(COALESCE(p_coupon_code,'')),'') IS NOT NULL THEN
    SELECT * INTO v_coupon FROM public.coupons
    WHERE merchant_id=v_merchant.id AND code=upper(trim(p_coupon_code)) AND active=true
    FOR UPDATE;
    IF v_coupon.id IS NOT NULL THEN
      v_final_price := round(v_base_price * (100-v_coupon.discount_percent)/100.0,2);
      UPDATE public.coupons SET uses_count=uses_count+1,
        revenue_bdt=revenue_bdt+v_final_price WHERE id=v_coupon.id;
    END IF;
  END IF;
  INSERT INTO public.customers (merchant_id,name,phone) VALUES (v_merchant.id,v_name,v_phone)
  ON CONFLICT (merchant_id,phone) DO UPDATE SET phone=EXCLUDED.phone
  RETURNING id INTO v_customer_id;
  INSERT INTO public.bookings (merchant_id,service_id,customer_id,start_at,end_at,status,advance_due)
  VALUES (v_merchant.id,v_service.id,v_customer_id,p_start,v_end,'confirmed',round(v_final_price * COALESCE(v_merchant.advance_percent,0) / 100.0,2))
  RETURNING id INTO v_booking_id;
  INSERT INTO public.pipeline_deals (
    merchant_id,customer_id,booking_id,customer_name,customer_phone,service_name,value_bdt,stage,source_tag
  ) VALUES (
    v_merchant.id,v_customer_id,v_booking_id,v_name,v_phone,v_service.name,v_final_price,'stage-booked',
    CASE WHEN v_coupon.id IS NULL THEN 'Booking Storefront' ELSE 'Coupon: '||v_coupon.code END
  );
  INSERT INTO public.invoices (
    merchant_id,booking_id,invoice_number,customer_name,customer_phone,service_name,amount_bdt,paid_bdt,status
  ) VALUES (
    v_merchant.id,v_booking_id,'INV-'||to_char(now(),'YYYY')||'-'||upper(substr(replace(v_booking_id::text,'-',''),1,8)),
    v_name,v_phone,v_service.name,v_final_price,0,'unpaid'
  );
  RETURN jsonb_build_object('bookingId',v_booking_id,'endAt',v_end,'finalPrice',v_final_price);
EXCEPTION WHEN exclusion_violation OR unique_violation THEN
  RETURN jsonb_build_object('error','slot_taken');
END $$;
-- Keep the old 5-arg signature as a safe wrapper for compatibility.
CREATE OR REPLACE FUNCTION public.create_booking(
  p_slug text, p_service uuid, p_start timestamptz, p_name text, p_phone text
)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$ SELECT public.create_booking(p_slug,p_service,p_start,p_name,p_phone,NULL) $$;
REVOKE ALL ON FUNCTION public.create_booking(text,uuid,timestamptz,text,text),
  public.create_booking(text,uuid,timestamptz,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_booking(text,uuid,timestamptz,text,text),
  public.create_booking(text,uuid,timestamptz,text,text,text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_enquiry(
  p_slug text, p_name text, p_phone text, p_service text, p_body text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE
  v_merchant public.merchants%ROWTYPE; v_customer_id uuid; v_conv_id uuid; v_msg_id uuid;
  v_name text := trim(COALESCE(p_name,''));
  v_phone text := regexp_replace(COALESCE(p_phone,''),'[\s-]','','g');
  v_body text := trim(COALESCE(p_body,'')); v_service_name text; v_service_id uuid;
BEGIN
  IF p_slug IS NULL OR p_slug !~ '^[a-z0-9][a-z0-9-]{1,80}$'
     OR length(v_name) NOT BETWEEN 2 AND 120
     OR v_phone !~ '^\+?[0-9]{10,15}$'
     OR length(v_body) NOT BETWEEN 1 AND 2000 THEN
    RETURN jsonb_build_object('error','invalid_enquiry');
  END IF;
  SELECT * INTO v_merchant FROM public.merchants WHERE slug=p_slug;
  IF v_merchant.id IS NULL THEN RETURN jsonb_build_object('error','merchant_not_found'); END IF;
  IF EXISTS (SELECT 1 FROM public.merchant_enquiry_settings
             WHERE merchant_id=v_merchant.id AND is_open=false) THEN
    RETURN jsonb_build_object('error','enquiry_closed');
  END IF;
  IF NULLIF(trim(COALESCE(p_service,'')),'') IS NOT NULL THEN
    BEGIN v_service_id := p_service::uuid; EXCEPTION WHEN others THEN
      RETURN jsonb_build_object('error','invalid_service'); END;
    SELECT name INTO v_service_name FROM public.services
    WHERE id=v_service_id AND merchant_id=v_merchant.id AND active=true;
    IF v_service_name IS NULL THEN RETURN jsonb_build_object('error','invalid_service'); END IF;
  END IF;
  IF (SELECT count(*) FROM public.messages msg JOIN public.customers c ON c.id=(
        SELECT customer_id FROM public.conversations WHERE id=msg.conversation_id)
      WHERE msg.merchant_id=v_merchant.id AND c.phone=v_phone AND msg.sender='customer'
        AND msg.created_at > now() - interval '1 hour') >= 10 THEN
    RETURN jsonb_build_object('error','rate_limited');
  END IF;
  INSERT INTO public.customers (merchant_id,name,phone) VALUES (v_merchant.id,v_name,v_phone)
  ON CONFLICT (merchant_id,phone) DO UPDATE SET phone=EXCLUDED.phone RETURNING id INTO v_customer_id;
  SELECT id INTO v_conv_id FROM public.conversations
  WHERE merchant_id=v_merchant.id AND customer_id=v_customer_id AND channel='web_enquiry'
  ORDER BY created_at DESC LIMIT 1;
  IF v_conv_id IS NULL THEN
    INSERT INTO public.conversations (merchant_id,customer_id,channel)
    VALUES (v_merchant.id,v_customer_id,'web_enquiry') RETURNING id INTO v_conv_id;
  END IF;
  INSERT INTO public.messages (conversation_id,merchant_id,sender,body)
  VALUES (v_conv_id,v_merchant.id,'customer',
    CASE WHEN v_service_name IS NULL THEN v_body ELSE '[Service: '||v_service_name||'] '||v_body END)
  RETURNING id INTO v_msg_id;
  INSERT INTO public.pipeline_deals (
    merchant_id,customer_id,conversation_id,customer_name,customer_phone,service_name,value_bdt,stage,source_tag
  ) VALUES (v_merchant.id,v_customer_id,v_conv_id,v_name,v_phone,
    COALESCE(v_service_name,'General enquiry'),0,'stage-lead','Web enquiry')
  ON CONFLICT (conversation_id) WHERE conversation_id IS NOT NULL DO UPDATE SET
    customer_name=EXCLUDED.customer_name,customer_phone=EXCLUDED.customer_phone,service_name=EXCLUDED.service_name;
  RETURN jsonb_build_object('success',true,'conversationId',v_conv_id,'messageId',v_msg_id);
END $$;
REVOKE ALL ON FUNCTION public.create_enquiry(text,text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_enquiry(text,text,text,text,text) TO anon, authenticated;

-- Integration-key authentication by hash; scoped FAQ/services/policies.
CREATE OR REPLACE FUNCTION public.merchant_id_by_integration_key(p_key text)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
  SELECT merchant_id FROM public.merchant_secrets
  WHERE p_key IS NOT NULL AND length(p_key) BETWEEN 32 AND 160
    AND integration_key_hash=encode(extensions.digest(p_key,'sha256'),'hex')
$$;
REVOKE ALL ON FUNCTION public.merchant_id_by_integration_key(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_merchant_by_key(p_key text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
  SELECT jsonb_build_object('id',m.id,'name',m.name,'slug',m.slug,
    'advance_percent',m.advance_percent,'cancel_policy',m.cancel_policy,'slot_minutes',m.slot_minutes)
  FROM public.merchants m
  WHERE m.id=public.merchant_id_by_integration_key(p_key)
$$;

CREATE OR REPLACE FUNCTION public.check_conversation_consent(p_key text, p_conv_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_merchant uuid := public.merchant_id_by_integration_key(p_key); v_consent timestamptz;
BEGIN
  IF v_merchant IS NULL THEN RETURN jsonb_build_object('error','unauthorized','status',401); END IF;
  SELECT consent_at INTO v_consent FROM public.conversations WHERE id=p_conv_id AND merchant_id=v_merchant;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','conversation_not_found','status',404); END IF;
  IF v_consent IS NULL THEN RETURN jsonb_build_object('error','consent_required','status',403); END IF;
  RETURN jsonb_build_object('consented',true,'consent_at',v_consent);
END $$;

CREATE OR REPLACE FUNCTION public.get_integration_faqs(p_key text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_merchant uuid := public.merchant_id_by_integration_key(p_key);
BEGIN
  IF v_merchant IS NULL THEN RETURN jsonb_build_object('error','unauthorized','status',401); END IF;
  RETURN jsonb_build_object('merchant_id',v_merchant,'faqs',COALESCE((
    SELECT jsonb_agg(jsonb_build_object('question',trim(question),'answer',trim(answer)) ORDER BY question)
    FROM public.nova_faq WHERE merchant_id=v_merchant AND enabled=true AND length(trim(answer))>0
  ),'[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION public.get_integration_services(p_key text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_merchant uuid := public.merchant_id_by_integration_key(p_key);
BEGIN
  IF v_merchant IS NULL THEN RETURN jsonb_build_object('error','unauthorized','status',401); END IF;
  RETURN jsonb_build_object('merchant_id',v_merchant,'services',COALESCE((
    SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'price_mode',price_mode,
      'price_min',price_min,'price_max',price_max,'duration_min',duration_min,'active',active) ORDER BY name)
    FROM public.services WHERE merchant_id=v_merchant AND active=true
  ),'[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION public.get_integration_policies(p_key text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_merchant uuid := public.merchant_id_by_integration_key(p_key); v_row public.merchants%ROWTYPE;
BEGIN
  IF v_merchant IS NULL THEN RETURN jsonb_build_object('error','unauthorized','status',401); END IF;
  SELECT * INTO v_row FROM public.merchants WHERE id=v_merchant;
  RETURN jsonb_build_object('merchant_id',v_merchant,'advance_percent',v_row.advance_percent,
    'cancel_policy',v_row.cancel_policy,'slot_minutes',v_row.slot_minutes,
    'booking_hours',COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'weekday',weekday,'start_time',start_time,'end_time',end_time) ORDER BY weekday)
      FROM public.booking_hours WHERE merchant_id=v_merchant),'[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION public.post_chatbot_reply(p_key text, p_conv_id uuid, p_body text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_merchant uuid := public.merchant_id_by_integration_key(p_key);
  v_paused boolean; v_consent timestamptz; v_msg_id uuid;
BEGIN
  IF v_merchant IS NULL THEN RETURN jsonb_build_object('error','unauthorized','status',401); END IF;
  IF length(trim(COALESCE(p_body,''))) NOT BETWEEN 1 AND 4000 THEN
    RETURN jsonb_build_object('error','invalid_body','status',400);
  END IF;
  SELECT mitra_paused INTO v_paused FROM public.merchants WHERE id=v_merchant;
  IF COALESCE(v_paused,false) THEN RETURN jsonb_build_object('error','mitra_paused_by_merchant','status',403); END IF;
  SELECT consent_at INTO v_consent FROM public.conversations WHERE id=p_conv_id AND merchant_id=v_merchant;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','conversation_not_found','status',404); END IF;
  IF v_consent IS NULL THEN RETURN jsonb_build_object('error','consent_required','status',403); END IF;
  -- Service-role context is not present here; spend directly with same atomic
  -- balance guard instead of trusting a client-supplied credit amount.
  PERFORM set_config('ajax.internal','1',true);
  UPDATE public.merchants SET credit_balance=credit_balance-1
  WHERE id=v_merchant AND credit_balance>=1;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','insufficient_credits','status',402); END IF;
  INSERT INTO public.mitra_usage (merchant_id,feature,credits,model,metadata)
  VALUES (v_merchant,'chatbot_reply',1,'external-chatbot',jsonb_build_object('conversation_id',p_conv_id));
  INSERT INTO public.messages (conversation_id,merchant_id,sender,body)
  VALUES (p_conv_id,v_merchant,'mitra',trim(p_body)) RETURNING id INTO v_msg_id;
  INSERT INTO public.audit_log (merchant_id,actor,action,meta)
  VALUES (v_merchant,'chatbot','reply_sent',jsonb_build_object('conversation_id',p_conv_id,'message_id',v_msg_id));
  RETURN jsonb_build_object('success',true,'message_id',v_msg_id,'conversation_id',p_conv_id);
END $$;

CREATE OR REPLACE FUNCTION public.post_chatbot_receipt(
  p_key text, p_model text, p_tokens_in integer, p_tokens_out integer,
  p_credits numeric, p_latency_ms integer, p_action text, p_conv_id uuid DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_merchant uuid := public.merchant_id_by_integration_key(p_key); v_id uuid;
BEGIN
  IF v_merchant IS NULL THEN RETURN jsonb_build_object('error','unauthorized','status',401); END IF;
  IF length(trim(COALESCE(p_model,''))) NOT BETWEEN 1 AND 120
     OR COALESCE(p_tokens_in,0) NOT BETWEEN 0 AND 200000
     OR COALESCE(p_tokens_out,0) NOT BETWEEN 0 AND 200000
     OR COALESCE(p_latency_ms,0) NOT BETWEEN 0 AND 120000
     OR length(COALESCE(p_action,'')) > 80 THEN
    RETURN jsonb_build_object('error','invalid_receipt','status',400);
  END IF;
  IF p_conv_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.conversations WHERE id=p_conv_id AND merchant_id=v_merchant AND consent_at IS NOT NULL
  ) THEN RETURN jsonb_build_object('error','consent_required','status',403); END IF;
  -- Client p_credits is ignored. The reply RPC charges the fixed server cost;
  -- receipts are observability metadata, not a billing authority.
  INSERT INTO public.ai_receipts (merchant_id,model,tokens_in,tokens_out,credits,latency_ms,action)
  VALUES (v_merchant,left(trim(p_model),120),COALESCE(p_tokens_in,0),COALESCE(p_tokens_out,0),
          0,COALESCE(p_latency_ms,0),NULLIF(left(trim(COALESCE(p_action,'')),80),''))
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('success',true,'receipt_id',v_id,'credits_charged',0);
END $$;
REVOKE ALL ON FUNCTION public.get_merchant_by_key(text),
  public.check_conversation_consent(text,uuid), public.get_integration_faqs(text),
  public.get_integration_services(text), public.get_integration_policies(text),
  public.post_chatbot_reply(text,uuid,text),
  public.post_chatbot_receipt(text,text,integer,integer,numeric,integer,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_merchant_by_key(text),
  public.check_conversation_consent(text,uuid), public.get_integration_faqs(text),
  public.get_integration_services(text), public.get_integration_policies(text),
  public.post_chatbot_reply(text,uuid,text),
  public.post_chatbot_receipt(text,text,integer,integer,numeric,integer,text,uuid)
  TO anon, authenticated;

-- Remove broad enumeration views after app code moves to scoped RPCs.
DROP VIEW IF EXISTS public.public_busy;
DROP VIEW IF EXISTS public.public_hours;
DROP VIEW IF EXISTS public.public_services;
DROP VIEW IF EXISTS public.public_merchants;

-- ---------------------------------------------------------------------------
-- Additional audit hardening: insert-time credit minting, trigger identity,
-- analytics XSS, SMS forgery/claiming, consent forgery, support tickets.
-- ---------------------------------------------------------------------------
-- SECURITY DEFINER changes current_user to the function owner, so the old
-- current_user='postgres' bypass made the trigger inert. Branch on the
-- caller's auth role/session user and the explicit internal RPC setting.
CREATE OR REPLACE FUNCTION public.protect_merchant_sensitive_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
BEGIN
  IF COALESCE(auth.role(),' ')='service_role'
     OR session_user IN ('postgres','supabase_admin')
     OR COALESCE(current_setting('ajax.internal', true),'')='1' THEN
    RETURN NEW;
  END IF;
  IF NEW.owner_email IS DISTINCT FROM OLD.owner_email
     OR NEW.slug IS DISTINCT FROM OLD.slug
     OR NEW.credit_balance IS DISTINCT FROM OLD.credit_balance
     OR NEW.monthly_credit_cap IS DISTINCT FROM OLD.monthly_credit_cap
     OR NEW.credit_refilled_at IS DISTINCT FROM OLD.credit_refilled_at
     OR NEW.integration_key IS DISTINCT FROM OLD.integration_key
     OR NEW.gemini_api_key IS DISTINCT FROM OLD.gemini_api_key
     OR NEW.openrouter_api_key IS DISTINCT FROM OLD.openrouter_api_key THEN
    RAISE EXCEPTION 'protected merchant field';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.guard_merchant_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
BEGIN
  NEW.owner_email := lower(trim(NEW.owner_email));
  IF NEW.slug IS NULL OR NEW.slug !~ '^[a-z0-9][a-z0-9-]{1,80}$' THEN
    RAISE EXCEPTION 'invalid slug';
  END IF;
  IF COALESCE(auth.role(),' ')='authenticated' THEN
    IF (SELECT count(*) FROM public.merchants WHERE lower(owner_email)=NEW.owner_email) >= 10 THEN
      RAISE EXCEPTION 'business limit reached';
    END IF;
    NEW.credit_balance := 500;
    NEW.monthly_credit_cap := 500;
    NEW.credit_refilled_at := now();
    NEW.integration_key := encode(gen_random_bytes(32),'hex');
    NEW.gemini_api_key := NULL;
    NEW.openrouter_api_key := NULL;
    NEW.metadata := '{}'::jsonb;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_guard_merchant_insert ON public.merchants;
CREATE TRIGGER trg_guard_merchant_insert
  BEFORE INSERT ON public.merchants FOR EACH ROW
  EXECUTE FUNCTION public.guard_merchant_insert();
REVOKE ALL ON FUNCTION public.guard_merchant_insert() FROM PUBLIC, anon, authenticated;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='merchants_credit_nonnegative') THEN
    ALTER TABLE public.merchants ADD CONSTRAINT merchants_credit_nonnegative
      CHECK (credit_balance >= 0 AND monthly_credit_cap >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='merchants_slug_format') THEN
    ALTER TABLE public.merchants ADD CONSTRAINT merchants_slug_format
      CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,80}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='merchants_advance_slot_check') THEN
    ALTER TABLE public.merchants ADD CONSTRAINT merchants_advance_slot_check
      CHECK (advance_percent BETWEEN 0 AND 100 AND slot_minutes BETWEEN 5 AND 480);
  END IF;
END $$;

-- Scrub stored analytics IDs that could break out of inline scripts, then
-- enforce formats in the database as well as app code.
UPDATE public.merchant_addons
SET meta_pixel_id=CASE WHEN meta_pixel_id ~ '^\d{5,32}$' THEN meta_pixel_id ELSE NULL END,
    gtm_id=CASE WHEN gtm_id ~ '^GTM-[A-Z0-9]{4,20}$' THEN gtm_id ELSE NULL END;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='merchant_addons_analytics_format') THEN
    ALTER TABLE public.merchant_addons ADD CONSTRAINT merchant_addons_analytics_format CHECK (
      (meta_pixel_id IS NULL OR meta_pixel_id ~ '^\d{5,32}$') AND
      (gtm_id IS NULL OR gtm_id ~ '^GTM-[A-Z0-9]{4,20}$')
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  subject text NOT NULL CHECK (length(trim(subject)) BETWEEN 1 AND 200),
  message text NOT NULL CHECK (length(trim(message)) BETWEEN 1 AND 5000),
  category text NOT NULL DEFAULT 'general' CHECK (category IN ('general','billing','technical','account')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS support_tickets_role_access ON public.support_tickets;
CREATE POLICY support_tickets_role_access ON public.support_tickets FOR ALL TO authenticated
  USING (public.merchant_role(merchant_id) IS NOT NULL)
  WITH CHECK (public.merchant_role(merchant_id) IS NOT NULL);
REVOKE ALL ON public.support_tickets FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.support_tickets TO authenticated;

-- Invoice integrity. Duplicate historical numbers fail closed for review.
UPDATE public.invoices
SET amount_bdt=GREATEST(COALESCE(amount_bdt,0),0),
    paid_bdt=LEAST(GREATEST(COALESCE(paid_bdt,0),0), GREATEST(COALESCE(amount_bdt,0),0));
CREATE UNIQUE INDEX IF NOT EXISTS invoices_merchant_number_unique
  ON public.invoices (merchant_id, invoice_number);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='invoices_amount_check') THEN
    ALTER TABLE public.invoices ADD CONSTRAINT invoices_amount_check
      CHECK (amount_bdt >= 0 AND paid_bdt >= 0 AND paid_bdt <= amount_bdt);
  END IF;
END $$;

-- SMS queue: authenticated users may read their queue but cannot forge rows.
ALTER TABLE public.sms_queue
  ADD COLUMN IF NOT EXISTS dedupe_key text,
  ADD COLUMN IF NOT EXISTS claimed_at timestamptz,
  ADD COLUMN IF NOT EXISTS provider_msg_id text,
  ADD COLUMN IF NOT EXISTS last_error text,
  ADD COLUMN IF NOT EXISTS sent_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS sms_queue_dedupe_key_unique
  ON public.sms_queue (dedupe_key) WHERE dedupe_key IS NOT NULL;
ALTER TABLE public.sms_queue DROP CONSTRAINT IF EXISTS sms_queue_status_check;
ALTER TABLE public.sms_queue ADD CONSTRAINT sms_queue_status_check
  CHECK (status IN ('pending','sending','sent','failed'));
DROP POLICY IF EXISTS sms_queue_role_access ON public.sms_queue;
DROP POLICY IF EXISTS sms_queue_select ON public.sms_queue;
CREATE POLICY sms_queue_select ON public.sms_queue FOR SELECT TO authenticated
  USING (public.has_merchant_access(merchant_id, ARRAY['owner','manager','receptionist']));
REVOKE ALL ON public.sms_queue FROM anon, authenticated;
GRANT SELECT ON public.sms_queue TO authenticated;

CREATE OR REPLACE FUNCTION public.queue_merchant_sms(
  p_merchant_id uuid, p_booking_id uuid, p_to_phone text, p_body text,
  p_dedupe_key text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_entitlement jsonb; v_used integer; v_id uuid;
  v_phone text := regexp_replace(COALESCE(p_to_phone,''),'[\s-]','','g');
BEGIN
  IF NOT public.has_merchant_access(p_merchant_id, ARRAY['owner','manager','receptionist']) THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;
  IF v_phone !~ '^\+?[0-9]{10,15}$' OR length(trim(COALESCE(p_body,''))) NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'invalid sms';
  END IF;
  IF p_booking_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.bookings WHERE id=p_booking_id AND merchant_id=p_merchant_id
  ) THEN RAISE EXCEPTION 'booking not found'; END IF;
  v_entitlement := public.get_merchant_entitlement(p_merchant_id);
  SELECT count(*) INTO v_used FROM public.sms_queue
  WHERE merchant_id=p_merchant_id
    AND send_at >= COALESCE((v_entitlement ->> 'period_start')::timestamptz, date_trunc('month',now()))
    AND status IN ('pending','sending','sent');
  IF v_used >= COALESCE((v_entitlement ->> 'sms')::integer,0) THEN
    RETURN jsonb_build_object('ok',false,'error','sms_quota_exhausted');
  END IF;
  INSERT INTO public.sms_queue (merchant_id,to_phone,body,send_at,status,attempts,booking_id,dedupe_key)
  VALUES (p_merchant_id,v_phone,left(trim(p_body),1000),now(),'pending',0,p_booking_id,
          NULLIF(left(COALESCE(p_dedupe_key,''),200),''))
  ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('ok',true,'id',v_id,'duplicate',v_id IS NULL);
END $$;
REVOKE ALL ON FUNCTION public.queue_merchant_sms(uuid,uuid,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.queue_merchant_sms(uuid,uuid,text,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.claim_sms_batch(p_limit integer DEFAULT 10)
RETURNS TABLE (id uuid, merchant_id uuid, to_phone text, body text, attempts integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
BEGIN
  IF COALESCE(auth.role(),' ') <> 'service_role' THEN RAISE EXCEPTION 'service role only'; END IF;
  RETURN QUERY
  WITH picked AS (
    SELECT q.id FROM public.sms_queue q
    WHERE q.status='pending' AND q.send_at <= now()
    ORDER BY q.send_at, q.created_at
    FOR UPDATE SKIP LOCKED
    LIMIT LEAST(GREATEST(COALESCE(p_limit,10),1),50)
  )
  UPDATE public.sms_queue q SET status='sending', claimed_at=now()
  FROM picked WHERE q.id=picked.id
  RETURNING q.id, q.merchant_id, q.to_phone, q.body, q.attempts;
END $$;

CREATE OR REPLACE FUNCTION public.complete_sms_delivery(
  p_id uuid, p_success boolean, p_provider_msg_id text DEFAULT NULL, p_error text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
DECLARE v_attempts integer;
BEGIN
  IF COALESCE(auth.role(),' ') <> 'service_role' THEN RAISE EXCEPTION 'service role only'; END IF;
  SELECT attempts+1 INTO v_attempts FROM public.sms_queue WHERE id=p_id AND status='sending' FOR UPDATE;
  IF v_attempts IS NULL THEN RETURN jsonb_build_object('ok',false,'error','not_claimed'); END IF;
  UPDATE public.sms_queue SET
    status=CASE WHEN p_success THEN 'sent' WHEN v_attempts>=3 THEN 'failed' ELSE 'pending' END,
    attempts=v_attempts,
    send_at=CASE WHEN p_success OR v_attempts>=3 THEN send_at
                 ELSE now() + make_interval(mins => CASE WHEN v_attempts=1 THEN 5 ELSE 15 END) END,
    provider_msg_id=NULLIF(left(COALESCE(p_provider_msg_id,''),200),''),
    last_error=CASE WHEN p_success THEN NULL ELSE left(COALESCE(p_error,'provider_failed'),200) END,
    sent_at=CASE WHEN p_success THEN now() ELSE sent_at END,
    claimed_at=NULL
  WHERE id=p_id;
  RETURN jsonb_build_object('ok',true,'attempts',v_attempts);
END $$;
REVOKE ALL ON FUNCTION public.claim_sms_batch(integer),
  public.complete_sms_delivery(uuid,boolean,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_sms_batch(integer),
  public.complete_sms_delivery(uuid,boolean,text,text) TO service_role;

-- Consent cannot be forged by merchant/staff direct updates; messages from
-- authenticated users must be merchant-authored.
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS external_message_id text;
CREATE UNIQUE INDEX IF NOT EXISTS messages_external_id_unique
  ON public.messages (external_message_id) WHERE external_message_id IS NOT NULL;
CREATE OR REPLACE FUNCTION public.protect_conversation_consent()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public','pg_temp'
AS $$
BEGIN
  IF COALESCE(auth.role(),' ')='service_role'
     OR session_user IN ('postgres','supabase_admin')
     OR COALESCE(current_setting('ajax.internal',true),'')='1' THEN
    RETURN NEW;
  END IF;
  IF NEW.consent_at IS DISTINCT FROM OLD.consent_at THEN
    RAISE EXCEPTION 'consent_at is protected';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_protect_conversation_consent ON public.conversations;
CREATE TRIGGER trg_protect_conversation_consent
  BEFORE UPDATE ON public.conversations FOR EACH ROW
  EXECUTE FUNCTION public.protect_conversation_consent();
REVOKE ALL ON FUNCTION public.protect_conversation_consent() FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS conversations_role_access ON public.conversations;
DROP POLICY IF EXISTS conversations_select ON public.conversations;
DROP POLICY IF EXISTS conversations_insert ON public.conversations;
DROP POLICY IF EXISTS conversations_update ON public.conversations;
DROP POLICY IF EXISTS conversations_delete ON public.conversations;
CREATE POLICY conversations_select ON public.conversations FOR SELECT TO authenticated
  USING (public.has_merchant_access(merchant_id, ARRAY['owner','manager','receptionist']));
CREATE POLICY conversations_insert ON public.conversations FOR INSERT TO authenticated
  WITH CHECK (public.has_merchant_access(merchant_id, ARRAY['owner','manager','receptionist'])
              AND consent_at IS NULL);
CREATE POLICY conversations_update ON public.conversations FOR UPDATE TO authenticated
  USING (public.has_merchant_access(merchant_id, ARRAY['owner','manager','receptionist']))
  WITH CHECK (public.has_merchant_access(merchant_id, ARRAY['owner','manager','receptionist']));
CREATE POLICY conversations_delete ON public.conversations FOR DELETE TO authenticated
  USING (public.has_merchant_access(merchant_id, ARRAY['owner','manager']));

DROP POLICY IF EXISTS messages_role_access ON public.messages;
DROP POLICY IF EXISTS messages_select ON public.messages;
DROP POLICY IF EXISTS messages_insert_merchant ON public.messages;
DROP POLICY IF EXISTS messages_update ON public.messages;
DROP POLICY IF EXISTS messages_delete ON public.messages;
CREATE POLICY messages_select ON public.messages FOR SELECT TO authenticated
  USING (public.has_merchant_access(merchant_id, ARRAY['owner','manager','receptionist']));
CREATE POLICY messages_insert_merchant ON public.messages FOR INSERT TO authenticated
  WITH CHECK (public.has_merchant_access(merchant_id, ARRAY['owner','manager','receptionist'])
              AND sender='merchant' AND length(body) BETWEEN 1 AND 4000);
CREATE POLICY messages_update ON public.messages FOR UPDATE TO authenticated
  USING (public.has_merchant_access(merchant_id, ARRAY['owner','manager']))
  WITH CHECK (public.has_merchant_access(merchant_id, ARRAY['owner','manager']));
CREATE POLICY messages_delete ON public.messages FOR DELETE TO authenticated
  USING (public.has_merchant_access(merchant_id, ARRAY['owner','manager']));
