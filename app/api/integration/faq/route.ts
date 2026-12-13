import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { authenticateIntegrationRequest } from "@/lib/integrations/chatbot-api/auth";
import { publicFaqPayload, listMerchantFaqs } from "@/lib/nova-faq";

export async function GET(request: Request) {
  const auth = await authenticateIntegrationRequest(request);
  if (!auth.success) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const conversationId = searchParams.get("conversation_id");

  // ঐচ্ছিক consent-গেট (বিদ্যমান চ্যাটবট-API প্যাটার্ন)
  if (conversationId) {
    const supabase = await createClient();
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

  const faqs = await listMerchantFaqs(auth.merchant.id);

  return NextResponse.json({
    merchant_id: auth.merchant.id,
    faqs: publicFaqPayload(faqs),
  });
}