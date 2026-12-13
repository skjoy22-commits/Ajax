import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { scanAndPersistNudges } from "@/lib/mitra/nudges";

async function getAuthenticatedMerchant() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return { supabase, merchant: null, status: 401 as const };

  const { data: merchant } = await supabase
    .from("merchants")
    .select("id, name, slug")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();

  if (!merchant) return { supabase, merchant: null, status: 404 as const };
  return { supabase, merchant, status: 200 as const };
}

export async function GET(request: Request) {
  const { supabase, merchant, status } = await getAuthenticatedMerchant();
  if (!merchant) {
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
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ nudges: nudges ?? [] });
}

export async function POST(request: Request) {
  const { supabase, merchant, status } = await getAuthenticatedMerchant();
  if (!merchant) {
    return NextResponse.json({ error: "Unauthorized" }, { status });
  }

  let body: { id?: string; action?: "approve" | "dismiss" };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body.id || !body.action || !["approve", "dismiss"].includes(body.action)) {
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

  const nextStatus = body.action === "approve" ? "approved" : "dismissed";

  if (body.action === "approve" && nudge.nudge_type === "advance_due" && nudge.target_id) {
    const { data: booking } = await supabase
      .from("bookings")
      .select("id, advance_due, customers(phone, name)")
      .eq("id", nudge.target_id)
      .eq("merchant_id", merchant.id)
      .maybeSingle();

    const cust = Array.isArray(booking?.customers) ? booking.customers[0] : booking?.customers;
    const phone = (cust as { phone?: string } | null)?.phone;
    if (phone) {
      await supabase.from("sms_queue").insert({
        merchant_id: merchant.id,
        to_phone: phone,
        body: `Reminder from ${merchant.name}: Please confirm your booking & clear advance ৳${booking?.advance_due ?? 0}.`,
        booking_id: booking?.id,
      });
    }
  }

  await supabase
    .from("mitra_nudges")
    .update({ status: nextStatus, resolved_at: new Date().toISOString() })
    .eq("id", body.id)
    .eq("merchant_id", merchant.id);

  return NextResponse.json({ ok: true, status: nextStatus });
}
