import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { authenticateIntegrationRequest } from "@/lib/integrations/chatbot-api/auth";

export async function POST(request: Request) {
  const auth = await authenticateIntegrationRequest(request);
  if (!auth.success) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let bodyJson: {
    model?: string;
    tokens_in?: number;
    tokens_out?: number;
    credits?: number;
    latency_ms?: number;
    action?: string;
    conversation_id?: string;
  };
  try {
    bodyJson = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const {
    model,
    tokens_in,
    tokens_out,
    credits,
    latency_ms,
    action,
    conversation_id,
  } = bodyJson;

  if (!model || credits === undefined) {
    return NextResponse.json(
      { error: "Missing required fields: model, credits" },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("post_chatbot_receipt", {
    p_key: auth.merchant.key,
    p_model: model,
    p_tokens_in: Number(tokens_in || 0),
    p_tokens_out: Number(tokens_out || 0),
    p_credits: Number(credits || 0),
    p_latency_ms: Number(latency_ms || 0),
    p_action: action ?? null,
    p_conv_id: conversation_id ?? null,
  });

  if (error || data?.error) {
    const status = data?.status ?? 500;
    return NextResponse.json(
      { error: data?.error ?? error?.message ?? "Failed to log receipt" },
      { status }
    );
  }

  return NextResponse.json({
    success: true,
    receipt_id: data.receipt_id,
  });
}
