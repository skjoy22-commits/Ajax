import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { ContentStudioClient } from "./content-studio-client";
import { AiPromoWriter } from "./ai-promo-writer";

async function getMerchant() {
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

export default async function ContentStudioPage() {
  const { supabase, merchant } = await getMerchant();

  const { data: services } = await supabase
    .from("services")
    .select("name")
    .eq("merchant_id", merchant.id)
    .eq("active", true)
    .limit(5);

  const primaryService = services?.[0]?.name || merchant.name;

  return (
    <div className="max-w-5xl">
      <AiPromoWriter defaultService={primaryService} />
      <ContentStudioClient initialSnippets={[]} defaultService={primaryService} />
    </div>
  );
}
