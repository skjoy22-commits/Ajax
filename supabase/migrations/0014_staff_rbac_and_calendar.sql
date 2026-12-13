-- 0014_staff_rbac_and_calendar.sql
-- Multi-staff RBAC & Google Calendar 2-way sync foundation

CREATE TABLE IF NOT EXISTS public.staff_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  email text NOT NULL,
  name text NOT NULL,
  role text NOT NULL DEFAULT 'receptionist'
    CHECK (role IN ('owner', 'manager', 'receptionist', 'accountant')),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (merchant_id, email)
);

ALTER TABLE public.staff_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY staff_members_owner ON public.staff_members
  FOR ALL USING (public.is_owner(merchant_id));

CREATE TABLE IF NOT EXISTS public.google_calendar_connections (
  merchant_id uuid PRIMARY KEY REFERENCES public.merchants(id) ON DELETE CASCADE,
  calendar_id text NOT NULL DEFAULT 'primary',
  access_token text,
  refresh_token text,
  expires_at timestamptz,
  sync_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.google_calendar_connections ENABLE ROW LEVEL SECURITY;
CREATE POLICY gcal_owner ON public.google_calendar_connections
  FOR ALL USING (public.is_owner(merchant_id));
