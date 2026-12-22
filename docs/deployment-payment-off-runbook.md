# Ajax deployment runbook — payment OFF

Status: local preparation only. This runbook does **not** authorize or record a
push, deployment, Supabase migration, environment change, or secret rotation.
Each production step still needs Sheikh's explicit approval.

## Decision and safety boundary

Sheikh decided on 2026-12-22 that payment stays **off** for now because the
payment work is not ready. The non-payment Phase 1/2 fixes may go live only as
one compatible unit:

- application code on branch `astro/ajax-phase1-fixes`;
- Supabase migration `0021_campaigns_and_enquiry_pipeline.sql`;
- Supabase migration `0022_subscription_lifecycle_and_security.sql`;
- Supabase Edge Functions from the same branch.

Do **not** deploy the new app code to production before migrations 0021 and
0022. The app now calls RPCs/tables introduced there (for example
`get_public_storefront`, `marketing_campaigns`, secret-status and credit-spend
RPCs). Deploying code first can break public booking/enquiry, Campaigns,
Mitra credits, AI/Google settings, and integration settings. Conversely, do
not leave the old production app running for an extended period after 0022:
0022 revokes old integration keys, drops broad public views, tightens RLS and
column grants, and replaces public RPC behavior. Use a short maintenance
window and promote the preview immediately after migrations succeed.

Payment is disabled in three independent places:

1. App/server actions: `AJAX_PAYMENTS_ENABLED` must be exactly `true`
   (case-insensitive, surrounding whitespace ignored). Missing, `false`, `1`,
   `yes`, or any other value means off.
2. Database: migration 0022 sets `app_config.payments_enabled = false`.
   `submit_subscription_payment`, `schedule_subscription_plan_change`,
   subscription activation, admin approval, and bKash intent/completion RPCs
   reject while it is false. Existing pending rows therefore cannot activate.
   Cancelling/rejecting a pending row remains possible as cleanup, but the app
   hides admin payment actions while its env flag is off.
3. bKash Edge Functions: both create-payment and callback return HTTP 503
   before provider work unless their `AJAX_PAYMENTS_ENABLED=true`.

While off, Billing/dashboard/landing/sidebar may show Free/Growth/Business
information and current Free status, but must not show a payment number, TrxID
form, checkout, admin approval, or an upgrade/pay CTA. The UI says payment and
upgrade are coming soon/currently unavailable in Bangla and English. Free
entitlement remains usable.

Do not set any of these for the payment-off launch:

- `AJAX_PAYMENTS_ENABLED=true` in Vercel or Supabase Edge Function secrets;
- `AJAX_BKASH_MERCHANT_NUMBER` or `AJAX_NAGAD_MERCHANT_NUMBER`;
- bKash provider credentials/callback configuration for production checkout;
- `app_config.payments_enabled = true`.

Explicitly set `AJAX_PAYMENTS_ENABLED=false` in Vercel Production and Preview
and in Supabase Edge Function secrets so the intended state is auditable, even
though missing also defaults off.

## Environment variables for non-payment operation

Never put secret values in this file, Git, chat, screenshots, or tickets.
Set values only in Vercel/Supabase secret managers.

