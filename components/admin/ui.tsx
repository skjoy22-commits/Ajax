import Link from "next/link";

export function PageHeader({ eyebrow, title, description, action }: {
  eyebrow: string; title: string; description: string; action?: React.ReactNode;
}) {
  return (
    <div className="ax-page-head">
      <div className="ax-page-head-main">
        <p className="ax-eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="ax-principle">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const flush = className.includes("overflow-hidden") ? " is-flush" : "";
  return <section className={`ax-card${flush} ${className}`}>{children}</section>;
}

export function Stat({ label, value, detail, href }: { label: string; value: string | number; detail: string; href?: string }) {
  const body = (
    <>
      <p className="ax-kpi-label">{label}</p>
      <p className="ax-kpi-value">{value}</p>
      <p className="ax-kpi-detail">{detail}</p>
    </>
  );
  return href
    ? <Link href={href} className="ax-kpi">{body}</Link>
    : <div className="ax-kpi">{body}</div>;
}

const GREEN = ["active", "approved", "resolved", "pass", "paid", "sent", "enabled", "growth", "business"];
const AMBER = ["pending", "open", "unknown", "normal", "free", "expiring"];
const RED = ["rejected", "failed", "suspended", "urgent", "high", "fail", "expired"];
const BLUE = ["low", "closed", "technical", "billing"];
export function StatusPill({ value }: { value: string }) {
  const n = value.toLowerCase();
  const tone = GREEN.includes(n) ? " is-green" : AMBER.includes(n) ? " is-amber"
    : RED.includes(n) ? " is-red" : BLUE.includes(n) ? " is-blue" : "";
  return <span className={`ax-pill${tone}`}>{value.replaceAll("_", " ")}</span>;
}

export function EmptyState({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="ax-empty">
      <div className="ax-empty-mark" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
      </div>
      <h3>{title}</h3>
      <p>{detail}</p>
    </div>
  );
}

const NOTICE_MESSAGES = new Set([
  "Invalid order", "Payment OFF থাকায় approval/activation বন্ধ আছে",
  "Order decision সম্পন্ন হয়নি; permission/payment gate যাচাই করুন", "Order approved", "Order rejected with reason",
  "Invalid ticket", "Support update হয়নি", "Support ticket updated",
  "Invalid merchant", "Merchant action সম্পন্ন হয়নি", "Merchant updated and audited",
  "Feature flag update হয়নি", "Feature flag saved; enforcement status দেখুন",
  "Plan update হয়নি; owner permission ও confirmation যাচাই করুন", "Plan updated and audited",
  "Admin team update হয়নি; lockout protection থাকতে পারে", "Admin team updated and audited",
]);
export function Notice({ searchParams }: { searchParams: { success?: string; error?: string } }) {
  const raw = searchParams.success || searchParams.error;
  const message = raw ? (NOTICE_MESSAGES.has(raw) ? raw : searchParams.error ? "Action সম্পন্ন হয়নি।" : "Action সম্পন্ন হয়েছে।") : null;
  if (!message) return null;
  return <div role={searchParams.error ? "alert" : "status"} className={`ax-banner ${searchParams.error ? "is-red" : "is-green"}`}>{message}</div>;
}

export function SetupRequired({ message }: { message: string }) {
  return (
    <Card>
      <h2>Admin database setup বাকি</h2>
      <p className="ax-card-sub" style={{ fontSize: 13.5, marginTop: 6 }}>{message}</p>
      <ol style={{ marginTop: 14, paddingLeft: 20, display: "grid", gap: 6, color: "var(--muted)" }}>
        <li>Supabase backup ও preflight নিন।</li>
        <li><code>0023_platform_admin.sql</code> dry-run করে apply করুন।</li>
        <li>Platform admin হিসেবে login করে <code>/admin</code> QA করুন।</li>
        <li>Payment OFF অবস্থা আবার যাচাই করুন।</li>
      </ol>
    </Card>
  );
}

export const inputClass = "ax-input";
export const buttonClass = "ax-btn";
export const secondaryButtonClass = "ax-btn is-secondary";
export const tableClass = "ax-table";
export const thClass = "";
export const tdClass = "";
