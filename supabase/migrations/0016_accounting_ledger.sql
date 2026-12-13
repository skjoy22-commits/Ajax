-- 0016_accounting_ledger.sql
-- Real Supabase persistence for Merchant Accounting Ledger & Financial Accounts

CREATE TABLE IF NOT EXISTS public.financial_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  name text NOT NULL,
  account_type text NOT NULL CHECK (account_type IN ('bank', 'mfs', 'cash')),
  account_number text NOT NULL DEFAULT '',
  balance_bdt numeric NOT NULL DEFAULT 0,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.financial_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY financial_accounts_owner ON public.financial_accounts
  FOR ALL USING (public.is_owner(merchant_id));

CREATE TABLE IF NOT EXISTS public.ledger_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  description text NOT NULL,
  entry_type text NOT NULL,
  channel text NOT NULL DEFAULT 'Cash',
  raw_amount numeric NOT NULL,
  status text NOT NULL DEFAULT 'Settled',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ledger_entries_merchant
  ON public.ledger_entries (merchant_id, created_at DESC);

ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY ledger_entries_owner ON public.ledger_entries
  FOR ALL USING (public.is_owner(merchant_id));