| Variable | Where | Required for core? | If absent/invalid |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel | Yes | App/auth/data access fails. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Vercel | Yes | App/auth/data access fails. |
| `AJAX_PAYMENTS_ENABLED=false` | Vercel + Supabase functions | Yes, explicit off | Missing also off; only exact `true` enables. |
| `NEXT_PUBLIC_SITE_URL` | Vercel | Recommended | Booking/enquiry links may fall back to request host. Set to the canonical HTTPS origin. |
| `NEXT_PUBLIC_APP_URL` | Vercel | Optional | Used as AI provider referer fallback only. |
| `AJAX_SECRET_ENCRYPTION_KEY` | Vercel server only | Required before saving new AI/Google secrets | Dashboard/booking/enquiry still work. Saving BYOK AI/Google secrets returns 503; previously encrypted `v1.` secrets cannot be decrypted, so those integrations fail closed. Must be base64 for exactly 32 random bytes. Back it up in a password manager; losing/rotating it without re-encryption breaks stored secrets. |
| `SUPABASE_SERVICE_ROLE_KEY` | Vercel server only + Supabase functions | Required for WhatsApp webhook and cron/service functions | Core dashboard/booking/enquiry do not need it in the browser. WhatsApp webhook returns 503; cron/service functions cannot run. Never expose as `NEXT_PUBLIC_*`. |
| `GEMINI_API_KEY` / `OPENROUTER_API_KEY` | Vercel server only | Optional platform AI fallback | Mitra AI fails closed unless merchant BYOK is configured. Core booking/enquiry/dashboard remain usable. |
| `GEMINI_MODEL`, `AJAX_AI_MODEL_ALLOWLIST` | Vercel | Optional | Defaults/allowlist behavior applies. |
| `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` | Vercel server only | Required only for WhatsApp webhook | Webhook GET/POST returns 503; no unsigned messages are accepted. Also requires a `merchant_whatsapp_connections.phone_number_id` mapping. |
| `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | Vercel server only | Required only for outbound WhatsApp helper | Outbound WhatsApp fails; inbound webhook is separately gated above. |
| `AJAX_CRON_SECRET` | Supabase functions + scheduler header `x-cron-secret` | Required for cron functions | `send-sms`, `send-reminders`, and `nightly-forecast` return 503. Core app remains usable, but reminders/forecast do not run. |
| `SMS_API_KEY`, `SMS_SENDER_ID`, `SMS_ENDPOINT` | Supabase functions; app provider also reads them | Required only to actually send SMS | SMS function returns 503 and does not mark messages sent. Booking/enquiry still work; queued reminders wait/fail visibly. |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase functions | Platform-provided/required by functions | Functions fail closed. Confirm names in the Supabase project; do not copy service-role values into Vercel client env. |

`process_subscription_transitions()` is service-role only and has no app
caller in this branch. Before relying on automatic expiry/Free refill, wire a
trusted scheduler to call it with service-role credentials, or run it through
an approved Supabase cron job. Entitlement checks already ignore expired paid
rows even if the transition job has not run.

## Exact deployment order

### 0. Freeze and review

1. Confirm Sheikh approves: GitHub branch/PR, Vercel preview, Supabase backup
   and migrations, production promotion, and post-deploy rotations as separate
   steps.
2. Record the current production deployment ID/commit, Supabase project ref,
   migration history, Edge Function versions, and env variable **names** (not
   values).
3. Announce a short maintenance window. Stop manual database edits and payment
   verification during the window. Existing pending subscriptions must remain
   pending/cancelled/rejected; none may be approved.
4. Review the full diff, especially migrations 0021/0022. Confirm no `.env`
   files, credentials, customer exports, or screenshots with secrets are in
   the commit.

### 1. Dump and reconcile live schema

Use Supabase CLI/dashboard or `pg_dump` through a secure connection. Do not
paste a database URL/password into chat or shell history.

Capture at minimum:

- schema-only dump for `public` (tables, columns, constraints, indexes,
  views, functions, triggers, RLS policies, grants);
- `supabase_migrations.schema_migrations` or the project's migration history;
- Edge Function list/versions and scheduled cron jobs;
- row counts for merchants, customers, bookings, conversations, subscriptions,
  plans, invoices, pipeline deals, sms_queue, staff_members;
- existing definitions of admin/app-config functions if present, because they
  were previously missing from repo migrations (live drift).

Reconcile differences before applying anything. In particular, check whether
objects named in 0021/0022 already exist with different columns, function
signatures, policies, grants, or data. `CREATE TABLE IF NOT EXISTS` and
`CREATE OR REPLACE FUNCTION` do not make an incompatible live object safe.

### 2. Backup and restore proof

1. Take a fresh Supabase backup/PITR checkpoint immediately before migration.
2. Also export a schema+data dump to encrypted storage controlled by Sheikh.
3. Verify the backup is listed/restorable. If possible, restore it into a
   disposable Supabase/Postgres project and run migrations 0021 then 0022 there
   first. This is strongly recommended because 0022 has not yet been executed
   against the live schema.
4. Record backup timestamp/identifier and who can authorize restore.

### 3. Read-only preflight

Run the SQL in the next section with a read-only session where possible.
Resolve every blocker manually with Sheikh's approval; do not delete or merge
customer/payment history silently.

Stop if any of these are non-empty/unexpected:

- duplicate normalized subscription TrxIDs;
- more than one pending subscription per merchant;
- unknown plan IDs or negative plan values;
- duplicate invoice numbers per merchant or invalid invoice amounts;
- overlapping non-cancelled bookings for a merchant;
- invalid merchant slugs, negative credits/caps, invalid advance/slot values;
- duplicate pipeline conversation links or external message IDs;
- staff rows with role `owner` that have not been reviewed (0022 converts them
  to `manager`);
- analytics IDs that will be scrubbed;
- live functions/policies/grants that differ from the repo in a way 0022 would
  overwrite.

### 4. Configure env while payment remains off

1. Vercel Preview and Production:
   - set Supabase public URL/anon key;
   - set `AJAX_PAYMENTS_ENABLED=false`;
   - set canonical site URL;
   - set `AJAX_SECRET_ENCRYPTION_KEY` before anyone saves AI/Google secrets;
   - set optional AI/WhatsApp/service-role vars only if those features are in
     scope for launch;
   - do **not** set manual payment numbers or enable payments.
2. Supabase Edge Function secrets:
   - `AJAX_PAYMENTS_ENABLED=false`;
   - `AJAX_CRON_SECRET` if cron is being enabled;
   - SMS vars only if SMS sending is ready;
   - do not configure bKash checkout for this launch.
3. Confirm no secret is prefixed `NEXT_PUBLIC_` except Supabase URL/anon key
   and canonical site/app URLs.

### 5. Build preview from the exact commit

1. Push the approved branch and open a PR (separate approval).
2. Let Vercel create a Preview deployment from the exact commit intended for
   production. Do not promote an older preview after further commits.
3. Preview must initially point to a staging Supabase project with 0021/0022
   applied, if available. If preview points at production Supabase before
   migration, expect Campaigns/public storefront/secret/credit features to
   fail; do not use that as production QA and do not run destructive tests.
4. Run the QA checklist below on staging/preview.

### 6. Production migration window

1. Put production in maintenance mode or otherwise prevent writes during the
   short cutover.
2. Confirm backup/PITR checkpoint completed.
3. Apply migration **0021 first**, in a transaction if the migration tool
   allows it. Check for errors; do not continue on partial failure.
4. Apply migration **0022 second**. It sets payments off in `app_config`,
   revokes old integration keys, moves/hardens secrets, tightens RLS/grants,
   drops broad public views, and installs payment guards.
5. Deploy updated Supabase Edge Functions from the same commit. bKash
   functions must return 503 while payment is off. Cron functions must reject
   missing/wrong `x-cron-secret`.
6. Immediately promote the tested Vercel preview (or deploy the exact same
   commit) to production.
7. Keep payment env off and verify `app_config.payments_enabled=false` through
   an authorized SQL/service-role check. Do not expose `app_config` to anon or
   authenticated users.
8. Run production smoke tests with a designated test merchant. Do not submit a
   real payment, TrxID, checkout, or admin approval.

### 7. Post-deploy security actions

1. Rotate the exposed demo account password and remove/disable demo access if
   it is not needed. Verify the old password no longer works.
2. Each merchant owner must rotate the integration key in Settings and update
   connected chatbot/integration systems. Migration 0022 revokes old keys, so
   integrations will fail until rotated/reconnected.
3. Re-save AI/Google secrets so legacy plaintext values moved to the deny-all
   table are replaced with AES-256-GCM encrypted values. Confirm the app never
   displays full secrets.
4. Review platform admins. No admin is seeded by 0022. If an admin is needed
   later, insert only Sheikh-approved emails through Supabase SQL/service role.
   Self-approval remains blocked.
5. Review Supabase Auth settings, redirect URLs, leaked-password protection,
   MFA for Sheikh/admin accounts, Vercel team access, GitHub repository
   visibility/collaborators, and Edge Function logs.
6. Monitor Vercel/Supabase errors, auth failures, public booking/enquiry
   failures, SMS queue growth, and cron results during the first day.

## Read-only preflight SQL

Run in Supabase SQL editor or `psql` with a read-only role/transaction. These
queries only read. Some columns/tables may not exist yet on the live schema;
an error there is itself drift information to reconcile, not a reason to skip
the check.

```sql
BEGIN TRANSACTION READ ONLY;

