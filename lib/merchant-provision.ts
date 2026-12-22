import type { SupabaseClient } from "@supabase/supabase-js";
import { BUSINESS_TEMPLATES } from "@/lib/business-templates";
import { randomBytes } from "crypto";
import { isValidIndustrySelection, normalizeBusinessType } from "@/lib/vertical";

export interface ProvisionInput {
  ownerEmail: string;
  businessName: string;
  businessType: string;
  customService?: {
    name: string;
    price: number;
    duration?: number;
  };
}

/**
 * Creates a merchant, seeds services & rules from the selected vertical template,
 * and initializes default 7-day booking hours.
 */
export async function provisionMerchantForUser(
  supabase: SupabaseClient,
  input: ProvisionInput
): Promise<{
  merchant: { id: string; name: string; slug: string; business_type: string } | null;
  error?: string;
}> {
  const email = input.ownerEmail.trim().toLowerCase();
  const name = input.businessName.trim().slice(0, 160);
  const businessType = normalizeBusinessType(input.businessType);
  if (!email || !name || !isValidIndustrySelection(businessType)) {
    return { merchant: null, error: "Missing owner email, business name or industry" };
  }

  // Return existing merchant if already provisioned for this email + name
  const { data: existing } = await supabase
    .from("merchants")
    .select("id, name, slug, business_type")
    .eq("owner_email", email)
    .limit(1)
    .maybeSingle();

  if (existing) {
    return { merchant: existing };
  }

  const template = BUSINESS_TEMPLATES.find((tpl) => tpl.id === businessType);
  const baseSlug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "store";
  const slug = `${baseSlug}-${randomBytes(4).toString("hex")}`;

  const { data: merch, error: mErr } = await supabase
    .from("merchants")
    .insert({
      owner_email: email,
      name,
      slug,
      business_type: businessType,
      advance_percent: template?.rules?.advance_percent ?? 0,
      cancel_policy: template?.rules?.cancel_policy ?? "",
    })
    .select("id, name, slug, business_type")
    .single();

  if (mErr || !merch) {
    return { merchant: null, error: "Failed to create merchant" };
  }

  const servicesToInsert: Array<Record<string, unknown>> = [];
  if (template) {
    for (const s of template.services) {
      servicesToInsert.push({
        merchant_id: merch.id,
        name: s.name.en,
        name_en: s.name.en,
        name_bn: s.name.bn,
        price_mode: s.price_mode,
        price_min: s.price_min,
        price_max: s.price_max ?? null,
        duration_min: s.duration_min,
      });
    }
  }

  if (input.customService && input.customService.name.trim() && input.customService.price > 0) {
    const customName = input.customService.name.trim();
    const dup = servicesToInsert.some(
      (s) => String(s.name).toLowerCase() === customName.toLowerCase()
    );
    if (!dup) {
      servicesToInsert.unshift({
        merchant_id: merch.id,
        name: customName,
        price_mode: "fixed",
        price_min: Math.min(10_000_000, Math.max(0, input.customService.price)),
        duration_min: [15,30,45,60,90,120,180].includes(input.customService.duration ?? 60) ? input.customService.duration ?? 60 : 60,
      });
    }
  }

  if (servicesToInsert.length > 0) {
    const { error: servicesError } = await supabase.from("services").insert(servicesToInsert);
    if (servicesError) {
      await supabase.from("merchants").delete().eq("id", merch.id);
      return { merchant: null, error: "Failed to create merchant" };
    }
  }

  const { error: hoursError } = await supabase.from("booking_hours").insert(
    [1, 2, 3, 4, 5, 6, 0].map((weekday) => ({
      merchant_id: merch.id,
      weekday,
      start_time: "10:00",
      end_time: "20:00",
    }))
  );
  if (hoursError) {
    await supabase.from("merchants").delete().eq("id", merch.id);
    return { merchant: null, error: "Failed to create merchant" };
  }

  return { merchant: merch };
}
