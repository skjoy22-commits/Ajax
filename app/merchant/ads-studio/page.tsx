import { createClient } from "@/lib/supabase/server";
import { getActiveMerchant } from "@/lib/merchant-auth";
import { redirect } from "next/navigation";
import { AdsStudioClient } from "./ads-studio-client";

async function getMerchant() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");
  const merchant = await getActiveMerchant(supabase, user.email.toLowerCase());
  if (!merchant) redirect("/onboarding");
  return { supabase, merchant };
}

export default async function AdsStudioPage() {
  const { merchant } = await getMerchant();

  const sampleAdCampaigns: never[] = [];

  return (
    <div className="max-w-5xl">
      <AdsStudioClient initialAds={sampleAdCampaigns} merchantSlug={merchant.slug} />
    </div>
  );
}
