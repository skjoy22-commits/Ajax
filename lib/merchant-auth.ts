import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { canAccessModule, type MerchantModule, type StaffRole } from "@/lib/rbac";

/**
 * Resolves the active merchant for an owner or invited staff member and enforces module-level RBAC.
 */
export async function requireMerchantAccess(mod: MerchantModule) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");

  const email = user.email.toLowerCase();

  const { data: ownerMerchant } = await supabase
    .from("merchants")
    .select("id, name, slug, owner_email, integration_key, mitra_paused")
    .eq("owner_email", email)
    .limit(1)
    .maybeSingle();

  if (ownerMerchant) {
    return { supabase, merchant: ownerMerchant, role: "owner" as StaffRole };
  }

  const { data: staffRow } = await supabase
    .from("staff_members")
    .select("role, merchants(id, name, slug, owner_email, integration_key, mitra_paused)")
    .eq("email", email)
    .eq("active", true)
    .limit(1)
    .maybeSingle();

  const staffMerchant = Array.isArray(staffRow?.merchants)
    ? staffRow.merchants[0]
    : staffRow?.merchants;

  if (!staffMerchant) redirect("/onboarding");

  const role = (staffRow?.role as StaffRole) || "receptionist";
  if (!canAccessModule(role, mod)) {
    redirect("/merchant?err=forbidden");
  }

  return {
    supabase,
    merchant: staffMerchant as {
      id: string;
      name: string;
      slug: string;
      owner_email: string;
      integration_key: string;
      mitra_paused: boolean;
    },
    role,
  };
}