-- Migration/object inventory
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;

SELECT routine_name, data_type
FROM information_schema.routines
WHERE routine_schema = 'public'
ORDER BY routine_name;

SELECT schemaname, tablename, policyname, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

SELECT grantee, table_name, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee IN ('anon', 'authenticated', 'service_role')
ORDER BY table_name, grantee, privilege_type;

-- Plans and subscriptions
SELECT * FROM public.plans ORDER BY id;

SELECT id, price_bdt, credits, sms, max_channels
FROM public.plans
WHERE id NOT IN ('free', 'growth', 'business')
   OR price_bdt < 0 OR credits < 0 OR sms < 0 OR max_channels <= 0;

SELECT upper(regexp_replace(trx_id, '[\s-]', '', 'g')) AS normalized_trx_id,
       count(*) AS rows, array_agg(id) AS subscription_ids
FROM public.subscriptions
WHERE trx_id IS NOT NULL AND btrim(trx_id) <> ''
GROUP BY 1
HAVING count(*) > 1;

SELECT merchant_id, count(*) AS pending_rows, array_agg(id) AS subscription_ids
FROM public.subscriptions
WHERE status = 'pending'
GROUP BY merchant_id
HAVING count(*) > 1;

SELECT status, plan_id, verified, count(*)
FROM public.subscriptions
GROUP BY status, plan_id, verified
ORDER BY status, plan_id, verified;

