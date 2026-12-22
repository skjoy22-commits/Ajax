# Ajax Platform Admin v1 runbook

Status: implemented locally on top of the uncommitted Phase 1/2/payment-off tree.
Not pushed, not deployed, and migration 0023 has not been applied live.
Payment remains OFF.

## What is included

- Protected `/admin` routes for platform admins only.
- Action Center, Subscription Orders, Merchants, Merchant 360, Support,
  Activation, Subscriptions, Invoices & Ledger, Revenue Pipeline,
  Usage & Credits, Plans & Entitlements, Feature Flags,
  Integrations & Jobs, System Health, Audit Log, Admin Team & Security,
  and Settings.
- Ctrl/Cmd+K search over sections, merchants, orders, and tickets.
- RBAC roles: owner, ops, support, viewer.
- Audited order PII reveal and rejection, support updates, merchant notes/tags/suspension,
  feature-flag saves, plan edits, and admin-team edits.
- Merchant support page displays non-internal admin replies.

## Safety limits in v1

- Order approval/activation is blocked while either payment gate is OFF.
- Self-approval remains blocked in the database.
- Feature flags are database-backed but labelled not wired until each flag is
  enforced in product code.
- View-as/impersonation is disabled until a read-only, time-boxed,
  reason-required backend policy exists.
- MFA/session status is shown as unknown because the Admin RPC cannot verify
  Supabase Auth MFA/session state.
- Revenue shows verified collected and pending intent only; no fake
  MRR/ARR/LTV while payment is off.

## Live deployment sequence (requires Sheikh approval)

1. Reconcile local uncommitted Phase 1/2/payment-off changes with remote branch
   `astro/ajax-phase1-fixes` and draft PR #1. Do not commit the manual backup
   SQL or sync metadata.
2. Take a fresh Supabase backup and run read-only preflight.
3. Dry-run `supabase/migrations/0023_platform_admin.sql` in a rolled-back
   transaction against live schema.
4. Apply migration 0023 only after dry-run passes.
5. Verify `payments_enabled=false`, platform admin count/role, RLS/deny-all
   policies on new tables, and that non-admin RPC calls fail.
6. Deploy the app to Vercel Preview with `AJAX_PAYMENTS_ENABLED=false`.
7. QA as platform admin and as a non-admin merchant:
   - `/admin` redirect/denial for unauthenticated and non-admin users
   - Action Center counts against database aggregates
   - order detail risk checks; approval disabled; reject reason required
   - merchant notes/tags/suspend/reactivate audit entries
   - support reply visible to merchant; internal note not visible
   - plan/team typed confirmation and lockout protections
   - mobile navigation and Ctrl/Cmd+K palette
   - role matrix: owner/ops/support/viewer/non-admin against every Admin RPC,
     including legacy admin_pending_list/admin_set_verification
   - merchant cannot update/delete support tickets or forge admin fields
   - admin audit entries are not readable through merchant audit_log RLS
   - platform_admins rows are bound to confirmed auth users; demote any
     pre-existing non-owner before adding lower roles
8. Promote to production only after Sheikh approves Preview QA.
9. Re-check payment OFF in app env, database config, Billing UI, and bKash
   callback behaviour.

## Rollback notes

- App rollback: redeploy previous production deployment.
- Database rollback is not a simple drop: new tables contain admin notes,
  support replies, feature flags, and suspension state. Export them first.
- Dropping Admin RPCs/functions does not change merchant/subscription data,
  but the Admin UI will show the setup-required state.
