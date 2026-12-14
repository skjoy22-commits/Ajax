import { createClient } from "@/lib/supabase/server";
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
  const { data: merchant } = await supabase
    .from("merchants")
    .select("id, name, slug, business_type")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();
  if (!merchant) redirect("/onboarding");
  return { supabase, merchant };
}

export default async function CampaignsPage() {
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
        initialCoupons={mappedCoupons}
        merchantSlug={merchant.slug}
        bookingPlural={getVerticalLabels(merchant.business_type, await getLocale()).bookingPlural}
      />
    </div>
  );
}
