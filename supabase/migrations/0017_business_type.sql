-- 0017_business_type.sql
-- Store each merchant's chosen business/service vertical so the workspace adapts to their service

ALTER TABLE public.merchants
  ADD COLUMN IF NOT EXISTS business_type text NOT NULL DEFAULT 'general_service';
