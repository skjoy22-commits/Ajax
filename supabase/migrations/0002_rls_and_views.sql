-- 0002_rls_and_views.sql
-- RLS পলিসি এবং পাবলিক রিড ভিউ

ALTER TABLE public.merchants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sms_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- Helper to check ownership
CREATE OR REPLACE FUNCTION public.is_owner(p_merchant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.merchants
    WHERE id = p_merchant_id
      AND owner_email = auth.jwt() ->> 'email'
  );
$$;

-- RLS: Merchants
CREATE POLICY merchants_self_select ON public.merchants FOR SELECT USING (owner_email = auth.jwt() ->> 'email');
CREATE POLICY merchants_self_insert ON public.merchants FOR INSERT WITH CHECK (owner_email = auth.jwt() ->> 'email');
CREATE POLICY merchants_self_update ON public.merchants FOR UPDATE USING (owner_email = auth.jwt() ->> 'email');

-- RLS: Services
CREATE POLICY services_owner ON public.services FOR ALL USING (public.is_owner(merchant_id));

-- RLS: Booking Hours
CREATE POLICY hours_owner ON public.booking_hours FOR ALL USING (public.is_owner(merchant_id));

-- RLS: Customers
CREATE POLICY customers_owner ON public.customers FOR ALL USING (public.is_owner(merchant_id));

-- RLS: Bookings
CREATE POLICY bookings_owner ON public.bookings FOR ALL USING (public.is_owner(merchant_id));

-- RLS: Conversations
CREATE POLICY conversations_owner ON public.conversations FOR ALL USING (public.is_owner(merchant_id));

-- RLS: Messages
CREATE POLICY messages_owner ON public.messages FOR ALL USING (public.is_owner(merchant_id));

-- RLS: Decisions
CREATE POLICY decisions_owner ON public.ai_decisions FOR ALL USING (public.is_owner(merchant_id));

-- RLS: Receipts
CREATE POLICY receipts_owner ON public.ai_receipts FOR ALL USING (public.is_owner(merchant_id));

-- RLS: SMS Queue
CREATE POLICY sms_owner ON public.sms_queue FOR ALL USING (public.is_owner(merchant_id));

-- RLS: Plans (Public Read)
CREATE POLICY plans_public_read ON public.plans FOR SELECT TO public USING (true);

-- RLS: Subscriptions
CREATE POLICY subs_owner ON public.subscriptions FOR ALL USING (public.is_owner(merchant_id));

-- RLS: Audit Log
CREATE POLICY audit_owner ON public.audit_log FOR ALL USING (public.is_owner(merchant_id));

-- Public Views (বুকিং ও এনকোয়ারি ফ্লোর জন্য সংবেদনশীল তথ্য ছাড়া ভিউ)
CREATE OR REPLACE VIEW public.public_merchants AS
  SELECT id, name, slug, slot_minutes, advance_percent
  FROM public.merchants;

CREATE OR REPLACE VIEW public.public_services AS
  SELECT id, merchant_id, name, price_mode, price_min, price_max, duration_min, active
  FROM public.services
  WHERE active = true;

CREATE OR REPLACE VIEW public.public_hours AS
  SELECT merchant_id, weekday, start_time, end_time
  FROM public.booking_hours;

CREATE OR REPLACE VIEW public.public_busy AS
  SELECT merchant_id, start_at, end_at
  FROM public.bookings
  WHERE status <> 'cancelled';

GRANT SELECT ON public.public_merchants TO anon, authenticated;
GRANT SELECT ON public.public_services TO anon, authenticated;
GRANT SELECT ON public.public_hours TO anon, authenticated;
GRANT SELECT ON public.public_busy TO anon, authenticated;
