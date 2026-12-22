import { createClient } from "@/lib/supabase/server";
import { getActiveMerchant } from "@/lib/merchant-auth";
import { redirect } from "next/navigation";
import { ContentStudioClient } from "./content-studio-client";
import { AiPromoWriter } from "./ai-promo-writer";
import { socialSetup } from "@/lib/social";
import { SocialSetupBanner } from "@/components/social-setup-banner";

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

export default async function ContentStudioPage() {
  const { supabase, merchant } = await getMerchant();

  const { data: services } = await supabase
    .from("services")
    .select("name")
    .eq("merchant_id", merchant.id)
    .eq("active", true)
    .limit(5);

  const primaryService = services?.[0]?.name || merchant.name;
  const setup = socialSetup();
  const socialReady = setup.meta && setup.linkedin && setup.encryption && setup.scheduler;

  return (
    <div className="max-w-5xl">
      <SocialSetupBanner socialReady={socialReady} />
      <AiPromoWriter defaultService={primaryService} />
      <ContentStudioClient initialSnippets={[]} defaultService={primaryService} />
    </div>
  );
}
