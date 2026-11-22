import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { authenticateIntegrationRequest } from "@/lib/integrations/chatbot-api/auth";

export async function POST(request: Request) {
  const auth = await authenticateIntegrationRequest(request);
  if (!auth.success) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let bodyJson: { conversation_id?: string; body?: string };
  try {
    bodyJson = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { conversation_id, body } = bodyJson;
  if (!conversation_id || !body?.trim()) {
    return NextResponse.json(
      { error: "Missing conversation_id or body" },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("post_chatbot_reply", {
    p_key: auth.merchant.key,
    p_conv_id: conversation_id,
    p_body: body.trim(),
  });

  if (error || data?.error) {
    const status = data?.status ?? 500;
    return NextResponse.json(
      { error: data?.error ?? error?.message ?? "Failed to post reply" },
      { status }
    );
  }

  return NextResponse.json({
    success: true,
    message_id: data.message_id,
    conversation_id: data.conversation_id,
  });
}
