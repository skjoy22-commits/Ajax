"use server";

import { revalidatePath } from "next/cache";
import { requireMerchantAccess } from "@/lib/merchant-auth";
import { getIndustryLabel, industrySelectionValue, isValidIndustrySelection } from "@/lib/vertical";

export interface IndustrySaveResult {
  ok: boolean;
  label?: string;
  error?: string;
}

/**
 * Owner-only inline industry save from the merchant homepage picker.
 * The database RPC re-checks ownership, validates the canonical/custom
 * value and writes an audit row; this action never trusts the client
 * beyond the selected value.
 */
export async function saveMerchantIndustry(
  selected: string,
  custom: string
): Promise<IndustrySaveResult> {
  const industry = industrySelectionValue(
    String(selected || "").slice(0, 80),
    String(custom || "").slice(0, 72)
  );
  if (!isValidIndustrySelection(industry)) {
    return { ok: false, error: "invalid_industry" };
  }

  const { supabase, merchant, role } = await requireMerchantAccess("home");
  if (role !== "owner") return { ok: false, error: "owner_only" };

  const { error } = await supabase.rpc("update_merchant_industry", {
    p_merchant_id: merchant.id,
    p_business_type: industry,
  });
  if (error) return { ok: false, error: "save_failed" };

  revalidatePath("/merchant");
  revalidatePath("/merchant/settings");
  revalidatePath(`/b/${merchant.slug}`);
  revalidatePath(`/e/${merchant.slug}`);
  return { ok: true, label: getIndustryLabel(industry, "en") };
}
