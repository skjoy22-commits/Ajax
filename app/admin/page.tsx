import Link from "next/link";
import { EmptyState, Notice, PageHeader, SetupRequired, StatusPill } from "@/components/admin/ui";
import { getAdminSnapshot, paymentReadiness } from "@/lib/admin-data";
import { activationStage, ageLabel, formatBdt, formatDateTime, merchantRiskFlags, orderRiskChecks } from "@/lib/admin";

type QueueItem = {
  key: string; title: string; meta: string; href: string; action: string;
  severity: "red" | "amber" | "blue"; pill: string;
};

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ success?: string; error?: string }> }) {
  const sp = await searchParams;
  const { snapshot, setupError, paymentsEnabled } = await getAdminSnapshot();
  if (!snapshot) return <><PageHeader eyebrow="Operate" title="Action Center" description="আজ যা করতে হবে, সেটাই সবার আগে।" /><SetupRequired message={setupError!} /></>;

  const now = new Date(snapshot.generated_at);
  const pending = snapshot.orders.filter((o) => o.status === "pending");
  const openTickets = snapshot.tickets.filter((t) => t.status === "open");
  const expiring = snapshot.orders.filter((o) => o.status === "active" && o.expires_at
    && new Date(o.expires_at).getTime() > now.getTime()
    && new Date(o.expires_at).getTime() - now.getTime() < 7 * 86400000);
  const risky = snapshot.merchants
    .map((merchant) => ({ merchant, flags: merchantRiskFlags(merchant, now) }))
    .filter((item) => item.flags.length > 0);

  const queue: QueueItem[] = [
    ...pending.map((order): QueueItem => {
      const fails = orderRiskChecks(order).filter((c) => c.state === "fail").length;
      return {
        key: `order-${order.id}`,
        title: `${order.merchant_name} · ${order.plan_id} order যাচাই বাকি`,
        meta: `${formatBdt(order.amount_bdt)} · ${ageLabel(order.submitted_at, now)} ধরে pending · ${fails ? `${fails}টি risk check fail` : "risk check পরিষ্কার"} · Payment OFF থাকলে approval blocked`,
        href: `/admin/orders?order=${order.id}`, action: "Order খুলুন",
        severity: fails ? "red" : "amber", pill: "pending",
      };
    }),
    ...openTickets.map((ticket): QueueItem => ({
      key: `ticket-${ticket.id}`,
      title: ticket.subject,
      meta: `${ticket.merchant_name} · ${ageLabel(ticket.created_at, now)} ধরে open · ${ticket.assigned_to ? `owner: ${ticket.assigned_to}` : "এখনো কেউ assign হয়নি"}`,
      href: `/admin/support?ticket=${ticket.id}`, action: "Reply দিন",
      severity: ticket.priority === "urgent" || ticket.priority === "high" ? "red" : "amber",
      pill: ticket.priority,
    })),
    ...expiring.map((order): QueueItem => ({
      key: `expiring-${order.id}`,
      title: `${order.merchant_name} subscription শেষ হতে চলেছে`,
      meta: `Expiry ${formatDateTime(order.expires_at)} · renewal follow-up দরকার`,
      href: "/admin/subscriptions?view=expiring", action: "Subscription দেখুন",
      severity: "blue", pill: "expiring",
    })),
    ...risky.slice(0, 4).map(({ merchant, flags }): QueueItem => ({
      key: `risk-${merchant.id}`,
      title: `${merchant.name} — ${flags[0]}`,
      meta: `${merchant.plan_id} plan · ${flags.length}টি signal · activation আটকে থাকলে merchant হারানোর ঝুঁকি`,
      href: `/admin/merchants/${merchant.id}`, action: "Merchant 360",
      severity: "blue", pill: merchant.plan_id,
    })),
  ].slice(0, 12);

  const readiness = paymentReadiness(paymentsEnabled, snapshot);
  const checks = [
    { label: "Admin access ও RBAC চালু", detail: `${snapshot.admins.filter((a) => a.active).length} জন active admin · আপনি ${snapshot.actor.role}`, done: true },
    { label: "Merchant data live", detail: `${snapshot.counts.merchants || 0}টি merchant database থেকে আসছে`, done: (snapshot.counts.merchants || 0) > 0 },
    { label: "Encryption key configured", detail: readiness.encryptionKeyConfigured ? "Secret encryption key সেট আছে" : "AJAX_SECRET_ENCRYPTION_KEY সেট করা নেই", done: readiness.encryptionKeyConfigured },
    { label: "Cron secret configured", detail: readiness.cronSecretConfigured ? "Background job secret সেট আছে" : "AJAX_CRON_SECRET সেট করা নেই", done: readiness.cronSecretConfigured },
    { label: "Manual payment number", detail: readiness.manualNumberConfigured ? "bKash/Nagad number configured" : "Payment চালুর আগে merchant number লাগবে", done: readiness.manualNumberConfigured },
    { label: "bKash checkout credentials", detail: readiness.bkashCheckoutConfigured ? "Checkout credential সেট আছে" : "Payment চালুর আগে credential লাগবে", done: readiness.bkashCheckoutConfigured },
  ];
  const doneCount = checks.filter((c) => c.done).length;

  const health = snapshot.health;
  const healthItems = [
    { label: "SMS queue", meta: `${health.sms_pending || 0} pending · ${health.sms_failed || 0} failed`, ok: Number(health.sms_failed || 0) === 0 },
    { label: "Suspended merchant", meta: `${health.suspended_merchants || 0}টি`, ok: Number(health.suspended_merchants || 0) === 0 },
    { label: "Mitra paused", meta: `${health.mitra_paused_merchants || 0}টি merchant`, ok: Number(health.mitra_paused_merchants || 0) === 0 },
    { label: "সর্বশেষ booking", meta: formatDateTime(String(health.latest_booking_at || "")), ok: Boolean(health.latest_booking_at) },
    { label: "সর্বশেষ audit entry", meta: formatDateTime(String(health.latest_audit_at || "")), ok: Boolean(health.latest_audit_at) },
  ];

  const funnelStages = ["Signed up", "Setup started", "Booking link ready", "First enquiry", "First booking", "Paid"];
  const funnel = funnelStages.map((label, step) => ({
    label,
    count: snapshot.merchants.filter((m) => activationStage(m).step >= step).length,
  }));
  const totalMerchants = snapshot.merchants.length;
  const planRows = snapshot.plans.map((plan) => ({
    label: plan.id,
    count: snapshot.merchants.filter((m) => m.plan_id === plan.id).length,
    price: formatBdt(plan.price_bdt),
  }));

  return (
    <>
      <Notice searchParams={sp} />
      <PageHeader
        eyebrow="Operate · আজকের কাজ"
        title="Action Center"
        description="আগে কাজ, পরে সংখ্যা। এখানে শুধু real database থেকে আসা actionable কাজই দেখানো হয় — Payment OFF থাকায় কোনো সাজানো MRR বা revenue দেখানো হয় না।"
        action={<Link href="/admin/orders?view=pending" className="ax-btn">Pending order যাচাই করুন</Link>}
      />

      {!paymentsEnabled || !snapshot.payments_enabled_db ? (
        <div className="ax-banner is-amber" role="status">
          <span className="ax-dot is-amber" style={{ marginTop: 6 }} aria-hidden="true" />
          <p><strong>Payment এখন OFF আছে।</strong> Subscription order শুধু intent ও verification record হিসেবে জমা হয়; approval এবং activation server ও database — দুই জায়গাতেই blocked। চালু করার আগে নিচের readiness checklist শেষ করুন।</p>
        </div>
      ) : null}

      <div className="ax-cols-2">
        <section className="ax-card is-flush" aria-label="Triage queue">
          <div className="ax-card-head">
            <div>
              <h2>আজ যা করতে হবে</h2>
              <p className="ax-card-sub">সবচেয়ে ঝুঁকিপূর্ণ ও পুরোনো কাজ আগে · সর্বশেষ যাচাই {formatDateTime(snapshot.generated_at)}</p>
            </div>
            <span className="ax-pill is-gold">{queue.length}টি কাজ</span>
          </div>
          {queue.length === 0 ? (
            <div style={{ padding: "0 18px 18px" }}>
              <EmptyState
                title="সব পরিষ্কার — queue খালি"
                detail={`${totalMerchants}টি merchant চলছে, কোনো pending order নেই, কোনো open support ticket নেই, ৭ দিনের মধ্যে কোনো subscription-ও শেষ হচ্ছে না। নতুন কাজ এলে এখানেই সবার আগে দেখা যাবে।`}
              />
            </div>
          ) : (
            <div className="ax-queue">
              {queue.map((item) => (
                <div key={item.key} className="ax-queue-row">
                  <span className={`ax-dot is-${item.severity}`} aria-hidden="true" />
                  <div className="ax-queue-main">
                    <p className="ax-queue-title">{item.title} <StatusPill value={item.pill} /></p>
                    <p className="ax-queue-meta">{item.meta}</p>
                  </div>
                  <Link href={item.href} className="ax-btn is-secondary is-sm">{item.action}</Link>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="ax-rail">
          <section className="ax-card" aria-label="Payment launch readiness">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
              <div>
                <h2>Payment launch readiness</h2>
                <p className="ax-card-sub">চালু করার আগে যা যা তৈরি থাকতে হবে</p>
              </div>
              <span className="ax-pill is-gold">{doneCount}/{checks.length}</span>
            </div>
            <div className="ax-progress" style={{ margin: "14px 0 8px" }} role="progressbar" aria-valuenow={doneCount} aria-valuemin={0} aria-valuemax={checks.length} aria-label="Readiness progress">
              <span style={{ width: `${checks.length ? (doneCount / checks.length) * 100 : 0}%` }} />
            </div>
            <div className="ax-checklist">
              {checks.map((check) => (
                <div key={check.label} className={`ax-check${check.done ? " is-done" : " is-warn"}`}>
                  <span className="ax-check-icon" aria-hidden="true">{check.done ? "✓" : "!"}</span>
                  <span>
                    <span className="ax-check-label">{check.label}</span>
                    <span className="ax-check-detail" style={{ display: "block" }}>{check.detail}</span>
                  </span>
                </div>
              ))}
            </div>
            <Link href="/admin/settings" className="ax-link" style={{ display: "inline-block", marginTop: 12 }}>Settings-এ বিস্তারিত দেখুন →</Link>
          </section>

          <section className="ax-card" aria-label="System health">
            <h2>System health</h2>
            <p className="ax-card-sub" style={{ marginBottom: 8 }}>Database থেকে সরাসরি পাওয়া signal — অনুমান নয়</p>
            <div className="ax-health">
              {healthItems.map((item) => (
                <div key={item.label} className="ax-health-item">
                  <span className={`ax-dot${item.ok ? "" : " is-amber"}`} aria-hidden="true" />
                  <span>{item.label}</span>
                  <span className="ax-health-meta">{item.meta}</span>
                </div>
              ))}
            </div>
            <Link href="/admin/health" className="ax-link" style={{ display: "inline-block", marginTop: 12 }}>System Health খুলুন →</Link>
          </section>
        </div>
      </div>

      <div className="ax-kpi-row" aria-label="Key numbers">
        <Link href="/admin/orders?view=pending" className="ax-kpi">
          <p className="ax-kpi-label">Pending orders</p>
          <p className="ax-kpi-value">{snapshot.counts.pending_orders || 0}</p>
          <p className="ax-kpi-detail">{formatBdt(snapshot.counts.pending_value_bdt)} pending intent value</p>
        </Link>
        <Link href="/admin/support" className="ax-kpi">
          <p className="ax-kpi-label">Open support</p>
          <p className="ax-kpi-value">{snapshot.counts.open_tickets || 0}</p>
          <p className="ax-kpi-detail">{openTickets.length === 0 ? "কোনো merchant উত্তরের অপেক্ষায় নেই" : "Merchant উত্তরের অপেক্ষায় আছে"}</p>
        </Link>
        <Link href="/admin/merchants" className="ax-kpi">
          <p className="ax-kpi-label">Merchants</p>
          <p className="ax-kpi-value">{snapshot.counts.merchants || 0}</p>
          <p className="ax-kpi-detail">{snapshot.counts.active_paid || 0}টি active paid subscription</p>
        </Link>
        <Link href="/admin/activation" className="ax-kpi">
          <p className="ax-kpi-label">শেষ ৩০ দিনের activity</p>
          <p className="ax-kpi-value">{snapshot.counts.bookings_30d || 0}</p>
          <p className="ax-kpi-detail">booking · {snapshot.counts.enquiries_30d || 0}টি enquiry</p>
        </Link>
      </div>

      <div className="ax-cols-2">
        <section className="ax-card" aria-label="Activation funnel">
          <h2>Activation funnel</h2>
          <p className="ax-card-sub" style={{ marginBottom: 16 }}>Signup থেকে paid পর্যন্ত — প্রতিটি ধাপে কতজন merchant পৌঁছেছে</p>
          <div className="ax-dist">
            {funnel.map((row, index) => (
              <div key={row.label} className="ax-dist-row">
                <span className="ax-dist-label">{row.label}</span>
                <span className="ax-dist-bar">
                  <span className={index === funnel.length - 1 ? "is-green" : index > 2 ? "is-blue" : ""}
                    style={{ width: `${totalMerchants ? Math.max(row.count ? 4 : 0, (row.count / totalMerchants) * 100) : 0}%` }} />
                </span>
                <span className="ax-dist-count">{row.count}</span>
              </div>
            ))}
          </div>
          <Link href="/admin/activation" className="ax-link" style={{ display: "inline-block", marginTop: 16 }}>Activation বিস্তারিত →</Link>
        </section>

        <section className="ax-card" aria-label="Plan distribution">
          <h2>Plan distribution</h2>
          <p className="ax-card-sub" style={{ marginBottom: 16 }}>কোন plan-এ কতজন merchant আছে এখন</p>
          <div className="ax-dist">
            {planRows.map((row) => (
              <div key={row.label} className="ax-dist-row">
                <span className="ax-dist-label" style={{ textTransform: "capitalize" }}>{row.label} · {row.price}</span>
                <span className="ax-dist-bar">
                  <span className={row.label === "free" ? "is-muted" : ""}
                    style={{ width: `${totalMerchants ? Math.max(row.count ? 4 : 0, (row.count / totalMerchants) * 100) : 0}%` }} />
                </span>
                <span className="ax-dist-count">{row.count}</span>
              </div>
            ))}
          </div>
          <Link href="/admin/plans" className="ax-link" style={{ display: "inline-block", marginTop: 16 }}>Plans ও entitlement →</Link>
        </section>
      </div>
    </>
  );
}
