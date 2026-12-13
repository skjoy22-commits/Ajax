-- 0009_nova_faq.sql
-- "What Nova knows" — FAQ/Memory-টবিল (ডাকিও-পারিটি: Screenshot_100/101)
-- মালিক-সম্পাদনাযোয্য প্রশ্ন-উত্তর; চটবট-API /api/integration/faq এটা পড়ে।

CREATE TABLE IF NOT EXISTS public.nova_faq (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  question text NOT NULL CHECK (length(trim(question)) BETWEEN 1 AND 200),
  answer text NOT NULL DEFAULT '',
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- একি মার্চেন্টে একি প্রশ্ন দবার নয় (কেস-নিরপেক্ষ)
CREATE UNIQUE INDEX IF NOT EXISTS nova_faq_merch_question
  ON public.nova_faq (merchant_id, lower(trim(question)));

ALTER TABLE public.nova_faq ENABLE ROW LEVEL SECURITY;

CREATE POLICY nova_faq_owner ON public.nova_faq
  FOR ALL USING (public.is_owner(merchant_id));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.nova_faq TO authenticated;
