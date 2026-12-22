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
  mitra_paused?: boolean | null;
  advance_percent?: number | null;
  cancel_policy?: string | null;
  slot_minutes?: number | null;
  locale?: string | null;
  [key: string]: unknown;
}

const MERCHANT_COLUMNS =
  "id, name, slug, owner_email, business_type, locale, mitra_paused, advance_percent, cancel_policy, slot_minutes, created_at, credit_balance, monthly_credit_cap";

type Supabase = Awaited<ReturnType<typeof createClient>>;

interface Membership {
  merchant: ActiveMerchantRow;
  role: StaffRole;
}

/**
 * All stores this identity may work in, with the role held in THAT store.
 * A role in one business must never authorize another business.
 */
async function getMemberships(supabase: Supabase, email: string): Promise<Membership[]> {
  const [{ data: ownedStores }, { data: staffRows }] = await Promise.all([
    supabase
      .from("merchants")
      .select(MERCHANT_COLUMNS)
      .eq("owner_email", email)
      .order("created_at", { ascending: true }),
    supabase
      .from("staff_members")
      .select(`created_at, role, merchant_id, merchants(${MERCHANT_COLUMNS})`)
      .eq("email", email)
      .eq("active", true)
      .order("created_at", { ascending: true }),
  ]);

  const memberships: Membership[] = ((ownedStores ?? []) as ActiveMerchantRow[]).map(
    (merchant) => ({ merchant, role: "owner" as StaffRole })
  );

  for (const row of staffRows ?? []) {
    const raw = row as Record<string, unknown>;
    const merchant = (
      Array.isArray(raw.merchants) ? raw.merchants[0] : raw.merchants
    ) as ActiveMerchantRow | undefined;
    if (!merchant || memberships.some((m) => m.merchant.id === merchant.id)) continue;
    const role = (["manager", "receptionist", "accountant"].includes(String(raw.role))
      ? raw.role
      : "receptionist") as StaffRole;
    memberships.push({ merchant, role });
  }
  return memberships;
}

async function resolveMembership(
  supabase: Supabase,
  email: string
): Promise<Membership | null> {
  const cookieStore = await cookies();
  const activeId = cookieStore.get("ajax_active_merchant")?.value;
  const memberships = await getMemberships(supabase, email);
  if (memberships.length === 0) return null;
  // Cookie is only a selector among verified memberships, never authorization.
  return memberships.find((m) => m.merchant.id === activeId) ?? memberships[0];
}

export async function getActiveMerchant(
  supabase: Supabase,
  email: string
): Promise<ActiveMerchantRow | null> {
  return (await resolveMembership(supabase, email))?.merchant ?? null;
}

/** Page/server-action guard: redirects when unauthenticated or forbidden. */
export async function requireMerchantAccess(mod: MerchantModule) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");

  const email = user.email.toLowerCase();
  const membership = await resolveMembership(supabase, email);
  if (!membership) redirect("/onboarding");
  if (!canAccessModule(membership.role, mod)) redirect("/merchant?err=forbidden");

  return { supabase, merchant: membership.merchant, role: membership.role, email };
}

/** Route-handler guard: returns null instead of redirecting. */
export async function getMerchantApiAccess(mod: MerchantModule) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return null;

  const email = user.email.toLowerCase();
  const membership = await resolveMembership(supabase, email);
  if (!membership || !canAccessModule(membership.role, mod)) return null;
  return { supabase, merchant: membership.merchant, role: membership.role, email };
}
