import Link from "next/link";

export function PageHeader({ eyebrow, title, description, action }: {
  eyebrow: string; title: string; description: string; action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brass-400">{eyebrow}</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">{title}</h1>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-zinc-400">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-white/[0.08] bg-[#101413] shadow-[0_18px_50px_rgba(0,0,0,0.22)] ${className}`}>{children}</section>;
}

export function Stat({ label, value, detail, href }: { label: string; value: string | number; detail: string; href?: string }) {
  const body = (
    <>
      <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">{label}</p>
      <p className="nums mt-2 text-3xl font-bold tracking-tight text-white">{value}</p>
      <p className="mt-1 text-xs leading-5 text-zinc-500">{detail}</p>
    </>
  );
  return href ? <Link href={href} className="block rounded-2xl border border-white/[0.08] bg-[#101413] p-5 transition hover:border-brass-500/35">{body}</Link>
    : <div className="rounded-2xl border border-white/[0.08] bg-[#101413] p-5">{body}</div>;
}

export function StatusPill({ value }: { value: string }) {
  const normalized = value.toLowerCase();
  const tone = ["active","approved","resolved","pass","paid","sent","enabled"].includes(normalized)
    ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-300"
    : ["pending","open","unknown","normal"].includes(normalized)
      ? "border-amber-400/25 bg-amber-400/10 text-amber-300"
      : ["rejected","failed","suspended","urgent","high","fail"].includes(normalized)
        ? "border-red-400/25 bg-red-400/10 text-red-300"
        : "border-white/10 bg-white/[0.04] text-zinc-300";
  return <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-bold capitalize ${tone}`}>{value.replaceAll("_", " ")}</span>;
}

export function EmptyState({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] p-8 text-center">
      <p className="font-semibold text-zinc-200">{title}</p>
      <p className="mx-auto mt-1 max-w-xl text-sm leading-6 text-zinc-500">{detail}</p>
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
  return <div role="status" className={`mb-5 rounded-2xl border p-4 text-sm ${searchParams.error ? "border-red-400/25 bg-red-400/10 text-red-200" : "border-emerald-400/25 bg-emerald-400/10 text-emerald-200"}`}>{message}</div>;
}

export function SetupRequired({ message }: { message: string }) {
  return (
    <Card className="p-6">
      <p className="text-lg font-bold text-white">Admin database setup বাকি</p>
      <p className="mt-2 text-sm leading-6 text-zinc-400">{message}</p>
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-6 text-zinc-300">
        <li>Supabase backup/preflight নিন।</li>
        <li><code>0023_platform_admin.sql</code> dry-run করে apply করুন।</li>
        <li>Platform admin হিসেবে login করে <code>/admin</code> QA করুন।</li>
        <li>Payment OFF অবস্থা আবার যাচাই করুন।</li>
      </ol>
    </Card>
  );
}

export const inputClass = "min-h-11 w-full rounded-xl border border-white/[0.09] bg-[#090c0b] px-3 py-2 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-brass-500/60 focus:ring-2 focus:ring-brass-500/20";
export const buttonClass = "inline-flex min-h-11 items-center justify-center rounded-xl bg-brass-500 px-4 py-2 text-sm font-bold text-black transition hover:bg-brass-400 disabled:cursor-not-allowed disabled:opacity-45";
export const secondaryButtonClass = "inline-flex min-h-11 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.03] px-4 py-2 text-sm font-semibold text-zinc-200 transition hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-45";
export const tableClass = "min-w-full divide-y divide-white/[0.07] text-left text-sm";
export const thClass = "whitespace-nowrap px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-zinc-500";
export const tdClass = "whitespace-nowrap px-4 py-3 align-top text-zinc-300";