-- Merchant values constrained by 0022
SELECT id, slug, credit_balance, monthly_credit_cap, advance_percent, slot_minutes
FROM public.merchants
WHERE slug !~ '^[a-z0-9][a-z0-9-]{1,80}$'
   OR credit_balance < 0
   OR monthly_credit_cap < 0
   OR advance_percent NOT BETWEEN 0 AND 100
   OR slot_minutes NOT BETWEEN 5 AND 480;

SELECT lower(owner_email) AS owner_email, count(*) AS businesses
FROM public.merchants
GROUP BY 1
HAVING count(*) > 10;

-- Staff roles changed by 0022
SELECT role, count(*) FROM public.staff_members GROUP BY role ORDER BY role;
SELECT id, merchant_id, email, role
FROM public.staff_members
WHERE role NOT IN ('manager', 'receptionist', 'accountant');

-- Invoices constrained by 0022
SELECT merchant_id, invoice_number, count(*) AS rows, array_agg(id) AS invoice_ids
FROM public.invoices
GROUP BY merchant_id, invoice_number
HAVING count(*) > 1;

SELECT id, merchant_id, invoice_number, amount_bdt, paid_bdt
FROM public.invoices
WHERE amount_bdt < 0 OR paid_bdt < 0 OR paid_bdt > amount_bdt;

-- Overlapping bookings blocked by the exclusion constraint
SELECT a.merchant_id, a.id AS booking_a, b.id AS booking_b,
       a.start_at, a.end_at, b.start_at, b.end_at
FROM public.bookings a
JOIN public.bookings b
  ON b.merchant_id = a.merchant_id
 AND b.id > a.id
 AND a.status <> 'cancelled'
 AND b.status <> 'cancelled'
 AND tstzrange(a.start_at, a.end_at) && tstzrange(b.start_at, b.end_at)
ORDER BY a.merchant_id, a.start_at
LIMIT 100;

-- Pipeline links added/backfilled by 0021 (skip only if column truly absent)
-- SELECT conversation_id, count(*) FROM public.pipeline_deals
-- WHERE conversation_id IS NOT NULL
-- GROUP BY conversation_id HAVING count(*) > 1;

-- Analytics IDs scrubbed/validated by 0022; review before migration
SELECT merchant_id, meta_pixel_id, gtm_id
FROM public.merchant_addons
WHERE (meta_pixel_id IS NOT NULL AND meta_pixel_id !~ '^[0-9]{5,30}$')
   OR (gtm_id IS NOT NULL AND gtm_id !~ '^GTM-[A-Z0-9]{4,20}$');

-- Public objects removed/replaced by 0022
SELECT table_name
FROM information_schema.views
WHERE table_schema = 'public'
  AND table_name IN ('public_merchants', 'public_services', 'public_hours', 'public_busy');

ROLLBACK;
```

After migrations, authorized verification queries include:

```sql
SELECT key, value FROM public.app_config WHERE key = 'payments_enabled';
-- Expected: false

SELECT plan_id, status, verified, count(*)
FROM public.subscriptions
GROUP BY plan_id, status, verified
ORDER BY plan_id, status, verified;

SELECT has_function_privilege('anon', 'public.submit_subscription_payment(uuid,text,text,text,text)', 'EXECUTE') AS anon_can_submit,
       has_function_privilege('authenticated', 'public.submit_subscription_payment(uuid,text,text,text,text)', 'EXECUTE') AS authenticated_can_call_rpc;
