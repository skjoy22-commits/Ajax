import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { MediaClient } from "./media-client";

async function getMerchant() {
  await connection();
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

export default async function MediaPage() {
  await getMerchant();

  const sampleMedia = [
    {
      id: "m1",
      title: "Hero Storefront Banner",
      type: "image",
      size: "1.2 MB",
      date: "Nov 2026",
      tag: "Banner",
    },
    {
      id: "m2",
      title: "Service Portfolio - Styling",
      type: "image",
      size: "850 KB",
      date: "Nov 2026",
      tag: "Services",
    },
    {
      id: "m3",
      title: "Promotional Flyer (Social)",
      type: "image",
      size: "2.1 MB",
      date: "Nov 2026",
      tag: "Social",
    },
  ];

  return (
    <div className="max-w-5xl">
      <MediaClient initialMedia={sampleMedia} />
    </div>
  );
}
