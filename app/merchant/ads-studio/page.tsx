import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { AdsStudioClient } from "./ads-studio-client";

async function getMerchant() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");
  const { data: merchant } = await supabase
    .from("merchants")
    .select("id, name, slug")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();
  if (!merchant) redirect("/onboarding");
  return { supabase, merchant };
}

export default async function AdsStudioPage() {
  const { merchant } = await getMerchant();

  const sampleAdCampaigns = [
    {
      id: "ad1",
      name: "Weekend Special Booking Promo",
      platform: "Meta (Facebook & Instagram)",
      status: "Active" as const,
      budget: "৳ 2,500 / week",
      clicks: 432,
      leads: 38,
      cpa: "৳ 65.70",
      headline: "Professional Salon & Spa at your doorstep in Dhaka",
      body: "বুক করুন সহজে — কোনো অগ্রিম ঝামেলা ছাড়াই! আমাদের প্রিমিয়াম প্যাকেজে পাচ্ছেন ২০% ছাড়। আজই আপনার স্লট রিজার্ভ করুন।",
      cta: "Book on WhatsApp",
    },
    {
      id: "ad2",
      name: "Corporate Headshots & Photography",
      platform: "Google Search & Local",
      status: "Paused" as const,
      budget: "৳ 5,000 / month",
      clicks: 810,
      leads: 42,
      cpa: "৳ 119.00",
      headline: "Fast & High Quality Studio Photography in Banani",
      body: "High-resolution corporate headshots with 24-hour turnaround. Trusted by top tech founders.",
      cta: "View Availability",
    },
  ];

  return (
    <div className="max-w-5xl">
      <AdsStudioClient initialAds={sampleAdCampaigns} merchantSlug={merchant.slug} />
    </div>
  );
}
