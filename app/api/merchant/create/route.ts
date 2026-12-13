import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { BUSINESS_TEMPLATES } from "@/lib/business-templates";

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const name = String(body.name || "").trim();
    const businessType = String(body.business_type || "general_service").trim();
    if (!name) {
      return NextResponse.json({ error: "Store name is required" }, { status: 400 });
    }

    const template = BUSINESS_TEMPLATES.find((tpl) => tpl.id === businessType);
    const baseSlug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "store";

    const slug = `${baseSlug}-${Math.floor(1000 + Math.random() * 9000)}`;

    const { data: newMerch, error: mErr } = await supabase
      .from("merchants")
      .insert({
        owner_email: user.email.toLowerCase(),
        name,
        slug,
        business_type: businessType,
        advance_percent: template?.rules?.advance_percent ?? 0,
        cancel_policy: template?.rules?.cancel_policy ?? "",
      })
      .select("id, name, slug, business_type")
      .single();

    if (mErr || !newMerch) {
      return NextResponse.json({ error: mErr?.message || "Failed to create business" }, { status: 500 });
    }

    if (template) {
      await supabase.from("services").insert(
        template.services.map((s) => ({
          merchant_id: newMerch.id,
          name: s.name.en,
          price_mode: s.price_mode,
          price_min: s.price_min,
          price_max: s.price_max ?? null,
          duration_min: s.duration_min,
        }))
      );
    }

    // Insert standard default business hours
    await supabase.from("booking_hours").insert(
      [1, 2, 3, 4, 5, 6, 0].map((weekday) => ({
        merchant_id: newMerch.id,
        weekday,
        start_time: "10:00",
        end_time: "20:00",
      }))
    );

    return NextResponse.json({ success: true, merchant: newMerch });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
