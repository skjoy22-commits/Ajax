-- 0020_services_bilingual_names.sql
-- Services carry both language names so the storefront can speak the customer's language.

ALTER TABLE public.services ADD COLUMN IF NOT EXISTS name_en text;
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS name_bn text;

-- Backfill: existing display name becomes the English/default form
UPDATE public.services SET name_en = name WHERE name_en IS NULL;

-- Known template services get their Bengali names backfilled
UPDATE public.services SET name_bn = CASE name
  WHEN 'New Patient Consultation' THEN 'নতুন রোগী কনসালটেশন'
  WHEN 'Follow-up Visit' THEN 'ফলো-আপ ভিজিট'
  WHEN 'Online Video Consultation' THEN 'অনলাইন ভিডিও কনসালটেশন'
  WHEN 'Bridal Makeup' THEN 'ব্রাইডাল মেকআপ'
  WHEN 'Party Makeup' THEN 'পার্টি মেকআপ'
  ELSE name_bn END
WHERE name_bn IS NULL;

DROP VIEW IF EXISTS public.public_services;
CREATE VIEW public.public_services AS
  SELECT id, merchant_id, name, name_en, name_bn, price_mode, price_min, price_max, duration_min, active
  FROM public.services
  WHERE active = true;

GRANT SELECT ON public.public_services TO anon, authenticated;