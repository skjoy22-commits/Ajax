-- 0024_merchant_industry.sql
-- Owner-only, audited industry correction for merchants whose legacy
-- business_type is generic/missing or whose signup industry changed.
-- Does not invent/backfill an industry for existing generic merchants.

CREATE OR REPLACE FUNCTION public.update_merchant_industry(
  p_merchant_id uuid,
  p_business_type text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'pg_temp'
AS $$
DECLARE
  v_actor text := public.current_user_email();
  v_old text;
  v_new text := btrim(coalesce(p_business_type, ''));
BEGIN
  IF v_actor IS NULL OR NOT public.is_owner(p_merchant_id) THEN
    RAISE EXCEPTION 'owner access required' USING ERRCODE = '42501';
  END IF;

  IF v_new NOT IN (
    'beauty_parlour','mens_salon','coaching_centre','doctor_chamber',
    'photography','ac_repair','dental_clinic','gym_fitness','yoga_pilates',
    'spa_massage','mehendi_artist','tailor_boutique','car_wash_detailing',
    'auto_garage','interior_design','cleaning_pest','legal_tax',
    'study_abroad','pet_vet','event_decor','laptop_mobile_repair',
    'physiotherapy'
  ) AND NOT (
    v_new ~ '^custom:[^[:cntrl:]]{2,72}$'
    AND btrim(substring(v_new FROM 8)) <> ''
  ) THEN
    RAISE EXCEPTION 'invalid industry' USING ERRCODE = '22023';
  END IF;

  SELECT business_type INTO v_old
  FROM public.merchants
  WHERE id = p_merchant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'merchant not found' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.merchants
  SET business_type = v_new
  WHERE id = p_merchant_id;

  INSERT INTO public.audit_log (merchant_id, actor, action, meta)
  VALUES (
    p_merchant_id,
    v_actor,
    'merchant_industry_updated',
    jsonb_build_object('old_business_type', v_old, 'new_business_type', v_new)
  );

  RETURN v_new;
END;
$$;

REVOKE ALL ON FUNCTION public.update_merchant_industry(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_merchant_industry(uuid, text) TO authenticated;
