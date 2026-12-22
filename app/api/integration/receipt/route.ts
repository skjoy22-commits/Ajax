import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { authenticateIntegrationRequest } from "@/lib/integrations/chatbot-api/auth";
import { cleanString, isUuid } from "@/lib/api-validation";

function boundedInt(value: unknown, max: number): number | null {
  if (value === undefined || value === null) return 0;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= max ? n : null;
}

export async function POST(request: Request) {
  const auth = await authenticateIntegrationRequest(request);
  if (!auth.success) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  const model = cleanString(body.model, 120);
  const tokensIn = boundedInt(body.tokens_in, 200_000);
  const tokensOut = boundedInt(body.tokens_out, 200_000);
  const latency = boundedInt(body.latency_ms, 120_000);
  const action = cleanString(body.action, 80);
  const conversationId = body.conversation_id ?? null;
  if (!model || tokensIn === null || tokensOut === null || latency === null ||
      (conversationId !== null && !isUuid(conversationId))) {
    return NextResponse.json({ error: "Invalid receipt fields" }, { status: 400 });
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("post_chatbot_receipt", {
    p_key: auth.merchant.key,
    p_model: model,
    p_tokens_in: tokensIn,
    p_tokens_out: tokensOut,
    // Ignored by the database; fixed server-side charging happens in reply RPC.
    p_credits: 0,
    p_latency_ms: latency,
    p_action: action || null,
    p_conv_id: conversationId,
  });
  if (error || data?.error) {
    return NextResponse.json({ error: data?.error ?? "Failed to log receipt" }, { status: data?.status ?? 500 });
  }
  return NextResponse.json({ success: true, receipt_id: data.receipt_id, credits_charged: 0 });
}
