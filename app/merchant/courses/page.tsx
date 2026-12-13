import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CoursesClient } from "./courses-client";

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

export default async function CoursesPage() {
  await getMerchant();

  const modules = [
    {
      id: "course1",
      title: "Mastering Mitra AI Automation",
      desc: "Learn how to feed custom business knowledge to Mitra AI for automated FAQ answers and WhatsApp booking links.",
      duration: "45 mins",
      lessons: 5,
      completedLessons: 5,
      progress: "100% Completed",
      status: "completed" as const,
    },
    {
      id: "course2",
      title: "Local SEO & Social Selling Playbook",
      desc: "Tactics for getting high-ticket clients via Facebook groups, Instagram DMs, and Google Business profiles in Bangladesh.",
      duration: "1 hr 20 mins",
      lessons: 7,
      completedLessons: 3,
      progress: "3 of 7 lessons",
      status: "in_progress" as const,
    },
    {
      id: "course3",
      title: "Cashflow & bKash / Nagad Reconciliation",
      desc: "Automate advance payment verification, avoid no-shows, and maintain a pristine financial ledger on Ajax.",
      duration: "30 mins",
      lessons: 4,
      completedLessons: 0,
      progress: "Not Started",
      status: "not_started" as const,
    },
  ];

  return (
    <div className="max-w-5xl">
      <CoursesClient initialModules={modules} />
    </div>
  );
}
