-- 0012_mitra_credits_and_nudges.sql
-- Mitra credit meter, burn-rate forecast, and human-in-the-loop nudge engine

ALTER TABLE public.merchants
  ADD COLUMN IF NOT EXISTS credit_balance integer NOT NULL DEFAULT 500,
  ADD COLUMN IF NOT EXISTS monthly_credit_cap integer NOT NULL DEFAULT 1000;

CREATE TABLE IF NOT EXISTS public.mitra_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  feature text NOT NULL,
  credits integer NOT NULL DEFAULT 1,
  model text NOT NULL DEFAULT 'gemini-2.5-flash',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mitra_usage_merchant_created
  ON public.mitra_usage (merchant_id, created_at DESC);

ALTER TABLE public.mitra_usage ENABLE ROW LEVEL SECURITY;
CREATE POLICY mitra_usage_owner ON public.mitra_usage
  FOR ALL USING (public.is_owner(merchant_id));

CREATE TABLE IF NOT EXISTS public.mitra_nudges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  nudge_type text NOT NULL CHECK (nudge_type IN ('stale_lead', 'advance_due', 'no_show_risk', 'slot_gap')),
  title text NOT NULL,
  description text NOT NULL,
  suggested_action text NOT NULL,
  target_id text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_mitra_nudges_merchant_status
  ON public.mitra_nudges (merchant_id, status, created_at DESC);

ALTER TABLE public.mitra_nudges ENABLE ROW LEVEL SECURITY;
CREATE POLICY mitra_nudges_owner ON public.mitra_nudges
  FOR ALL USING (public.is_owner(merchant_id));
