import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getMerchantCreditSummary, recordMitraUsage } from "@/lib/mitra/credits";

async function getAuthenticatedMerchant() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return { supabase, merchant: null, status: 401 as const };

  const { data: merchant } = await supabase
    .from("merchants")
    .select("id")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();

  if (!merchant) return { supabase, merchant: null, status: 404 as const };
  return { supabase, merchant, status: 200 as const };
}

export async function GET() {
  const { supabase, merchant, status } = await getAuthenticatedMerchant();
  if (!merchant) {
    return NextResponse.json({ error: "Unauthorized" }, { status });
  }

  const summary = await getMerchantCreditSummary(supabase, merchant.id);
  return NextResponse.json(summary);
}

export async function POST(request: Request) {
  const { supabase, merchant, status } = await getAuthenticatedMerchant();
  if (!merchant) {
    return NextResponse.json({ error: "Unauthorized" }, { status });
  }

  let body: { feature?: string; credits?: number; model?: string; metadata?: Record<string, unknown> };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body.feature) {
    return NextResponse.json({ error: "Missing feature" }, { status: 400 });
  }

  const result = await recordMitraUsage(supabase, {
    merchantId: merchant.id,
    feature: body.feature,
    credits: Number(body.credits ?? 1),
    model: body.model,
    metadata: body.metadata,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error, balance: result.balance }, { status: 402 });
  }

  return NextResponse.json(result);
}
