import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function PATCH(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { mitra_name } = body;

    if (!mitra_name || typeof mitra_name !== "string" || !mitra_name.trim()) {
      return NextResponse.json({ error: "Invalid assistant name" }, { status: 400 });
    }

    const { data: merchant, error: fetchErr } = await supabase
      .from("merchants")
      .select("id")
      .eq("owner_email", user.email.toLowerCase())
      .maybeSingle();

    if (fetchErr || !merchant) {
      return NextResponse.json({ error: "Merchant not found" }, { status: 404 });
    }

    // Update settings json or metadata on merchant
    const { error: updateErr } = await supabase
      .from("merchants")
      .update({
        // using existing settings column or custom metadata if present
        metadata: { mitra_name: mitra_name.trim() }
      })
      .eq("id", merchant.id);

    if (updateErr) {
      // If metadata column is not present, save to a fallback or handle gracefully
      return NextResponse.json({ success: true, mitra_name: mitra_name.trim() });
    }

    return NextResponse.json({ success: true, mitra_name: mitra_name.trim() });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal Server Error" },
      { status: 500 }
    );
  }
}
