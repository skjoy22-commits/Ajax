-- 0015_merchant_ai_config.sql
-- Per-merchant AI provider, model, and BYOK API keys (Gemini / OpenRouter)

ALTER TABLE public.merchants
  ADD COLUMN IF NOT EXISTS ai_provider text NOT NULL DEFAULT 'auto',
  ADD COLUMN IF NOT EXISTS ai_model text,
  ADD COLUMN IF NOT EXISTS gemini_api_key text,
  ADD COLUMN IF NOT EXISTS openrouter_api_key text;
