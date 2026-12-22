-- 0021_campaigns_and_enquiry_pipeline.sql
-- Phase 1: persist marketing campaigns and link web enquiries to Pipeline.
-- Apply only after Sheikh approves the Supabase change. This file is not
-- executed by the local Phase 1 work.

CREATE TABLE IF NOT EXISTS public.marketing_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  name text NOT NULL,
  channel text NOT NULL DEFAULT 'Meta Ads (Instagram + FB)',
  budget_bdt numeric NOT NULL DEFAULT 0 CHECK (budget_bdt >= 0),
  status text NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'active', 'completed')),
  clicks integer NOT NULL DEFAULT 0 CHECK (clicks >= 0),
  bookings integer NOT NULL DEFAULT 0 CHECK (bookings >= 0),
  reach_text text NOT NULL DEFAULT 'Pending launch',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_marketing_campaigns_merchant
  ON public.marketing_campaigns (merchant_id, created_at DESC);

ALTER TABLE public.marketing_campaigns ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS marketing_campaigns_owner ON public.marketing_campaigns;
CREATE POLICY marketing_campaigns_owner ON public.marketing_campaigns
  FOR ALL USING (public.is_owner(merchant_id))
  WITH CHECK (public.is_owner(merchant_id));

ALTER TABLE public.pipeline_deals
  ADD COLUMN IF NOT EXISTS conversation_id uuid
    REFERENCES public.conversations(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_pipeline_deals_conversation_unique
  ON public.pipeline_deals (conversation_id)
  WHERE conversation_id IS NOT NULL;

-- Backfill existing web enquiries so Dashboard enquiries and Pipeline agree.
INSERT INTO public.pipeline_deals (
  merchant_id,
  customer_id,
  conversation_id,
  customer_name,
  customer_phone,
  service_name,
  value_bdt,
  stage,
  source_tag,
  created_at
)
SELECT
  c.merchant_id,
  c.customer_id,
  c.id,
  COALESCE(NULLIF(trim(cu.name), ''), 'Customer'),
  COALESCE(cu.phone, ''),
  'General enquiry',
  0,
  'stage-lead',
  'Web enquiry',
  c.created_at
FROM public.conversations c
LEFT JOIN public.customers cu ON cu.id = c.customer_id
WHERE c.channel = 'web_enquiry'
ON CONFLICT (conversation_id) WHERE conversation_id IS NOT NULL DO NOTHING;

-- Future web enquiries create (or refresh) one Pipeline lead per conversation.
CREATE OR REPLACE FUNCTION public.create_enquiry(
  p_slug text,
  p_name text,
  p_phone text,
  p_service text,
  p_body text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
declare
  v_merch uuid;
  v_cust uuid;
  v_conv uuid;
  v_msg uuid;
  v_svc_name text := null;
  v_full_body text;
begin
  select id into v_merch from merchants where slug = p_slug;
  if v_merch is null then
    return jsonb_build_object('error', 'merchant_not_found');
  end if;

  if p_name is null or trim(p_name) = '' or p_phone is null or trim(p_phone) = '' or p_body is null or trim(p_body) = '' then
    return jsonb_build_object('error', 'missing_fields');
  end if;

  if p_service is not null and p_service <> '' then
    begin
      select name into v_svc_name from services where id = p_service::uuid and merchant_id = v_merch;
    exception when others then
      v_svc_name := null;
    end;
  end if;

  if v_svc_name is not null then
    v_full_body := '[সার্ভিস: ' || v_svc_name || '] ' || p_body;
  else
    v_full_body := p_body;
  end if;

  insert into customers (merchant_id, name, phone)
  values (v_merch, trim(p_name), trim(p_phone))
  on conflict (merchant_id, phone) do update set name = excluded.name
  returning id into v_cust;

  select id into v_conv from conversations
   where merchant_id = v_merch and customer_id = v_cust and channel = 'web_enquiry'
   order by created_at desc limit 1;

  if v_conv is null then
    insert into conversations (merchant_id, customer_id, channel)
    values (v_merch, v_cust, 'web_enquiry')
    returning id into v_conv;
  end if;

  insert into messages (conversation_id, merchant_id, sender, body)
  values (v_conv, v_merch, 'customer', v_full_body)
  returning id into v_msg;

  insert into pipeline_deals (
    merchant_id, customer_id, conversation_id, customer_name, customer_phone,
    service_name, value_bdt, stage, source_tag
  ) values (
    v_merch, v_cust, v_conv, trim(p_name), trim(p_phone),
    coalesce(v_svc_name, 'General enquiry'), 0, 'stage-lead', 'Web enquiry'
  )
  on conflict (conversation_id) where conversation_id is not null do update
    set customer_name = excluded.customer_name,
        customer_phone = excluded.customer_phone,
        service_name = excluded.service_name;

  return jsonb_build_object('success', true, 'conversationId', v_conv, 'messageId', v_msg);
exception when others then
  return jsonb_build_object('error', SQLERRM);
end;
$$;

GRANT EXECUTE ON FUNCTION public.create_enquiry(text, text, text, text, text) TO anon, authenticated;
