import { createClient } from "@/lib/supabase/server";
import { getActiveMerchant } from "@/lib/merchant-auth";
import { redirect } from "next/navigation";
import { ContentStudioClient } from "./content-studio-client";
import { AiPromoWriter } from "./ai-promo-writer";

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

  return (
    <div className="max-w-5xl">
      <div className="mb-4 rounded-2xl border border-brass-500/35 bg-brass-500/10 p-4 text-sm text-brass-100">
        Facebook, Instagram ও LinkedIn-এ সরাসরি পোস্ট করতে <a className="font-black underline" href="/merchant/social">Social &amp; Content Calendar</a> ব্যবহার করুন।
      </div>
      <AiPromoWriter defaultService={primaryService} />
      <ContentStudioClient initialSnippets={[]} defaultService={primaryService} />
    </div>
  );
}
