import { NextResponse } from "next/server";
import { getMerchantApiAccess } from "@/lib/merchant-auth";
import { isUuid, oneOf } from "@/lib/api-validation";
import { scanAndPersistNudges } from "@/lib/mitra/nudges";

async function getAuthenticatedMerchant() {
  const access = await getMerchantApiAccess("mitra");
  return access
    ? { supabase: access.supabase, merchant: access.merchant, status: 200 as const }
    : { supabase: null, merchant: null, status: 401 as const };
}

export async function GET(request: Request) {
  const { supabase, merchant, status } = await getAuthenticatedMerchant();
  if (!merchant || !supabase) {
    return NextResponse.json({ error: "Unauthorized" }, { status });
  }

  const url = new URL(request.url);
  if (url.searchParams.get("scan") === "1") {
    await scanAndPersistNudges(supabase, merchant.id);
  }

  const { data: nudges, error } = await supabase
    .from("mitra_nudges")
    .select("*")
    .eq("merchant_id", merchant.id)
    .order("created_at", { ascending: false })
    .limit(30);

  if (error) {
    return NextResponse.json({ error: "Could not load nudges" }, { status: 500 });
  }

  return NextResponse.json({ nudges: nudges ?? [] });
}

export async function POST(request: Request) {
  const { supabase, merchant, status } = await getAuthenticatedMerchant();
  if (!merchant || !supabase) {
    return NextResponse.json({ error: "Unauthorized" }, { status });
  }

  let body: { id?: string; action?: "approve" | "dismiss" };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const action = oneOf(body.action, ["approve", "dismiss"] as const);
  if (!isUuid(body.id) || !action) {
    return NextResponse.json({ error: "Invalid id or action" }, { status: 400 });
  }

  const { data: nudge } = await supabase
    .from("mitra_nudges")
    .select("*")
    .eq("id", body.id)
    .eq("merchant_id", merchant.id)
    .maybeSingle();

  if (!nudge) {
    return NextResponse.json({ error: "Nudge not found" }, { status: 404 });
  }

  const nextStatus = action === "approve" ? "approved" : "dismissed";

  if (action === "approve" && nudge.nudge_type === "advance_due" && nudge.target_id) {
    const { data: booking } = await supabase
      .from("bookings")
      .select("id, advance_due, customers(phone, name)")
      .eq("id", nudge.target_id)
      .eq("merchant_id", merchant.id)
      .maybeSingle();

    const cust = Array.isArray(booking?.customers) ? booking.customers[0] : booking?.customers;
    const phone = (cust as { phone?: string } | null)?.phone;
    if (phone) {
      await supabase.rpc("queue_merchant_sms", {
        p_merchant_id: merchant.id,
        p_booking_id: booking?.id,
        p_to_phone: phone,
        p_body: `Reminder from ${merchant.name}: Please confirm your booking & clear advance ৳${booking?.advance_due ?? 0}.`,
        p_dedupe_key: `nudge:${nudge.id}`,
      });
    }
  }

  const { data: updated, error: updateError } = await supabase
    .from("mitra_nudges")
    .update({ status: nextStatus, resolved_at: new Date().toISOString() })
    .eq("id", body.id)
    .eq("merchant_id", merchant.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (updateError || !updated) {
    return NextResponse.json({ error: "Nudge already resolved" }, { status: 409 });
  }
  return NextResponse.json({ ok: true, status: nextStatus });
}
