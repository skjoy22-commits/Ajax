-- 0010_contact_fields_and_enquiry.sql
-- কন্টাক্ট ফিল্ডস এবং এনকোয়ারি বিল্ডার কনফিগারেশন

CREATE TABLE IF NOT EXISTS public.contact_fields (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  name text NOT NULL,
  name_bn text,
  type text NOT NULL DEFAULT 'text', -- text, number, select, date
  show_in_list boolean NOT NULL DEFAULT true,
  nova_asks boolean NOT NULL DEFAULT false,
  options jsonb, -- select টাইপের জন্য
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.contact_fields ENABLE ROW LEVEL SECURITY;

CREATE POLICY "contact_fields_owner"
  ON public.contact_fields
  FOR ALL
  USING (is_owner(merchant_id))
  WITH CHECK (is_owner(merchant_id));

CREATE TABLE IF NOT EXISTS public.merchant_enquiry_settings (
  merchant_id uuid PRIMARY KEY REFERENCES public.merchants(id) ON DELETE CASCADE,
  is_open boolean NOT NULL DEFAULT true,
  heading text NOT NULL DEFAULT 'Send an Enquiry',
  subtitle text NOT NULL DEFAULT 'Tell us a little and we will get back to you shortly.',
  ask_service boolean NOT NULL DEFAULT true,
  thank_you_message text NOT NULL DEFAULT 'Thank you! We will reach out soon.',
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.merchant_enquiry_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "enquiry_settings_owner"
  ON public.merchant_enquiry_settings
  FOR ALL
  USING (is_owner(merchant_id))
  WITH CHECK (is_owner(merchant_id));

-- পাবলিক পড়ার জন্য anon অনুমতি (পাবলিক এনকোয়ারি পেজের ক্ষেত্রে)
CREATE POLICY "enquiry_settings_public_read"
  ON public.merchant_enquiry_settings
  FOR SELECT
  TO anon, authenticated
  USING (true);
