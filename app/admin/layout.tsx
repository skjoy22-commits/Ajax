import { connection } from "next/server";
import "./admin.css";
import { AdminShell, type AdminSearchItem } from "@/components/admin/admin-shell";
import { getAdminSnapshot } from "@/lib/admin-data";
import { maskEmail, maskTrxId } from "@/lib/admin";
import { getIndustryLabel } from "@/lib/vertical";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await connection(); // request-time only: age/Date rendering must never prerender
  const { snapshot, paymentsEnabled } = await getAdminSnapshot();
  const searchItems: AdminSearchItem[] = snapshot ? [
    ...snapshot.merchants.map((merchant) => ({
      label: merchant.name,
      detail: `${getIndustryLabel(merchant.business_type, "bn")} · ${merchant.plan_id} · ${maskEmail(merchant.owner_email)}`,
      href: `/admin/merchants/${merchant.id}`,
      kind: "Merchant",
    })),
    ...snapshot.orders.map((order) => ({
      label: `${order.merchant_name} · ${order.plan_id}`,
      detail: `${order.status} · TrxID ${maskTrxId(order.trx_id)}`,
      href: `/admin/orders?order=${order.id}`,
      kind: "Order",
    })),
    ...snapshot.tickets.map((ticket) => ({
      label: ticket.subject,
      detail: `${ticket.merchant_name} · ${ticket.status} · ${ticket.priority}`,
      href: `/admin/support?ticket=${ticket.id}`,
      kind: "Ticket",
    })),
  ] : [];
  return (
    <AdminShell
      actorLabel={snapshot ? maskEmail(snapshot.actor.email) : "Platform admin"}
      role={snapshot?.actor.role ?? "admin"}
      paymentsEnabled={paymentsEnabled && Boolean(snapshot?.payments_enabled_db)}
      counts={snapshot?.counts ?? {}}
      searchItems={searchItems}
    >
      {children}
    </AdminShell>
  );
}
