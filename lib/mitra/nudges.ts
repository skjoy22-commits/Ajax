import type { SupabaseClient } from "@supabase/supabase-js";

export type NudgeType = "stale_lead" | "advance_due" | "no_show_risk" | "slot_gap";

export interface NudgeProposal {
  nudge_type: NudgeType;
  title: string;
  description: string;
  suggested_action: string;
  target_id: string;
}

export interface BookingForNudge {
  id: string;
  start_at: string;
  status: string;
  advance_due: number;
  customer_name?: string;
  customer_phone?: string;
  service_name?: string;
}

export interface ConversationForNudge {
  id: string;
  created_at: string;
  customer_name?: string;
  last_sender?: string;
  last_message_at?: string;
}

/**
 * Pure scanner that generates human-in-the-loop proposals from bookings & conversations.
 */
export function generateNudgeProposals(
  bookings: BookingForNudge[],
  conversations: ConversationForNudge[],
  now: Date = new Date()
): NudgeProposal[] {
  const proposals: NudgeProposal[] = [];
  const in48Hours = new Date(now.getTime() + 48 * 60 * 60 * 1000);
  const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  for (const b of bookings) {
    const start = new Date(b.start_at);
    if (
      (b.status === "confirmed" || b.status === "pending") &&
      start > now &&
      start <= in48Hours &&
      Number(b.advance_due) > 0
    ) {
      proposals.push({
        nudge_type: "advance_due",
        title: `Advance due: ${b.customer_name ?? "Customer"} (${b.service_name ?? "Booking"})`,
        description: `Booking at ${start.toLocaleString()} has ৳${b.advance_due} advance unpaid. High no-show risk.`,
        suggested_action: `Send SMS advance & confirmation reminder to ${b.customer_phone ?? "customer"}`,
        target_id: b.id,
      });
    }
  }

  for (const c of conversations) {
    const lastAt = c.last_message_at ? new Date(c.last_message_at) : new Date(c.created_at);
    if (c.last_sender === "customer" && lastAt <= twentyFourHoursAgo) {
      proposals.push({
        nudge_type: "stale_lead",
        title: `Unanswered lead: ${c.customer_name ?? "Customer"}`,
        description: `Last customer message was over 24 hours ago without a reply.`,
        suggested_action: `Send polite follow-up with booking link`,
        target_id: c.id,
      });
    }
  }

  return proposals;
}

export async function scanAndPersistNudges(
  supabase: SupabaseClient,
  merchantId: string
): Promise<number> {
  const [{ data: bookings }, { data: convs }, { data: existing }] = await Promise.all([
    supabase
      .from("bookings")
      .select("id, start_at, status, advance_due, customers(name, phone), services(name)")
      .eq("merchant_id", merchantId)
      .in("status", ["pending", "confirmed"]),
    supabase
      .from("conversations")
      .select("id, created_at, customers(name), messages(sender, created_at)")
      .eq("merchant_id", merchantId)
      .order("created_at", { ascending: false })
      .limit(25),
    supabase
      .from("mitra_nudges")
      .select("target_id, status")
      .eq("merchant_id", merchantId)
      .eq("status", "pending"),
  ]);

  const existingTargets = new Set((existing ?? []).map((e) => e.target_id).filter(Boolean));

  const bookingInputs: BookingForNudge[] = (bookings ?? []).map((b: Record<string, unknown>) => {
    const cust = Array.isArray(b.customers) ? b.customers[0] : b.customers;
    const svc = Array.isArray(b.services) ? b.services[0] : b.services;
    return {
      id: String(b.id),
      start_at: String(b.start_at),
      status: String(b.status),
      advance_due: Number(b.advance_due ?? 0),
      customer_name: (cust as { name?: string } | null)?.name,
      customer_phone: (cust as { phone?: string } | null)?.phone,
      service_name: (svc as { name?: string } | null)?.name,
    };
  });

  const convInputs: ConversationForNudge[] = (convs ?? []).map((c: Record<string, unknown>) => {
    const cust = Array.isArray(c.customers) ? c.customers[0] : c.customers;
    const msgs = Array.isArray(c.messages) ? c.messages : [];
    const lastMsg = msgs[msgs.length - 1] as { sender?: string; created_at?: string } | undefined;
    return {
      id: String(c.id),
      created_at: String(c.created_at),
      customer_name: (cust as { name?: string } | null)?.name,
      last_sender: lastMsg?.sender,
      last_message_at: lastMsg?.created_at,
    };
  });

  const proposals = generateNudgeProposals(bookingInputs, convInputs).filter(
    (p) => !existingTargets.has(p.target_id)
  );

  if (proposals.length === 0) return 0;

  const { error } = await supabase.from("mitra_nudges").insert(
    proposals.map((p) => ({
      merchant_id: merchantId,
      ...p,
    }))
  );

  return error ? 0 : proposals.length;
}
