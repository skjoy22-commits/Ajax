-- 0018_security_hardening.sql
-- Prevents free subscription activation, credit_balance tampering, and locks app_config

-- 1. Tighten subscriptions RLS: merchants can only SELECT and INSERT pending/unverified rows
DROP POLICY IF EXISTS subs_owner ON public.subscriptions;

CREATE POLICY subs_owner_select ON public.subscriptions
  FOR SELECT USING (public.is_owner(merchant_id));

CREATE POLICY subs_owner_insert ON public.subscriptions
  FOR INSERT WITH CHECK (
    public.is_owner(merchant_id)
    AND status = 'pending'
    AND verified = false
  );

-- 2. Protect merchants.credit_balance, monthly_credit_cap, integration_key from client tampering
CREATE OR REPLACE FUNCTION public.protect_merchant_sensitive_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Allow service_role / postgres migrations / internal RPCs
  IF COALESCE(auth.role(), '') = 'service_role' OR current_user IN ('postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  -- Authenticated users cannot increase credit_balance, change monthly_credit_cap, or change integration_key
  IF NEW.credit_balance > OLD.credit_balance THEN
    RAISE EXCEPTION 'Unauthorized: credit_balance cannot be increased directly';
  END IF;

  IF NEW.monthly_credit_cap IS DISTINCT FROM OLD.monthly_credit_cap THEN
    RAISE EXCEPTION 'Unauthorized: monthly_credit_cap cannot be modified directly';
  END IF;

  IF NEW.integration_key IS DISTINCT FROM OLD.integration_key THEN
    RAISE EXCEPTION 'Unauthorized: integration_key cannot be modified directly';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_merchant_sensitive_fields ON public.merchants;
CREATE TRIGGER trg_protect_merchant_sensitive_fields
  BEFORE UPDATE ON public.merchants
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_merchant_sensitive_fields();

-- 3. Explicit deny-all policy for app_config (only service_role / SECURITY DEFINER RPCs access it)
DROP POLICY IF EXISTS app_config_no_direct_access ON public.app_config;
CREATE POLICY app_config_no_direct_access ON public.app_config
  FOR ALL USING (false);
