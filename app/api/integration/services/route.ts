import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { authenticateIntegrationRequest } from "@/lib/integrations/chatbot-api/auth";
import { isUuid } from "@/lib/api-validation";

export async function GET(request: Request) {
  const auth = await authenticateIntegrationRequest(request);
  if (!auth.success) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const conversationId = new URL(request.url).searchParams.get("conversation_id");
  const supabase = await createClient();
  if (conversationId) {
    if (!isUuid(conversationId)) return NextResponse.json({ error: "Invalid conversation_id" }, { status: 400 });
    const { data: consentCheck } = await supabase.rpc("check_conversation_consent", {
      p_key: auth.merchant.key,
      p_conv_id: conversationId,
    });
    if (consentCheck?.error) {
      return NextResponse.json({ error: "AI processing consent required" }, { status: consentCheck.status || 403 });
    }
  }
  const { data, error } = await supabase.rpc("get_integration_services", { p_key: auth.merchant.key });
  if (error || data?.error) return NextResponse.json({ error: "Could not load services" }, { status: data?.status || 500 });
  return NextResponse.json(
    { merchant_id: auth.merchant.id, merchant_name: auth.merchant.name, services: data.services ?? [] },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}
