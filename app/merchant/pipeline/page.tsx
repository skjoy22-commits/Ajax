import { createClient } from "@/lib/supabase/server";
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
  const { data: merchant } = await supabase
    .from("merchants")
    .select("id, name, slug")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();
  if (!merchant) redirect("/onboarding");
  return { supabase, merchant };
}

export default async function PipelinePage() {
  const { supabase, merchant } = await getMerchant();

  const { data: dbDeals } = await supabase
    .from("pipeline_deals")
    .select("*")
    .eq("merchant_id", merchant.id)
    .order("created_at", { ascending: false })
    .limit(50);

  const stageReverse: Record<string, "new_enquiry" | "interested" | "quote_booking" | "won"> = {
    "stage-lead": "new_enquiry",
    "stage-contacted": "interested",
    "stage-booked": "quote_booking",
    "stage-won": "won",
  };

  const mappedDeals =
    dbDeals && dbDeals.length > 0
      ? dbDeals.reduce(
          (acc, d) => {
            const key = stageReverse[d.stage] ?? "new_enquiry";
            acc[key].push({
              id: d.id,
              name: d.customer_name,
              phone: d.customer_phone || "+880 1700-000000",
              service: d.service_name,
              value: Number(d.value_bdt ?? 0),
              time: new Date(d.created_at).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
              }),
              channel: "WhatsApp" as const,
              priority: "hot" as const,
              notes: d.source_tag ? `Source: ${d.source_tag}` : undefined,
            });
            return acc;
          },
          { new_enquiry: [], interested: [], quote_booking: [], won: [] } as Record<
            "new_enquiry" | "interested" | "quote_booking" | "won",
            Array<Record<string, unknown>>
          >
        )
      : undefined;

  return (
    <div className="max-w-6xl">
      <PipelineClient initialDealsByStage={mappedDeals} />
    </div>
  );
}
