export type StaffRole = "owner" | "manager" | "receptionist" | "accountant";

export type MerchantModule =
  | "home"
  | "bookings"
  | "services"
  | "contacts"
  | "inbox"
  | "pipeline"
  | "invoices"
  | "accounting"
  | "campaigns"
  | "social"
  | "decisions"
  | "mitra"
  | "billing"
  | "settings";

const ROLE_PERMISSIONS: Record<StaffRole, MerchantModule[]> = {
  owner: [
    "home",
    "bookings",
    "services",
    "contacts",
    "inbox",
    "pipeline",
    "invoices",
    "accounting",
    "campaigns",
    "social",
    "decisions",
    "mitra",
    "billing",
    "settings",
  ],
  manager: [
    "home",
    "bookings",
    "services",
    "contacts",
    "inbox",
    "pipeline",
    "invoices",
    "campaigns",
    "social",
    "decisions",
    "mitra",
  ],
  receptionist: ["home", "bookings", "contacts", "inbox"],
  accountant: ["home", "invoices", "accounting", "billing"],
};

/**
 * Checks whether a staff role is allowed to access a given merchant module.
 */
export function canAccessModule(role: StaffRole, mod: MerchantModule): boolean {
  return ROLE_PERMISSIONS[role]?.includes(mod) ?? false;
}

export function getAllowedModules(role: StaffRole): MerchantModule[] {
  return ROLE_PERMISSIONS[role] ?? [];
}
