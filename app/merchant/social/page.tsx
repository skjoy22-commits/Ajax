import { requireMerchantAccess } from "@/lib/merchant-auth";
import { getLocale } from "@/lib/i18n";
import { socialSetup } from "@/lib/social";
import { deriveEntitlement } from "@/lib/subscription";
import { SocialClient, type PostRow } from "./social-client";


export default async function SocialPage({
  searchParams,
}: {
  searchParams: Promise<{ pending?: string; setup?: string; error?: string }>;
}) {
  const { supabase, merchant, role } = await requireMerchantAccess("social");
  const params = await searchParams;
  const locale = await getLocale();
  const [{ data: connections }, { data: pending }, { data: posts }, { data: plans }, { data: subscriptions }, { data: isPlatformAdmin }] =
    await Promise.all([
      supabase.from("social_connections")
        .select("id,platform,display_name,username,avatar_url,status,scopes,token_expires_at,last_sync_at,last_error_message,account_type")
        .eq("merchant_id", merchant.id).neq("status", "revoked").order("created_at"),
      supabase.rpc("social_list_pending_accounts", { p_merchant_id: merchant.id }),
      supabase.from("social_posts").select("*").eq("merchant_id", merchant.id)
        .order("scheduled_at", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }).limit(200),
      supabase.from("plans").select("id,price_bdt,credits,sms,max_channels"),
      supabase.from("subscriptions").select("plan_id,status,verified,expires_at,submitted_at,started_at")
        .eq("merchant_id", merchant.id),
      supabase.rpc("admin_is_admin"),
    ]);
  const postIds = (posts ?? []).map((p) => p.id);
  const [{ data: assets }, { data: targets }, { data: variants }] = postIds.length
    ? await Promise.all([
        supabase.from("social_post_assets").select("*").in("post_id", postIds).order("sort_order"),
        supabase.from("social_post_targets").select("*").in("post_id", postIds),
        supabase.from("social_post_variants").select("*").in("post_id", postIds),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }];
  const postRows: PostRow[] = (posts ?? []).map((post) => ({
    ...post,
    assets: (assets ?? []).filter((a) => a.post_id === post.id),
    targets: (targets ?? []).filter((t) => t.post_id === post.id),
    variants: Object.fromEntries(
      (variants ?? []).filter((v) => v.post_id === post.id && v.caption).map((v) => [v.platform, v.caption])
    ),
  }));
  const entitlement = deriveEntitlement(plans ?? [], subscriptions ?? []);
  const notice = params.pending
    ? (locale === "bn" ? "অ্যাকাউন্ট পাওয়া গেছে—নিচে থেকে কোনটি সংযুক্ত করবেন বেছে নিন।" : "Accounts found — choose which to connect below.")
    : params.setup
      ? (locale === "bn" ? "এই প্ল্যাটফর্মের Ajax অ্যাপ সেটআপ এখনো বাকি।" : "Ajax platform app setup is still pending for this platform.")
      : params.error
        ? decodeURIComponent(params.error)
        : null;
  return (
    <SocialClient
      merchantId={merchant.id}
      businessName={merchant.name}
      role={role}
      locale={locale}
      setup={socialSetup()}
      connections={connections ?? []}
      pending={(pending ?? []) as never[]}
      posts={postRows}
      planLabel={entitlement.planId === "free" ? "Free plan" : `${entitlement.planId[0].toUpperCase()}${entitlement.planId.slice(1)} plan`}
      channelLimit={entitlement.maxChannels}
      notice={notice}
      isPlatformAdmin={isPlatformAdmin === true}
    />
  );
}
