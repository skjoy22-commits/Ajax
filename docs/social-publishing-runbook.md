# Ajax Social Publishing Runbook

Facebook Page, Instagram professional and LinkedIn publishing from
`/merchant/social` (also `/merchant/content-calendar`).

Payment remains independent: `AJAX_PAYMENTS_ENABLED=false` does not block
social drafts/calendar. Connected-account limits use the merchant's current
verified plan `max_channels` (Free/Growth/Business from the plans table).

## What is live in code

- Social Connections cards for Facebook, Instagram and LinkedIn.
- OAuth start/callback with single-use hashed state bound to merchant + actor.
- Account selection after OAuth (pending accounts expire in 30 minutes).
- Tokens encrypted with AES-256-GCM (`AJAX_SECRET_ENCRYPTION_KEY`) and stored
  only in deny-all tables. Tokens never reach the browser or logs.
- Content calendar: month/week/list, draft/edit/duplicate/delete, caption +
  per-platform variants, hashtags, link, media upload, account selection,
  preview, approval flag, publish now, schedule (Asia/Dhaka), cancel, retry,
  history and provider errors.
- Publishing adapters: Facebook Page feed/photo/multi-photo/video, Instagram
  photo/Reel/carousel container publishing, LinkedIn text/link/image/video/
  document/multi-image posts.
- Scheduler: Supabase pg_cron every 5 minutes calls
  `https://www.socialpark.site/api/cron/social-publish` with
  `Authorization: Bearer $CRON_SECRET` read from Supabase Vault
  (`ajax_social_cron_secret`). Vercel Hobby does not allow 5-minute
  Vercel Cron, so `vercel.json` intentionally has no cron entry. Claims are atomic with leases;
  transient failures retry with backoff; unknown outcomes are not blindly
  retried (duplicate-post protection) and need manual retry after checking
  the account.
- Homepage and Admin show real connection/scheduled/failed counts and
  configured/not-configured booleans only.

## Environment variables (Vercel, server-only)

Never paste secret values into chat, GitHub or client code. Enter them in
Vercel Project Settings → Environment Variables (Production + Preview), or
through the secure credential flow.

```text
META_APP_ID=
META_APP_SECRET=
META_GRAPH_API_VERSION=v26.0
META_FB_LOGIN_CONFIG_ID=        # Facebook Login for Business configuration
META_IG_UNIFIED_CONFIG_ID=      # if separate Unified Login configuration
LINKEDIN_CLIENT_ID=
LINKEDIN_CLIENT_SECRET=
LINKEDIN_API_VERSION=202610
LINKEDIN_ORGANIZATION_ACCESS=false
LINKEDIN_ORG_CLIENT_ID=         # separate Community Management app, after approval
LINKEDIN_ORG_CLIENT_SECRET=
CRON_SECRET=                    # 32+ random chars; hash stored in DB config
AJAX_SECRET_ENCRYPTION_KEY=      # already configured; do not rotate casually
NEXT_PUBLIC_SITE_URL=https://www.socialpark.site
```

`CRON_SECRET` must match the SHA-256 hash in `social_scheduler_config`.
Generate it once, set it in Vercel, store its SHA-256 hash in
`social_scheduler_config`, and store the value only in Supabase Vault for
the pg_cron job. Never put the value in GitHub, chat, or cron SQL text.

## Exact redirect / callback URLs

Register byte-identical URLs. Canonical host is `www` only.

```text
Meta OAuth redirect:
https://www.socialpark.site/api/social/oauth/meta/callback

LinkedIn OAuth redirect:
https://www.socialpark.site/api/social/oauth/linkedin/callback

Meta deauthorize callback:
https://www.socialpark.site/api/social/deauthorize

Meta data deletion callback:
https://www.socialpark.site/api/social/data-deletion

Privacy policy:
https://www.socialpark.site/privacy

Data deletion instructions:
https://www.socialpark.site/data-deletion
```

## Meta app setup (Facebook + Instagram)

1. Meta for Developers → create a **Business** app owned by the YounkerIT /
   Ajax business portfolio. Use cases: Page management + Instagram content.
2. Add Facebook Login for Business. Create a minimal configuration with:
   `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`,
   `instagram_basic`, `instagram_content_publish`, and `business_management`
   only if the configuration requires it. Add `publish_video` only if Meta
   requires it for Page video in review.
