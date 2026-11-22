-- 0003_functions.sql
-- RPC ফাংশন: বুকিং, এনকোয়ারি এবং চ্যাটবট ইন্টিগ্রেশন

-- ১. বুকিং তৈরি ও স্লট লক RPC
CREATE OR REPLACE FUNCTION public.create_booking(
  p_slug text,
  p_service uuid,
  p_start timestamp with time zone,
  p_name text,
  p_phone text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
  v_merch uuid; v_dur int; v_price numeric; v_cust uuid; v_id uuid; v_end timestamptz;
begin
  select id into v_merch from merchants where slug = p_slug;
  if v_merch is null then return jsonb_build_object('error','merchant_not_found'); end if;

  select duration_min,
         case when price_mode = 'fixed' then coalesce(price_min,0) else coalesce(price_min,0) end
    into v_dur, v_price
    from services
   where id = p_service and merchant_id = v_merch and active;
  if v_dur is null then return jsonb_build_object('error','service_not_found'); end if;

  v_end := p_start + make_interval(mins => v_dur);

  if exists (
    select 1 from bookings
     where merchant_id = v_merch
       and status <> 'cancelled'
       and tstzrange(start_at, end_at) && tstzrange(p_start, v_end)
  ) then
    return jsonb_build_object('error','slot_taken');
  end if;

  insert into customers (merchant_id, name, phone)
  values (v_merch, p_name, p_phone)
  on conflict (merchant_id, phone) do update set name = excluded.name
  returning id into v_cust;

  insert into bookings (merchant_id, service_id, customer_id, start_at, end_at, status, advance_due)
  values (v_merch, p_service, v_cust, p_start, v_end, 'confirmed', v_price)
  returning id into v_id;

  return jsonb_build_object('bookingId', v_id, 'endAt', v_end);
exception
  when unique_violation then
    return jsonb_build_object('error','slot_taken');
end $function$;

-- ২. এনকোয়ারি তৈরি RPC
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
   where merchant_id = v_merch and customer_id = v_cust
   order by created_at desc limit 1;

  if v_conv is null then
    insert into conversations (merchant_id, customer_id, channel)
    values (v_merch, v_cust, 'web_enquiry')
    returning id into v_conv;
  end if;

  insert into messages (conversation_id, merchant_id, sender, body)
  values (v_conv, v_merch, 'customer', v_full_body)
  returning id into v_msg;

  return jsonb_build_object('success', true, 'conversationId', v_conv, 'messageId', v_msg);
exception when others then
  return jsonb_build_object('error', SQLERRM);
end;
$$;

-- ৩. চ্যাটবট ইন্টিগ্রেশন ফাংশনসমূহ
CREATE OR REPLACE FUNCTION public.get_merchant_by_key(p_key text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
declare
  v_rec record;
begin
  select id, name, slug, advance_percent, cancel_policy, slot_minutes
    into v_rec
    from merchants
   where integration_key = p_key;

  if v_rec.id is null then
    return null;
  end if;

  return to_jsonb(v_rec);
end;
$$;

CREATE OR REPLACE FUNCTION public.check_conversation_consent(p_key text, p_conv_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
declare
  v_merch uuid;
  v_consent timestamptz;
begin
  select id into v_merch from merchants where integration_key = p_key;
  if v_merch is null then
    return jsonb_build_object('error', 'unauthorized', 'status', 401);
  end if;

  select consent_at into v_consent from conversations where id = p_conv_id and merchant_id = v_merch;
  if not found then
    return jsonb_build_object('error', 'conversation_not_found', 'status', 404);
  end if;

  if v_consent is null then
    return jsonb_build_object('error', 'consent_required', 'status', 403);
  end if;

  return jsonb_build_object('consented', true, 'consent_at', v_consent);
end;
$$;

CREATE OR REPLACE FUNCTION public.post_chatbot_reply(p_key text, p_conv_id uuid, p_body text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
declare
  v_merch uuid;
  v_paused boolean;
  v_consent timestamptz;
  v_msg_id uuid;
begin
  select id, coalesce(mitra_paused, false) into v_merch, v_paused
    from merchants where integration_key = p_key;

  if v_merch is null then
    return jsonb_build_object('error', 'unauthorized', 'status', 401);
  end if;

  if v_paused then
    return jsonb_build_object('error', 'mitra_paused_by_merchant', 'status', 403);
  end if;

  select consent_at into v_consent from conversations where id = p_conv_id and merchant_id = v_merch;
  if not found then
    return jsonb_build_object('error', 'conversation_not_found', 'status', 404);
  end if;

  if v_consent is null then
    return jsonb_build_object('error', 'consent_required', 'status', 403);
  end if;

  insert into messages (conversation_id, merchant_id, sender, body)
  values (p_conv_id, v_merch, 'mitra', trim(p_body))
  returning id into v_msg_id;

  insert into audit_log (merchant_id, actor, action, meta)
  values (v_merch, 'chatbot', 'reply_sent', jsonb_build_object('conversation_id', p_conv_id, 'message_id', v_msg_id));

  return jsonb_build_object('success', true, 'message_id', v_msg_id, 'conversation_id', p_conv_id);
end;
$$;

CREATE OR REPLACE FUNCTION public.post_chatbot_receipt(
  p_key text,
  p_model text,
  p_tokens_in int,
  p_tokens_out int,
  p_credits numeric,
  p_latency_ms int,
  p_action text,
  p_conv_id uuid DEFAULT null
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
declare
  v_merch uuid;
  v_rec_id uuid;
begin
  select id into v_merch from merchants where integration_key = p_key;
  if v_merch is null then
    return jsonb_build_object('error', 'unauthorized', 'status', 401);
  end if;

  insert into ai_receipts (merchant_id, model, tokens_in, tokens_out, credits, latency_ms, action)
  values (v_merch, p_model, coalesce(p_tokens_in,0), coalesce(p_tokens_out,0), coalesce(p_credits,0), coalesce(p_latency_ms,0), p_action)
  returning id into v_rec_id;

  insert into audit_log (merchant_id, actor, action, meta)
  values (v_merch, 'chatbot', 'receipt_logged', jsonb_build_object('receipt_id', v_rec_id, 'credits', p_credits, 'model', p_model));

  return jsonb_build_object('success', true, 'receipt_id', v_rec_id);
end;
$$;

GRANT EXECUTE ON FUNCTION public.create_booking(text, uuid, timestamptz, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_enquiry(text, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_merchant_by_key(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_conversation_consent(text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_chatbot_reply(text, uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_chatbot_receipt(text, text, int, int, numeric, int, text, uuid) TO anon, authenticated;
