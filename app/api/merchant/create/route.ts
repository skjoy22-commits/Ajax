import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { BUSINESS_TEMPLATES } from "@/lib/business-templates";
import { cleanString } from "@/lib/api-validation";
import { randomBytes } from "crypto";
import { industrySelectionValue, isValidIndustrySelection } from "@/lib/vertical";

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
    const name = cleanString(body.name, 160);
    const businessType = industrySelectionValue(cleanString(body.business_type, 80), cleanString(body.custom_industry, 72));
    if (!name) {
      return NextResponse.json({ error: "Store name is required" }, { status: 400 });
    }

    const template = BUSINESS_TEMPLATES.find((tpl) => tpl.id === businessType);
    if (!isValidIndustrySelection(businessType)) {
      return NextResponse.json({ error: "Select your industry" }, { status: 400 });
    }
    const { count: ownedCount } = await supabase
      .from("merchants")
      .select("id", { count: "exact", head: true })
      .eq("owner_email", user.email.toLowerCase());
    if ((ownedCount ?? 0) >= 10) {
      return NextResponse.json({ error: "Business limit reached" }, { status: 403 });
    }
    const baseSlug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "store";

    const slug = `${baseSlug}-${randomBytes(4).toString("hex")}`;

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
      return NextResponse.json({ error: "Failed to create business" }, { status: 500 });
    }

    const { error: servicesError } = await supabase.from("services").insert(
        (template?.services ?? []).map((s) => ({
          merchant_id: newMerch.id,
          name: s.name.en,
          price_mode: s.price_mode,
          price_min: s.price_min,
          price_max: s.price_max ?? null,
          duration_min: s.duration_min,
        }))
      );
    if (servicesError) {
      await supabase.from("merchants").delete().eq("id", newMerch.id);
      return NextResponse.json({ error: "Failed to create business" }, { status: 500 });
    }

    // Insert standard default business hours
    const { error: hoursError } = await supabase.from("booking_hours").insert(
      [1, 2, 3, 4, 5, 6, 0].map((weekday) => ({
        merchant_id: newMerch.id,
        weekday,
        start_time: "10:00",
        end_time: "20:00",
      }))
    );
    if (hoursError) {
      await supabase.from("merchants").delete().eq("id", newMerch.id);
      return NextResponse.json({ error: "Failed to create business" }, { status: 500 });
    }

    return NextResponse.json({ success: true, merchant: newMerch });
  } catch {
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