-- The RPC is callable by authenticated owners by design, but must raise
-- 'payments disabled' while app_config.payments_enabled=false.
```

## Preview and production QA checklist

Use a staging/test merchant and test customer data. Record pass/fail and
deployment/commit IDs.

### Payment-off checks

- [ ] Landing page shows paid plans as information/coming soon; no bKash/Nagad
      ready claim and no “take Growth/Business plan” CTA.
- [ ] Dashboard Free banner says paid plans coming soon; CTA only views plan
      information.
- [ ] Sidebar has no Top-ups (bKash/Nagad) action; it shows plan information
      coming soon.
- [ ] Billing shows Free/Growth/Business information and current plan.
- [ ] Billing shows Bangla and English coming-soon copy when locale is switched.
- [ ] No payment number, sender field, TrxID field, checkout button, upgrade,
      renew, downgrade, cancel-plan, or admin approve/reject action is visible.
- [ ] Forged server-action submissions for payment/plan change/admin verify
      redirect with payments disabled and create no subscription change.
- [ ] Direct authenticated RPC `submit_subscription_payment` raises
      `payments disabled`; schedule/admin approval/bKash RPCs also reject.
- [ ] bKash create-payment and callback Edge Functions return 503 and create no
      payment intent/subscription activation.
- [ ] A pre-existing pending subscription remains pending (or is cancelled by
      owner cleanup) and grants no paid entitlement.
- [ ] Free dashboard, services, booking link, enquiry link, inbox, pipeline,
      invoices, campaigns, QR, settings, and support still load.

### Core and security checks

- [ ] Owner login, staff login/RBAC, onboarding, business switching.
- [ ] Public booking: valid slot succeeds once; overlapping slot is rejected;
      invalid phone/date/service is rejected; coupon validation is scoped.
- [ ] Public enquiry: valid enquiry appears in Inbox and Pipeline once; closed
      enquiry setting is respected; spam/oversized input is rejected.
- [ ] Merchant A cannot read/update Merchant B data through UI, API, or direct
      Supabase REST/RPC with anon/authenticated keys.
- [ ] Staff cannot access billing/settings/AI/Google/integration-key actions
      beyond their role.
- [ ] Integration key is masked; owner rotation returns plaintext once; old
      key fails; new key works only for its merchant.
- [ ] AI/Google secret save fails closed without encryption key and succeeds
      with it; full secret is never returned to the browser.
- [ ] Mitra chat/promo with no platform/BYOK key fails honestly; with a test
      key, credits deduct once and insufficient balance returns 402.
- [ ] WhatsApp webhook without config/signature returns 503/401; valid signed
      test payload maps only through `phone_number_id`.
- [ ] SMS/cron without secret/config returns 503 and does not mark SMS sent;
      with staging config, reminders queue/send once with dedupe.
- [ ] Security headers/CSP present; merchant/API responses are no-store where
      expected; public booking/enquiry still render.
- [ ] Vercel build logs and Supabase logs contain no secret values or customer
      phone/message bodies.

## Rollback

Rollback is not a simple app-only revert after 0022.

- **Before migrations:** redeploy the previous Vercel deployment; no database
  rollback needed.
- **After 0021 only:** old app may mostly work, but Pipeline enquiry backfill
  and campaign table remain. Prefer forward-fix; restore only if data is wrong.
- **After 0022:** do not roll back only the Vercel app. Old code expects broad
  public views/plaintext integration keys/old RLS and can break or reopen
  security holes. Options are:
  1. forward-fix app/migration while payment remains off;
  2. restore the pre-migration Supabase backup/PITR and redeploy the previous
     app/Edge Functions together, accepting loss of writes after the backup;
  3. write a reviewed reverse migration for the specific failure, then QA it
     on staging before production.
- Keep `AJAX_PAYMENTS_ENABLED=false` and DB `payments_enabled=false` during
  any rollback. Rotated demo/integration credentials must not be restored to
  their exposed values.
- If restore is chosen, freeze writes, record the restore point, notify
  affected merchants if bookings/enquiries after backup may be lost, and
  reconcile manually from logs/exports where possible.

## Enabling payment later (separate project)

Payment must not be enabled by flipping one flag alone. Before any future
launch, Sheikh must approve pricing/payment number/provider credentials,
admin verification staffing, refund/downgrade policy, bKash callback domain,
test transactions, reconciliation, support process, and legal/tax handling.
Then set DB and env flags together in staging, run end-to-end payment tests,
and only afterwards repeat in production.
