import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getLocale, getDict, t } from "@/lib/i18n";
import { getIndustryLabel, getVerticalLabels, isValidIndustrySelection, resolveIndustry } from "@/lib/vertical";
import { MitraAssistantWidget } from "@/components/mitra-assistant-widget";
import { MerchantSidebar } from "@/components/merchant-sidebar";
import { provisionMerchantForUser } from "@/lib/merchant-provision";
import { arePaymentsEnabled } from "@/lib/subscription";

export default async function MerchantLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection(); // request-time only: Date.now() in merchant pages must never prerender
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");

  const { data: merchants, error: mError } = await supabase
    .from("merchants")
    .select("id, name, slug, business_type, metadata")
    .eq("owner_email", user.email.toLowerCase())
    .order("created_at", { ascending: true });

  if (mError) {
    console.error("MerchantLayout query error:", mError);
  }

  let merchantList: Array<{ id: string; name: string; slug: string; business_type: string; metadata?: Record<string, unknown> | null }> = merchants ?? [];
  if (merchantList.length === 0) {
    const { data: staffRows } = await supabase
      .from("staff_members")
      .select("merchant_id, merchants(id, name, slug, business_type, metadata)")
      .eq("email", user.email.toLowerCase())
      .eq("active", true);

    const staffMerchants = (staffRows ?? [])
      .map((r: Record<string, unknown>) =>
        Array.isArray(r.merchants) ? r.merchants[0] : r.merchants
      )
      .filter(Boolean) as Array<{ id: string; name: string; slug: string; business_type: string; metadata?: Record<string, unknown> | null }>;

    if (staffMerchants.length === 0) {
      const metaName = user.user_metadata?.business_name;
      const metaType = user.user_metadata?.business_type;
      if (typeof metaName === "string" && metaName.trim() && typeof metaType === "string" && isValidIndustrySelection(metaType)) {
        const provisioned = await provisionMerchantForUser(supabase, {
          ownerEmail: user.email,
          businessName: metaName,
          businessType: metaType as string,
        });
        if (provisioned.merchant) {
          merchantList = [provisioned.merchant];
        } else {
          redirect("/onboarding");
        }
      } else {
        redirect("/onboarding");
      }
    } else {
      merchantList = staffMerchants;
    }
  }

  const cookieStore = await cookies();
  const activeMerchantId = cookieStore.get("ajax_active_merchant")?.value;
  const selectedMerchant =
    merchantList.find((m) => m.id === activeMerchantId) || merchantList[0];
  const authBusinessType = typeof user.user_metadata?.business_type === "string" ? user.user_metadata.business_type : null;
  const merchantListResolved = merchantList.map((m) => ({
    ...m,
    business_type: resolveIndustry(m.business_type, "en", { metadata: m.metadata, authBusinessType }).value,
  }));
  const merchant = merchantListResolved.find((m) => m.id === selectedMerchant.id) || merchantListResolved[0];

  // Readiness metrics for Mitra Assistant and Sidebar
  const [
    { count: servicesCount },
    { count: hoursCount },
    { count: contactsCount },
    { data: isPlatformAdmin },
  ] = await Promise.all([
    supabase.from("services").select("id", { count: "exact", head: true }).eq("merchant_id", merchant.id),
    supabase.from("booking_hours").select("merchant_id", { count: "exact", head: true }).eq("merchant_id", merchant.id),
    supabase.from("customers").select("id", { count: "exact", head: true }).eq("merchant_id", merchant.id),
    supabase.rpc("admin_is_admin"),
  ]);

  const locale = await getLocale();
  const dict = getDict(locale);
  // Industry (vertical) profile drives sidebar labels + module visibility
  const verticalLabels = getVerticalLabels(merchant.business_type, locale);

  async function handleSignOut() {
    "use server";
    const sb = await createClient();
    await sb.auth.signOut();
    redirect("/login");
  }

  return (
    <div className="min-h-dvh bg-[#080C0B] text-zinc-100 flex flex-col md:flex-row selection:bg-brass-500/30 selection:text-brass-300 merchant-workspace">
      {/* Left Sidebar */}
      <MerchantSidebar
        currentMerchant={merchant}
        merchants={merchantListResolved}
        brandMark={t(dict, "common.brandMark")}
        dict={dict}
        verticalLabels={verticalLabels}
        servicesCount={servicesCount ?? 0}
        hoursCount={hoursCount ?? 0}
        contactsCount={contactsCount ?? 0}
        paymentsEnabled={arePaymentsEnabled()}
        locale={locale}
        isPlatformAdmin={isPlatformAdmin === true}
        onSignOut={handleSignOut}
      />

      {/* Main Content Area offset by sidebar */}
      <div className="flex-1 flex flex-col md:pl-64 min-w-0 w-full transition-all bg-[#080C0B]">
        {/* Top Header Breadcrumb / Store Bar */}
        <header className="hidden md:flex sticky top-0 z-30 h-14 items-center justify-between border-b border-white/[0.08] bg-[#080C0B]/85 px-6 backdrop-blur-xl">
          <div className="flex min-w-0 items-center gap-3">
            <span className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-zinc-500">{t(dict, "dash.store")}</span>
            <span className="max-w-48 truncate text-sm font-bold text-white tracking-tight lg:max-w-72" title={merchant.name}>{merchant.name}</span>
            <span className="inline-flex max-w-40 shrink truncate items-center rounded-full border border-brass-500/30 bg-brass-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-brass-300 lg:max-w-56" title={getIndustryLabel(merchant.business_type, locale)}>
              {getIndustryLabel(merchant.business_type, locale)}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-400 border border-emerald-500/20">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {t(dict, "dash.live")}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={`/b/${merchant.slug}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3.5 py-1.5 text-xs font-semibold text-zinc-200 hover:text-white hover:bg-white/[0.08] hover:border-brass-500/40 transition-all shadow-xs"
            >
              <span>{verticalLabels.viewBookingLink}</span>
            </a>
          </div>
        </header>

        {/* Content Body */}
        <main className="mx-auto w-full max-w-6xl min-w-0 flex-1 p-4 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:p-6 sm:pb-[calc(7rem+env(safe-area-inset-bottom))] md:p-8 md:pb-28">
          {children}
        </main>
      </div>

      <MitraAssistantWidget
        merchantName={merchant.name}
        verticalLabels={verticalLabels}
        hasServices={(servicesCount ?? 0) > 0}
        hasBookingHours={(hoursCount ?? 0) > 0}
        hasContacts={(contactsCount ?? 0) > 0}
      />
    </div>
  );
}