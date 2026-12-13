import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

async function getAuth() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return { supabase, merchant: null };
  const { data: merchant } = await supabase
    .from("merchants")
    .select("id")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();
  return { supabase, merchant };
}

export async function GET() {
  const { supabase, merchant } = await getAuth();
  if (!merchant) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data, error } = await supabase
    .from("staff_members")
    .select("id, email, name, role, active, created_at")
    .eq("merchant_id", merchant.id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ staff: data ?? [] });
}

export async function POST(request: Request) {
  const { supabase, merchant } = await getAuth();
  if (!merchant) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const email = String(body.email ?? "").trim().toLowerCase();
  const name = String(body.name ?? "").trim();
  const role = String(body.role ?? "receptionist");

  if (!email || !name || !["owner", "manager", "receptionist", "accountant"].includes(role)) {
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

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ member: data });
}
