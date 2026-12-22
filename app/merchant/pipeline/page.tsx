import { createClient } from "@/lib/supabase/server";
import { getActiveMerchant } from "@/lib/merchant-auth";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PipelineClient } from "./pipeline-client";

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

export default async function PipelinePage({ searchParams }: { searchParams: Promise<{ stage?: string }> }) {
  const sp = await searchParams;
  const stageMap: Record<string, "new_enquiry" | "interested" | "quote_booking" | "won"> = {
    "stage-lead": "new_enquiry", "stage-contacted": "interested", "stage-booked": "quote_booking", "stage-won": "won",
  };
  const { supabase, merchant } = await getMerchant();

  const [{ data: dbDeals }, { data: enquiryConversations }] = await Promise.all([
    supabase
      .from("pipeline_deals")
      .select("*")
      .eq("merchant_id", merchant.id)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("conversations")
      .select("id, customer_id, created_at, customers(name, phone)")
      .eq("merchant_id", merchant.id)
      .eq("channel", "web_enquiry")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const stageReverse: Record<string, "new_enquiry" | "interested" | "quote_booking" | "won"> = {
    "stage-lead": "new_enquiry",
    "stage-contacted": "interested",
    "stage-booked": "quote_booking",
    "stage-won": "won",
  };

  const mappedDeals = (dbDeals ?? []).reduce(
    (acc, d) => {
      const key = stageReverse[d.stage] ?? "new_enquiry";
      acc[key].push({
        id: d.id,
        name: d.customer_name,
        phone: d.customer_phone || "",
        service: d.service_name,
        value: Number(d.value_bdt ?? 0),
        time: new Date(d.created_at).toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
        }),
        channel: d.source_tag === "Web enquiry" ? ("Web Form" as const) : ("WhatsApp" as const),
        priority: "hot" as const,
        notes: d.source_tag ? `Source: ${d.source_tag}` : undefined,
      });
      return acc;
    },
    { new_enquiry: [], interested: [], quote_booking: [], won: [] } as Record<
      "new_enquiry" | "interested" | "quote_booking" | "won",
      Array<Record<string, unknown>>
    >
  );

  // Dashboard counts web_enquiry conversations. Until migration 0021 links
  // them in the database, surface unmatched enquiries here as New enquiry so
  // the two screens cannot silently disagree.
  const dealPhones = new Set(
    (dbDeals ?? []).map((d) => String(d.customer_phone || "").replace(/\D/g, "")).filter(Boolean)
  );
  const dealConversationIds = new Set(
    (dbDeals ?? []).map((d) => d.conversation_id).filter(Boolean)
  );
  for (const conversation of enquiryConversations ?? []) {
    if (dealConversationIds.has(conversation.id)) continue;
    const customer = Array.isArray(conversation.customers)
      ? conversation.customers[0]
      : conversation.customers;
    const phone = customer?.phone || "";
    if (phone && dealPhones.has(phone.replace(/\D/g, ""))) continue;
    mappedDeals.new_enquiry.push({
      id: `enquiry-${conversation.id}`,
      name: customer?.name || "Customer",
      phone,
      service: "General enquiry",
      value: 0,
      time: new Date(conversation.created_at).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
      }),
      channel: "Web Form" as const,
      priority: "warm" as const,
      notes: "Source: Web enquiry",
    });
  }

  return (
    <div className="max-w-6xl">
      <PipelineClient initialDealsByStage={mappedDeals} initialStage={sp.stage ? stageMap[sp.stage] : undefined} />
    </div>
  );
}
