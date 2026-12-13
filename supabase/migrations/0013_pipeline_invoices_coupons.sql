-- 0013_pipeline_invoices_coupons.sql
-- Real Supabase persistence for Pipeline deals, Invoices/Quotes, and Promo Coupons

CREATE TABLE IF NOT EXISTS public.pipeline_deals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  customer_phone text NOT NULL DEFAULT '',
  service_name text NOT NULL,
  value_bdt numeric NOT NULL DEFAULT 0,
  stage text NOT NULL DEFAULT 'stage-lead'
    CHECK (stage IN ('stage-lead', 'stage-contacted', 'stage-booked', 'stage-won')),
  source_tag text NOT NULL DEFAULT 'Direct',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pipeline_deals_merchant
  ON public.pipeline_deals (merchant_id, stage, created_at DESC);

ALTER TABLE public.pipeline_deals ENABLE ROW LEVEL SECURITY;
CREATE POLICY pipeline_deals_owner ON public.pipeline_deals
  FOR ALL USING (public.is_owner(merchant_id));

CREATE TABLE IF NOT EXISTS public.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  invoice_number text NOT NULL,
  customer_name text NOT NULL,
  customer_phone text NOT NULL DEFAULT '',
  service_name text NOT NULL,
  amount_bdt numeric NOT NULL DEFAULT 0,
  paid_bdt numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'unpaid'
    CHECK (status IN ('quote', 'unpaid', 'partial', 'paid')),
  due_date date,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_invoices_merchant
  ON public.invoices (merchant_id, status, created_at DESC);

ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY invoices_owner ON public.invoices
  FOR ALL USING (public.is_owner(merchant_id));

CREATE TABLE IF NOT EXISTS public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  code text NOT NULL,
  discount_percent integer NOT NULL CHECK (discount_percent > 0 AND discount_percent <= 100),
  active boolean NOT NULL DEFAULT true,
  uses_count integer NOT NULL DEFAULT 0,
  revenue_bdt numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (merchant_id, code)
);

ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
CREATE POLICY coupons_owner ON public.coupons
  FOR ALL USING (public.is_owner(merchant_id));

-- Public read of active coupons for booking storefront /b/[slug]?coupon=CODE
CREATE POLICY coupons_public_select ON public.coupons
  FOR SELECT USING (active = true);
