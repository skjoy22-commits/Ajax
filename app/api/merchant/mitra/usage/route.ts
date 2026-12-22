import { NextResponse } from "next/server";
import { getMerchantApiAccess } from "@/lib/merchant-auth";
import { getMerchantCreditSummary } from "@/lib/mitra/credits";

export async function GET() {
  const access = await getMerchantApiAccess("mitra");
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const summary = await getMerchantCreditSummary(access.supabase, access.merchant.id);
  return NextResponse.json(summary, { headers: { "Cache-Control": "no-store, private" } });
}

// Deliberately no POST: clients must never choose a feature or credit amount.
// AI routes reserve the server-defined cost before generation.
export async function POST() {
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}
