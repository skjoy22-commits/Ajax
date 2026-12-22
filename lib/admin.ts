export type AdminRole = "owner" | "ops" | "support" | "viewer";

export interface AdminMerchant {
  id: string;
  name: string;
  slug: string;
  business_type: string;
  owner_email: string;
  created_at: string;
  credit_balance: number;
  monthly_credit_cap: number;
  mitra_paused: boolean;
  admin_status: "active" | "suspended";
  suspended_reason: string | null;
  tags: string[];
  plan_id: string;
  subscription_status: string | null;
  subscription_expires_at: string | null;
  services_count: number;
  hours_count: number;
  customers_count: number;
  bookings_count: number;
  bookings_30d: number;
  enquiries_count: number;
  open_tickets: number;
  ai_credits_30d: number;
  sms_30d: number;
  last_booking_at: string | null;
  last_enquiry_at: string | null;
}

export interface AdminOrder {
  id: string;
  merchant_id: string;
  merchant_name: string;
  merchant_slug: string;
  owner_email: string;
  plan_id: string;
  expected_amount_bdt: number | string | null;
  amount_bdt: number | string | null;
  payment_method: string | null;
  sender_msisdn: string | null;
  trx_id: string | null;
  status: string;
  verified: boolean | null;
  submitted_at: string | null;
  started_at: string | null;
  expires_at: string | null;
  verified_at: string | null;
  verified_by: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  cancel_at_period_end: boolean | null;
  scheduled_plan_id: string | null;
  duplicate_trx_count: number;
  merchant_pending_count: number;
  merchant_rejected_count: number;
  merchant_active_plan: string;
  is_self_owned?: boolean;
}

export interface AdminPlan {
  id: string;
  price_bdt: number | string;
  credits: number;
  sms: number;
  max_channels: number;
  active: boolean;
  subscriber_count: number;
  pending_count: number;
}

export interface AdminTicket {
  id: string;
  merchant_id: string;
  merchant_name: string;
  subject: string;
  message: string;
  category: string;
  status: string;
  priority: string;
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
  first_response_at: string | null;
  resolved_at: string | null;
  messages: Array<{
    id: string;
    author_type: string;
    author_email: string | null;
    body: string;
    created_at: string;
  }>;
}

export interface AdminAuditEntry {
  id: string;
  merchant_id: string | null;
  merchant_name: string | null;
  actor: string;
  action: string;
  meta: Record<string, unknown> | null;
  created_at: string;
}

export interface AdminInvoice {
  id: string;
  merchant_id: string;
  merchant_name: string;
  invoice_number: string;
  customer_name: string;
  service_name: string;
  amount_bdt: number | string;
  paid_bdt: number | string;
  status: string;
  due_date: string | null;
  created_at: string;
}

export interface AdminSnapshot {
  generated_at: string;
  payments_enabled_db: boolean;
  actor: { email: string; role: AdminRole };
  counts: Record<string, number>;
  merchants: AdminMerchant[];
  orders: AdminOrder[];
  plans: AdminPlan[];
  tickets: AdminTicket[];
  audit: AdminAuditEntry[];
  invoices: AdminInvoice[];
  credit_ledger: Array<Record<string, unknown>>;
  usage: {
    ai_credits_30d: number;
    ai_events_30d: number;
    sms_sent_30d: number;
    sms_failed_30d: number;
    sms_pending: number;
    whatsapp_conversations_30d: number;
    top_merchants: Array<{ merchant_id: string; merchant_name: string; ai_credits: number; sms_count: number }>;
  };
  feature_flags: Array<{
    key: string;
    description: string;
    enabled: boolean;
    rollout_percent: number;
    enforcement_status: string;
    updated_by: string | null;
    updated_at: string;
  }>;
  admins: Array<{ email: string; role: AdminRole; active: boolean; created_at: string; created_by: string | null }>;
  notes: Array<{ id: string; merchant_id: string; body: string; author_email: string; created_at: string }>;
  health: Record<string, unknown>;
}

