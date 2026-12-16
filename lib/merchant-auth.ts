import { createClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { canAccessModule, type MerchantModule, type StaffRole } from "@/lib/rbac";

export interface ActiveMerchantRow {
  id: string;
  name: string;
  slug: string;
  business_type?: string | null;
  owner_email?: string | null;
  integration_key?: string | null;
  mitra_paused?: boolean | null;
  advance_percent?: number | null;
  cancel_policy?: string | null;
  slot_minutes?: number | null;
  locale?: string | null;
  [key: string]: unknown;
}

/**
 * Resolves the store the owner/staff member is CURRENTLY working in.
 * Priority: ajax_active_merchant cookie (BusinessSwitcher) -> oldest store.
 * Covers owners AND invited staff. Returns null when the user has no store.
 */
export async function getActiveMerchant(
  supabase: Awaited<ReturnType<typeof createClient>>,
  email: string
): Promise<ActiveMerchantRow | null> {
  const cookieStore = await cookies();
  const activeId = cookieStore.get("ajax_active_merchant")?.value;

  const { data: ownedStores } = await supabase
    .from("merchants")
    .select("*")
    .eq("owner_email", email)
    .order("created_at", { ascending: true });

  if (ownedStores && ownedStores.length > 0) {
    const list = ownedStores as ActiveMerchantRow[];
    return list.find((s) => s.id === activeId) || list[0];
  }

  const { data: staffRows } = await supabase
    .from("staff_members")
    .select("created_at, role, merchants(*)")
    .eq("email", email)
    .eq("active", true)
    .order("created_at", { ascending: true });

  const staffStores = (staffRows ?? [])
    .map((r: Record<string, unknown>) => (Array.isArray(r.merchants) ? r.merchants[0] : r.merchants))
    .filter(Boolean) as ActiveMerchantRow[];

  if (staffStores.length === 0) return null;
  return staffStores.find((s) => s.id === activeId) || staffStores[0];
}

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
  const merchant = await getActiveMerchant(supabase, email);

  if (merchant && merchant.owner_email === email) {
    return { supabase, merchant, role: "owner" as StaffRole };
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