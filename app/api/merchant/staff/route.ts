import { NextResponse } from "next/server";
import { getMerchantApiAccess } from "@/lib/merchant-auth";

async function getAuth() {
  const access = await getMerchantApiAccess("settings");
  return access?.role === "owner" ? access : null;
}

export async function GET() {
  const access = await getAuth();
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supabase, merchant } = access;

  const { data, error } = await supabase
    .from("staff_members")
    .select("id, email, name, role, active, created_at")
    .eq("merchant_id", merchant.id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: "Request could not be completed" }, { status: 500 });
  return NextResponse.json({ staff: data ?? [] });
}

export async function POST(request: Request) {
  const access = await getAuth();
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supabase, merchant } = access;

  const body = await request.json().catch(() => ({}));
  const email = String(body.email ?? "").trim().toLowerCase();
  const name = String(body.name ?? "").trim().slice(0, 160);
  const role = String(body.role ?? "receptionist");

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name || !["manager", "receptionist", "accountant"].includes(role)) {
    return NextResponse.json({ error: "Invalid staff payload" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("staff_members")
    .upsert(
      { merchant_id: merchant.id, email, name, role, active: true },
      { onConflict: "merchant_id,email" }
    )
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: "Request could not be completed" }, { status: 500 });
  return NextResponse.json({ member: data });
}
