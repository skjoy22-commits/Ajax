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
            <div><p className="font-bold text-white">{label}</p><p className="mt-1 text-sm leading-relaxed text-zinc-300">{detail}</p></div>
            <StatusPill value={configured ? "enabled" : "pending"} />
          </div>
        ))}
      </div></Card>

      {(!social.meta || !social.linkedin || !social.scheduler) ? (
        <Card className="mt-6 border-amber-300/50 bg-[#2b2110] p-5 text-[#fff8e1] sm:p-6">
          <p className="text-xs font-black uppercase tracking-[0.16em] text-amber-200">Social Connect activation</p>
          <h2 className="mt-2 text-xl font-black text-white">Merchant Connect বোতাম চালু করতে admin-এর পরের ধাপ</h2>
          <p className="mt-2 max-w-4xl text-sm leading-relaxed text-amber-50">
            Merchant-কে কোনো password, app secret বা token দিতে হবে না। নিচের platform-level setup শেষ করে credential শুধু Vercel/secure environment-এ বসালে Social পেজের সংশ্লিষ্ট Connect বোতাম চালু হবে। Secret value এই Admin পেজে দেখানো হয় না।
          </p>
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-white/20 bg-black/25 p-4">
              <h3 className="font-black text-white">Facebook + Instagram (Meta)</h3>
              <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-zinc-100">
                <li>Ajax/YounkerIT business portfolio-র অধীনে Meta Business app তৈরি করুন এবং Facebook Login for Business যোগ করুন।</li>
                <li>OAuth callback: <code className="break-all text-amber-100">https://www.socialpark.site/api/social/oauth/meta/callback</code></li>
                <li>Deauthorize: <code className="break-all text-amber-100">https://www.socialpark.site/api/social/deauthorize</code>; data deletion: <code className="break-all text-amber-100">https://www.socialpark.site/api/social/data-deletion</code></li>
                <li>Privacy ও data-deletion page দিয়ে Business Verification এবং প্রয়োজনীয় permission-এর App Review শেষ করুন।</li>
                <li>App credential/configuration Vercel Production environment-এ secureভাবে বসিয়ে redeploy করুন; তারপর test Page ও linked Instagram professional account দিয়ে immediate এবং scheduled post যাচাই করুন।</li>
              </ol>
            </section>
            <section className="rounded-2xl border border-white/20 bg-black/25 p-4">
              <h3 className="font-black text-white">LinkedIn</h3>
              <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-zinc-100">
                <li>LinkedIn member app-এ Sign In with LinkedIn using OpenID Connect এবং Share on LinkedIn যোগ করুন।</li>
                <li>Redirect URL: <code className="break-all text-amber-100">https://www.socialpark.site/api/social/oauth/linkedin/callback</code></li>
                <li>Client credential Vercel Production environment-এ secureভাবে বসিয়ে redeploy করুন; member profile test post যাচাই করুন।</li>
                <li>Company Page posting-এর জন্য আলাদা Community Management API approval লাগবে; approval ছাড়া organization access চালু করবেন না।</li>
              </ol>
            </section>
          </div>
          <p className="mt-4 text-sm font-semibold leading-relaxed text-amber-50">
            বর্তমান অবস্থা: Meta {social.meta ? "configured" : "pending"} · LinkedIn {social.linkedin ? "configured" : "pending"} · Scheduler {social.scheduler ? "configured" : "pending"}।
          </p>
        </Card>
      ) : null}
    </>
  );
}