export const ADMIN_NAV = [
  { group: "Operate", items: [
    { href: "/admin", label: "Action Center", bn: "আজকের কাজ" },
    { href: "/admin/orders", label: "Subscription Orders", bn: "অর্ডার যাচাই" },
    { href: "/admin/merchants", label: "Merchants", bn: "ব্যবসা" },
    { href: "/admin/support", label: "Support Inbox", bn: "সাপোর্ট" },
  ]},
  { group: "Grow", items: [
    { href: "/admin/activation", label: "Activation", bn: "সক্রিয়করণ" },
    { href: "/admin/subscriptions", label: "Subscriptions", bn: "সাবস্ক্রিপশন" },
    { href: "/admin/invoices", label: "Invoices & Ledger", bn: "ইনভয়েস ও লেজার" },
    { href: "/admin/revenue", label: "Revenue Pipeline", bn: "আয়ের পাইপলাইন" },
    { href: "/admin/usage", label: "Usage & Credits", bn: "ব্যবহার ও ক্রেডিট" },
  ]},
  { group: "Configure", items: [
    { href: "/admin/plans", label: "Plans & Entitlements", bn: "প্ল্যান" },
    { href: "/admin/flags", label: "Feature Flags", bn: "ফিচার নিয়ন্ত্রণ" },
    { href: "/admin/integrations", label: "Integrations & Jobs", bn: "ইন্টিগ্রেশন" },
  ]},
  { group: "Protect", items: [
    { href: "/admin/health", label: "System Health", bn: "সিস্টেম অবস্থা" },
    { href: "/admin/audit", label: "Audit Log", bn: "অডিট লগ" },
    { href: "/admin/team", label: "Admin Team & Security", bn: "অ্যাডমিন নিরাপত্তা" },
    { href: "/admin/settings", label: "Settings", bn: "সেটিংস" },
  ]},
] as const;

export function maskEmail(value: string | null | undefined): string {
  if (!value || !value.includes("@")) return "—";
  if (value.includes("•")) return value;
  const [name, domain] = value.split("@");
  const visible = name.slice(0, Math.min(2, name.length));
  return `${visible}${"•".repeat(Math.max(2, Math.min(6, name.length - visible.length)))}@${domain}`;
}

export function maskPhone(value: string | null | undefined): string {
  if (value?.includes("•")) return value;
  const digits = (value ?? "").replace(/\D/g, "");
  if (digits.length < 7) return digits ? "••••" : "—";
  return `${digits.slice(0, 3)}••••${digits.slice(-3)}`;
}

export function maskTrxId(value: string | null | undefined): string {
  if (value?.includes("•")) return value;
  const clean = (value ?? "").trim().toUpperCase();
  if (!clean) return "—";
  if (clean.length <= 6) return `${clean.slice(0, 2)}••••`;
  return `${clean.slice(0, 3)}••••${clean.slice(-3)}`;
}

export function formatBdt(value: number | string | null | undefined): string {
  const amount = Number(value ?? 0);
  return `৳${Number.isFinite(amount) ? amount.toLocaleString("en-IN", { maximumFractionDigits: 0 }) : "0"}`;
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka", day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: true,
  }).format(date);
}

