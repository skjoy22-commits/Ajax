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

  const { data: hours } = await supabase
    .from("public_hours")
    .select("weekday, start_time, end_time")
    .eq("merchant_id", auth.merchant.id);

  return NextResponse.json({
    merchant_id: auth.merchant.id,
    advance_percent: auth.merchant.advance_percent,
    cancel_policy: auth.merchant.cancel_policy,
    slot_minutes: auth.merchant.slot_minutes,
    booking_hours: hours ?? [],
  });
}
