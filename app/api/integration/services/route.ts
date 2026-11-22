import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { authenticateIntegrationRequest } from "@/lib/integrations/chatbot-api/auth";

export async function GET(request: Request) {
  const auth = await authenticateIntegrationRequest(request);
  if (!auth.success) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const conversationId = searchParams.get("conversation_id");

  const supabase = await createClient();

  // কনসেন্ট গার্ড: conversation_id দিলে consent_at থাকা বাধ্যতামূলক
  if (conversationId) {
    const { data: consentCheck } = await supabase.rpc(
      "check_conversation_consent",
      {
        p_key: auth.merchant.key,
        p_conv_id: conversationId,
      }
    );
    if (consentCheck?.error) {
      return NextResponse.json(
        { error: "AI processing consent required for this conversation" },
        { status: consentCheck.status || 403 }
      );
    }
  }

  const { data: services, error } = await supabase
    .from("public_services")
    .select("id, name, price_mode, price_min, price_max, duration_min, active")
    .eq("merchant_id", auth.merchant.id)
    .eq("active", true);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    merchant_id: auth.merchant.id,
    merchant_name: auth.merchant.name,
    services: services ?? [],
  });
}
