import { Card, PageHeader, SetupRequired, Stat, StatusPill } from "@/components/admin/ui";
import { getAdminSnapshot, paymentReadiness } from "@/lib/admin-data";
import { formatDateTime } from "@/lib/admin";
import { socialSetup } from "@/lib/social";
import { createClient } from "@/lib/supabase/server";

export default async function IntegrationsPage() {
  const { snapshot, setupError, paymentsEnabled } = await getAdminSnapshot();
  if (!snapshot) return <><PageHeader eyebrow="Configure" title="Integrations & Jobs" description="Provider ও background job signals।" /><SetupRequired message={setupError!} /></>;
  if (!["owner", "ops"].includes(snapshot.actor.role)) return <><PageHeader eyebrow="Protect" title="Integrations & Jobs" description="এই operational configuration শুধু Owner/Ops দেখতে পারবেন।" /></>;
  const readiness = paymentReadiness(paymentsEnabled, snapshot);
  const smsConfigured = Boolean(process.env.SMS_API_KEY?.trim() && process.env.SMS_ENDPOINT?.trim());
  const whatsappConfigured = Boolean(process.env.WHATSAPP_ACCESS_TOKEN?.trim() && process.env.WHATSAPP_APP_SECRET?.trim() && process.env.WHATSAPP_VERIFY_TOKEN?.trim());
  const social = socialSetup();
  const supabase = await createClient();
  const [{ count: socialConnections }, { count: socialScheduled }, { count: socialFailed }] = await Promise.all([
    supabase.from("social_connections").select("id", { count: "exact", head: true }).eq("status", "connected"),
    supabase.from("social_posts").select("id", { count: "exact", head: true }).eq("status", "scheduled"),
    supabase.from("social_post_targets").select("id", { count: "exact", head: true }).eq("status", "failed"),
  ]);
  const aiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim() || process.env.OPENROUTER_API_KEY?.trim());
  const rows = [
    ["SMS provider", smsConfigured, `${snapshot.usage.sms_sent_30d} sent / ${snapshot.usage.sms_failed_30d} failed in 30d`],
    ["WhatsApp", whatsappConfigured, `${snapshot.health.whatsapp_connections || 0} merchant connection(s) recorded`],
    ["Platform AI", aiConfigured, `${snapshot.usage.ai_events_30d} AI events in 30d; merchant BYOK আলাদা`],
    ["Manual bKash/Nagad", readiness.manualNumberConfigured, "Number কখনো Admin UI-তে দেখানো হয় না"],
    ["bKash checkout", readiness.bkashCheckoutConfigured, "Credentials configured কিনা শুধু boolean signal"],
    ["Cron secret", readiness.cronSecretConfigured, "Edge Function last-run status safely queryable নয়; unknown ধরা হয়েছে"],
    ["Meta (Facebook + Instagram)", social.meta, `${socialConnections ?? 0} connected account(s); app review আলাদা gate`],
    ["LinkedIn", social.linkedin, "Organization posting partner approval আলাদা gate"],
    ["Social scheduler", social.scheduler, `${socialScheduled ?? 0} scheduled post(s), ${socialFailed ?? 0} failed target(s)`],
  ] as const;
  return (
    <>
      <PageHeader eyebrow="Configure" title="Integrations & Jobs" description="Secret value না দেখিয়ে শুধু configured/not-configured signal ও database থেকে পাওয়া job/queue অবস্থা। Cron last-run সরাসরি যাচাই করা যায় না বলে fake healthy দেখানো হয় না।" />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="SMS pending/sending" value={snapshot.usage.sms_pending} detail="Queue-তে অপেক্ষমাণ" />
        <Stat label="SMS failed total" value={Number(snapshot.health.sms_failed || 0)} detail="Database queue records" />
        <Stat label="Last SMS sent" value={formatDateTime(String(snapshot.health.latest_sms_sent_at || ""))} detail="Asia/Dhaka time" />
      </div>
      <Card className="mt-6 overflow-hidden"><div className="divide-y divide-white/[0.06]">
        {rows.map(([label, configured, detail]) => (
          <div key={label} className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div><p className="font-bold text-white">{label}</p><p className="mt-1 text-sm text-zinc-500">{detail}</p></div>
            <StatusPill value={configured ? "enabled" : "pending"} />
          </div>
        ))}
      </div></Card>
    </>
  );
}
