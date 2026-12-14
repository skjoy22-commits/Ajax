-- 0019_public_merchants_business_type.sql
-- Expose the store's business vertical on the public storefront view so the
-- customer-facing booking page can speak the merchant's industry language.

CREATE OR REPLACE VIEW public.public_merchants AS
  SELECT id, name, slug, slot_minutes, advance_percent, business_type
  FROM public.merchants;

GRANT SELECT ON public.public_merchants TO anon, authenticated;
