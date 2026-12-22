import { createClient } from "@/lib/supabase/server";
import { getActiveMerchant } from "@/lib/merchant-auth";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getLocale } from "@/lib/i18n";
import { getVerticalLabels } from "@/lib/vertical";
import { CampaignsClient } from "./campaigns-client";

async function getMerchant() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");
  const merchant = await getActiveMerchant(supabase, user.email.toLowerCase());
  if (!merchant) redirect("/onboarding");
  return { supabase, merchant };
}

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const sp = await searchParams;
  const { supabase, merchant } = await getMerchant();

  let dbCoupons: Array<{
    id: string;
    code: string;
    discount_percent: number;
    active: boolean;
    uses_count: number;
  }> = [];

  try {
    const { data } = await supabase
      .from("coupons")
      .select("id, code, discount_percent, active, uses_count")
      .eq("merchant_id", merchant.id)
      .order("created_at", { ascending: false });
    if (data && data.length > 0) dbCoupons = data;
  } catch {
    // fallback when migration not yet applied
  }

  const { data: dbCampaigns, error: campaignsError } = await supabase
    .from("marketing_campaigns")
    .select("id, name, channel, budget_bdt, status, clicks, bookings, reach_text")
    .eq("merchant_id", merchant.id)
    .order("created_at", { ascending: false });

  const mappedCampaigns = (dbCampaigns ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    channel: c.channel,
    reach: c.reach_text || "Pending launch",
    clicks: c.clicks ?? 0,
    bookings: c.bookings ?? 0,
    budget: `৳ ${Number(c.budget_bdt ?? 0).toLocaleString()}`,
    status: (c.status === "active"
      ? "Active"
      : c.status === "completed"
        ? "Completed"
        : "Scheduled") as "Active" | "Scheduled" | "Completed",
  }));

  const mappedCoupons =
    dbCoupons.length > 0
      ? dbCoupons.map((c) => ({
          id: c.id,
          code: c.code,
          discount: `${c.discount_percent}% OFF`,
          type: "percentage" as const,
          validUntil: "31 Dec 2026",
          usedCount: c.uses_count ?? 0,
          maxUses: 100,
          minSpend: 0,
          status: (c.active ? "Active" : "Paused") as "Active" | "Paused",
        }))
      : [];

  return (
    <div className="max-w-5xl">
      <CampaignsClient
        initialCampaigns={mappedCampaigns}
        campaignsPersistenceReady={!campaignsError}
        initialCoupons={mappedCoupons}
        merchantSlug={merchant.slug}
        bookingPlural={getVerticalLabels(merchant.business_type, await getLocale()).bookingPlural}
        initialTab={sp.tab === "coupons" ? "coupons" : "campaigns"}
      />
    </div>
  );
}
