import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getLocale } from "@/lib/i18n";
import { getVerticalLabels } from "@/lib/vertical";
import { CommentsClient } from "./comments-client";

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

export default async function CommentsPage() {
  const { merchant } = await getMerchant();
  const locale = await getLocale();

  const sampleComments = [
    {
      id: "c1",
      author: "Farhana Yasmin",
      avatar: "FY",
      platform: "Facebook Page",
      platformIcon: "📘",
      post: "Bridal Makeup & Hair Styling Package",
      comment: "শুক্রবার বিকেলে কি স্লট ফাঁকা আছে? বুকিং ফি কত পাঠাতে হবে?",
      sentiment: "High Intent",
      time: "12m ago",
      status: "unread" as const,
      aiReplySuggestion: "আসসালামু আলাইকুম ফারহানা আপু! শুক্রবারে বিকেল ৪টা ও সন্ধ্যা ৬টায় স্লট অ্যাভেইলএবল রয়েছে। বুকিং নিশ্চিত করতে আমাদের বুকিং লিঙ্ক থেকে শিডিউল করতে পারেন।",
    },
    {
      id: "c2",
      author: "Tanvir Ahmed",
      avatar: "TA",
      platform: "Instagram DM",
      platformIcon: "📸",
      post: "Corporate Headshot Photography",
      comment: "Do you provide on-location studio lights for team photos?",
      sentiment: "Question",
      time: "45m ago",
      status: "replied" as const,
      aiReplySuggestion: "Yes Tanvir! We bring our full mobile studio lighting setup for on-location corporate sessions.",
    },
    {
      id: "c3",
      author: "Nabila Karim",
      avatar: "NK",
      platform: "Storefront Review",
      platformIcon: "⭐",
      post: "Express Hair Treatment",
      comment: "Very punctual and polite staff! Loved the result. Will book again.",
      sentiment: "Positive Review",
      time: "2h ago",
      status: "replied" as const,
      aiReplySuggestion: "Thank you so much Nabila! Looking forward to welcoming you back soon.",
    },
  ];

  return (
    <div className="max-w-5xl">
      <CommentsClient
        initialComments={sampleComments}
        bookingWord={getVerticalLabels(merchant.business_type, locale).booking}
      />
    </div>
  );
}
