-- 0011_addons_and_booking_noshow.sql

CREATE TABLE IF NOT EXISTS public.merchant_addons (
  merchant_id uuid PRIMARY KEY REFERENCES public.merchants(id) ON DELETE CASCADE,
  meta_pixel_id text,
  gtm_id text,
  google_calendar_connected boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.merchant_addons ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'merchant_addons' AND policyname = 'merchant_addons_owner'
  ) THEN
    CREATE POLICY "merchant_addons_owner"
      ON public.merchant_addons
      FOR ALL
      USING (is_owner(merchant_id))
      WITH CHECK (is_owner(merchant_id));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'merchant_addons' AND policyname = 'merchant_addons_public_read'
  ) THEN
    CREATE POLICY "merchant_addons_public_read"
      ON public.merchant_addons
      FOR SELECT
      TO anon, authenticated
      USING (true);
  END IF;
END $$;