export function ageLabel(value: string | null | undefined, now = new Date()): string {
  if (!value) return "—";
  const ms = now.getTime() - new Date(value).getTime();
  if (!Number.isFinite(ms)) return "—";
  const minutes = Math.max(0, Math.floor(ms / 60000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

export interface RiskCheck { label: string; state: "pass" | "fail" | "unknown"; detail: string }

export function orderRiskChecks(order: AdminOrder): RiskCheck[] {
  const expected = Number(order.expected_amount_bdt ?? 0);
  const claimed = Number(order.amount_bdt ?? 0);
  const sender = (order.sender_msisdn ?? "").replace(/[\s-]/g, "");
  return [
    {
      label: "Exact amount",
      state: !claimed ? "unknown" : claimed === expected ? "pass" : "fail",
      detail: claimed ? `Locked at submission ${formatBdt(expected)} · recorded ${formatBdt(claimed)}; verify against provider statement` : "Recorded amount is missing",
    },
    {
      label: "TrxID uniqueness",
      state: !order.trx_id ? "unknown" : order.duplicate_trx_count > 1 ? "fail" : "pass",
      detail: !order.trx_id ? "No TrxID recorded" : order.duplicate_trx_count > 1 ? "Same TrxID appears more than once" : "No duplicate found in Ajax records",
    },
    {
      label: "Sender number format",
      state: !sender ? "unknown" : /^01[3-9]\d{8}$/.test(sender) ? "pass" : "fail",
      detail: !sender ? "Sender number not supplied" : /^01[3-9]\d{8}$/.test(sender) ? "Valid Bangladeshi mobile format" : "Sender format needs review",
    },
    {
      label: "Duplicate pending order",
      state: order.merchant_pending_count > 1 ? "fail" : "pass",
      detail: order.merchant_pending_count > 1 ? "Merchant has multiple pending orders" : "Only one pending order for this merchant",
    },
    {
      label: "Merchant history",
      state: order.merchant_rejected_count > 0 ? "unknown" : "pass",
      detail: order.merchant_rejected_count > 0 ? `${order.merchant_rejected_count} previously rejected order(s)` : "No rejected orders recorded",
    },
  ];
}

export function merchantRiskFlags(merchant: AdminMerchant, now = new Date()): string[] {
  const flags: string[] = [];
  if (merchant.admin_status === "suspended") flags.push("Admin suspended");
  if (merchant.services_count === 0) flags.push("No service added");
  if (merchant.hours_count === 0) flags.push("Booking hours missing");
  if (merchant.bookings_count === 0 && merchant.enquiries_count === 0) flags.push("No booking/enquiry yet");
  if (merchant.credit_balance <= 25) flags.push("Low AI credits");
  if (merchant.open_tickets > 0) flags.push(`${merchant.open_tickets} open support ticket(s)`);
  if (merchant.subscription_expires_at) {
    const days = (new Date(merchant.subscription_expires_at).getTime() - now.getTime()) / 86400000;
    if (days >= 0 && days <= 7) flags.push("Subscription expires within 7 days");
    if (days < 0 && merchant.plan_id !== "free") flags.push("Paid period expired");
  }
  const createdDays = (now.getTime() - new Date(merchant.created_at).getTime()) / 86400000;
  if (createdDays > 14 && merchant.bookings_count === 0) flags.push("Stuck activation: 14+ days, no booking");
  return flags;
}

export function activationStage(merchant: AdminMerchant): { step: number; label: string } {
  if (merchant.plan_id !== "free") return { step: 5, label: "Paid" };
  if (merchant.bookings_count > 0) return { step: 4, label: "First booking" };
  if (merchant.enquiries_count > 0) return { step: 3, label: "First enquiry" };
  if (merchant.services_count > 0 && merchant.hours_count > 0) return { step: 2, label: "Booking link ready" };
  if (merchant.services_count > 0 || merchant.hours_count > 0) return { step: 1, label: "Setup started" };
  return { step: 0, label: "Signed up" };
}

export function canPerform(role: AdminRole, action: string): boolean {
  if (role === "owner") return true;
  const permissions: Record<AdminRole, string[]> = {
    owner: ["*"],
    ops: ["orders.decide", "merchants.manage", "support.manage", "flags.manage"],
    support: ["support.manage"],
    viewer: [],
  };
  return permissions[role].includes(action);
}

export function safeAdminReturnPath(value: unknown): string {
  return typeof value === "string" && /^\/admin(?:\/[a-z0-9\-/?=&%]*)?$/i.test(value) ? value : "/admin";
}