3. Register the Meta redirect, deauthorize, data-deletion and privacy URLs
   above. Put the configuration ID in `META_FB_LOGIN_CONFIG_ID`
   (or `META_IG_UNIFIED_CONFIG_ID` for a separate Unified configuration).
4. Instagram accounts must be Business/Creator. In the Facebook Login flow
   they are discovered through the linked Facebook Page.
5. Complete **Business Verification** with exact legal business name/address
   documents, then **App Review** for Advanced Access to each publishing
   permission. Provide screencasts showing: merchant connects Page/Instagram
   in Ajax, selects the account, creates/schedules a post, and the post
   appears on the Page/Instagram. Make successful test API calls for every
   requested permission before submitting.
6. Switch the app to **Live** only after approval. Until then, only app
   admins/developers/testers can connect, and the Ajax UI must not be sold as
   generally available publishing.

## LinkedIn app setup

1. LinkedIn Developer Portal → create the member app, verify the Company
   Page, add **Sign In with LinkedIn using OpenID Connect** and
   **Share on LinkedIn** (`openid profile w_member_social`). These are
   self-serve for member-profile posting.
2. Register the LinkedIn redirect URL above. Put credentials in
   `LINKEDIN_CLIENT_ID` / `LINKEDIN_CLIENT_SECRET`.
3. Company Page posting needs a **separate** app requesting
   **Community Management API** (`w_organization_social`,
   `r_organization_social`, organization admin scope). It requires LinkedIn
   vetting: Development Tier first, then Standard Tier with screencast and
   test credentials. Only after approval set
   `LINKEDIN_ORGANIZATION_ACCESS=true` and the `LINKEDIN_ORG_*` credentials.
4. Member tokens normally last about 60 days without programmatic refresh for
   self-serve apps. Ajax shows expiry and asks the merchant to reconnect.

## Activation checklist

1. Set env vars in Vercel Production and redeploy.
2. Confirm Admin → Integrations shows Meta/LinkedIn/Social scheduler enabled.
3. Connect a test Facebook Page + linked Instagram professional account.
4. Select accounts in Ajax, publish a test photo post now, verify on both.
5. Schedule a post 10 minutes ahead, verify scheduler publishes it.
6. Connect LinkedIn, publish a test member post, verify.
7. Only after Meta Advanced Access + Live mode: announce Facebook/Instagram
   publishing to subscribers. Only after LinkedIn Standard Tier: announce
   Company Page posting.

## Security notes

- OAuth state is random, hashed, single-use, 10-minute expiry, bound to
  merchant and actor email.
- Disconnect is local only: Ajax deletes its encrypted token and cancels
  queued targets. It never revokes the whole provider app permission (that
  could break other merchants sharing a provider user); the account owner
  removes Ajax in the platform settings to revoke permission.
- Uploaded media lives in the public `social-media` bucket under
  merchant-scoped random paths because providers fetch media by URL. Do not
  upload sensitive files. There is no listing policy: the bucket is public
  for direct file fetch only, owners/managers can list only their own
  merchant folder, and external media URLs are rejected (server re-reads
  storage metadata and sniffs magic bytes; publish re-validates the exact
  own-bucket URL).
- Privileged RPCs (claim/complete/heartbeat/token update/stage/get-secret/
  delete-provider/cleanup) require `CRON_SECRET`, passed only by server
  routes. Authenticated direct RPC cannot claim, complete, or forge
  published/approved state; completion requires attempt + lease token.
  Claims are one target at a time in the scheduler (max 3 per run, 15-minute
  lease with heartbeat). Provider create-endpoint 5xx is outcome-unknown and
  never auto-retried; partial posts retry only failed targets, preserving
  published targets and attempt history.
- Manager-created/edited/duplicated posts are approval-pending until the
  owner approves (enforced in the database, not just the UI).
- `AJAX_SECRET_ENCRYPTION_KEY` must be canonical base64 for exactly 32 bytes;
  an invalid key shows setup-pending and disables connecting.
- LinkedIn video uses initializeUpload with `fileSizeBytes`, chunked PUTs
  with ETags, finalizeUpload, and processing poll; MP4 only.
- Provider errors are humanized; raw provider payloads and tokens are not
  stored in post history.
