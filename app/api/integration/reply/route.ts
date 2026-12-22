import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { authenticateIntegrationRequest } from "@/lib/integrations/chatbot-api/auth";
import { cleanString, isUuid } from "@/lib/api-validation";

export async function POST(request: Request) {
  const auth = await authenticateIntegrationRequest(request);
  if (!auth.success) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  const conversationId = body.conversation_id;
  const text = cleanString(body.body, 4000);
  if (!isUuid(conversationId) || !text) {
    return NextResponse.json({ error: "Missing or invalid conversation_id/body" }, { status: 400 });
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("post_chatbot_reply", {
    p_key: auth.merchant.key,
    p_conv_id: conversationId,
    p_body: text,
  });
  if (error || data?.error) {
    return NextResponse.json({ error: data?.error ?? "Failed to post reply" }, { status: data?.status ?? 500 });
  }
  return NextResponse.json({ success: true, message_id: data.message_id, conversation_id: data.conversation_id });
}
