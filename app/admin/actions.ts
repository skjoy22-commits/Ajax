"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePlatformAdmin } from "@/lib/admin-data";
import { safeAdminReturnPath } from "@/lib/admin";
import { arePaymentsEnabled } from "@/lib/subscription";

function finish(formData: FormData, ok: boolean, message: string): never {
  const back = safeAdminReturnPath(formData.get("return_to"));
  const separator = back.includes("?") ? "&" : "?";
  redirect(`${back}${separator}${ok ? "success" : "error"}=${encodeURIComponent(message)}`);
}
function text(formData: FormData, key: string, max = 5000) {
  return String(formData.get(key) || "").trim().slice(0, max);
}
function uuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function decideOrder(formData: FormData) {
  const { supabase } = await requirePlatformAdmin();
  const id = text(formData, "order_id", 64);
  const approve = formData.get("approve") === "1";
  if (!uuid(id)) finish(formData, false, "Invalid order");
  if (approve && !arePaymentsEnabled()) {
    finish(formData, false, "Payment OFF থাকায় approval/activation বন্ধ আছে");
  }
  const { error } = await supabase.rpc("admin_order_decide", {
    p_sub: id,
    p_approve: approve,
    p_reason_code: text(formData, "reason_code", 64) || null,
    p_reason: text(formData, "reason", 500) || null,
  });
  revalidatePath("/admin", "layout");
  finish(formData, !error, error ? "Order decision সম্পন্ন হয়নি; permission/payment gate যাচাই করুন" : approve ? "Order approved" : "Order rejected with reason");
}

export async function updateSupport(formData: FormData) {
  const { supabase } = await requirePlatformAdmin();
  const id = text(formData, "ticket_id", 64);
  if (!uuid(id)) finish(formData, false, "Invalid ticket");
  const { error } = await supabase.rpc("admin_support_update", {
    p_ticket: id,
    p_status: text(formData, "status", 32),
    p_priority: text(formData, "priority", 32),
    p_assigned_to: text(formData, "assigned_to", 200) || null,
    p_reply: text(formData, "reply") || null,
    p_internal_note: text(formData, "internal_note") || null,
  });
  revalidatePath("/admin", "layout");
  finish(formData, !error, error ? "Support update হয়নি" : "Support ticket updated");
}

export async function manageMerchant(formData: FormData) {
  const { supabase } = await requirePlatformAdmin();
  const id = text(formData, "merchant_id", 64);
  if (!uuid(id)) finish(formData, false, "Invalid merchant");
  const tags = text(formData, "tags", 500).split(",").map((tag) => tag.trim().toLowerCase()).filter(Boolean).slice(0, 20);
  const { error } = await supabase.rpc("admin_merchant_manage", {
    p_merchant: id,
    p_action: text(formData, "action", 32),
    p_reason: text(formData, "reason", 500) || null,
    p_tags: tags,
    p_note: text(formData, "note", 2000) || null,
  });
  revalidatePath("/admin", "layout");
  finish(formData, !error, error ? "Merchant action সম্পন্ন হয়নি" : "Merchant updated and audited");
}

export async function updateFeatureFlag(formData: FormData) {
  const { supabase } = await requirePlatformAdmin();
  const { error } = await supabase.rpc("admin_feature_flag_set", {
    p_key: text(formData, "key", 64),
    p_enabled: formData.get("enabled") === "1",
    p_rollout: Math.min(100, Math.max(0, Number(formData.get("rollout") || 0))),
  });
  revalidatePath("/admin", "layout");
  finish(formData, !error, error ? "Feature flag update হয়নি" : "Feature flag saved; enforcement status দেখুন");
}

export async function updatePlan(formData: FormData) {
  const { supabase } = await requirePlatformAdmin();
  const { error } = await supabase.rpc("admin_plan_update", {
    p_plan: text(formData, "plan_id", 32),
    p_price: Number(formData.get("price_bdt") || 0),
    p_credits: Number(formData.get("credits") || 0),
    p_sms: Number(formData.get("sms") || 0),
    p_channels: Number(formData.get("max_channels") || 1),
    p_active: formData.get("active") === "1",
    p_confirm: text(formData, "confirm", 64),
  });
  revalidatePath("/admin", "layout");
  finish(formData, !error, error ? "Plan update হয়নি; owner permission ও confirmation যাচাই করুন" : "Plan updated and audited");
}

export async function updateAdminTeam(formData: FormData) {
  const { supabase } = await requirePlatformAdmin();
  const { error } = await supabase.rpc("admin_team_manage", {
    p_email: text(formData, "email", 200),
    p_role: text(formData, "role", 32),
    p_active: formData.get("active") === "1",
    p_confirm: text(formData, "confirm", 64),
  });
  revalidatePath("/admin", "layout");
  finish(formData, !error, error ? "Admin team update হয়নি; lockout protection থাকতে পারে" : "Admin team updated and audited");
}
