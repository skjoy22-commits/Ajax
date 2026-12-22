"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ADMIN_NAV } from "@/lib/admin";

export interface AdminSearchItem { label: string; detail: string; href: string; kind: string }

export function AdminShell({ children, actorLabel, role, paymentsEnabled, counts, searchItems }: {
  children: React.ReactNode;
  actorLabel: string;
  role: string;
  paymentsEnabled: boolean;
  counts: Record<string, number>;
  searchItems: AdminSearchItem[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((value) => !value);
      }
      if (event.key === "Escape") { setPaletteOpen(false); setMobileOpen(false); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => { if (paletteOpen) inputRef.current?.focus(); }, [paletteOpen]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sections = ADMIN_NAV.flatMap((group) => group.items.map((item) => ({
      label: item.label, detail: `${group.group} · ${item.bn}`, href: item.href, kind: "Section",
    })));
    return [...sections, ...searchItems]
      .filter((item) => !q || `${item.label} ${item.detail} ${item.kind}`.toLowerCase().includes(q))
      .slice(0, 30);
  }, [query, searchItems]);

  const badge = (href: string) => {
    if (href === "/admin/orders") return counts.pending_orders;
    if (href === "/admin/support") return counts.open_tickets;
    if (href === "/admin") return (counts.pending_orders || 0) + (counts.open_tickets || 0);
    return 0;
  };
  const nav = (
    <nav aria-label="Ajax Admin" className="space-y-6">
      {ADMIN_NAV.map((group) => (
        <div key={group.group}>
          <p className="px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">{group.group}</p>
          <div className="mt-2 space-y-1">
            {group.items.map((item) => {
              const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
              const count = badge(item.href);
              return (
                <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)}
                  className={`flex min-h-10 items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass-500 ${active ? "bg-brass-500/12 text-white ring-1 ring-brass-500/25" : "text-zinc-400 hover:bg-white/[0.04] hover:text-white"}`}>
                  <span><span className="block font-medium">{item.label}</span><span className="block text-[11px] text-zinc-500">{item.bn}</span></span>
                  {count > 0 ? <span className="rounded-full bg-brass-500 px-2 py-0.5 text-[11px] font-bold text-black">{count}</span> : null}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#080a09] text-zinc-100">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-72 overflow-y-auto border-r border-white/[0.07] bg-[#0c0f0e] p-5 lg:block">
        <Link href="/admin" className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-brass-500 font-black text-black">অ</span>
          <span><span className="block font-bold tracking-tight">Ajax Admin</span><span className="block text-xs text-zinc-500">Platform operations</span></span>
        </Link>
        <button onClick={() => setPaletteOpen(true)} className="mt-6 flex min-h-11 w-full items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 text-sm text-zinc-400 hover:text-white">
          <span>Search merchants, orders…</span><kbd className="rounded-md border border-white/10 px-1.5 py-0.5 text-[11px]">Ctrl K</kbd>
        </button>
        <div className="mt-6">{nav}</div>
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 bg-black/70 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
          <div className="h-full w-[86%] max-w-sm overflow-y-auto bg-[#0c0f0e] p-5">
            <div className="mb-5 flex items-center justify-between">
              <strong>Ajax Admin</strong>
              <button aria-label="Close menu" onClick={() => setMobileOpen(false)} className="min-h-11 min-w-11 rounded-xl border border-white/10">×</button>
            </div>
            {nav}
          </div>
        </div>
      ) : null}

      <div className="lg:pl-72">
        <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#080a09]/90 backdrop-blur-xl">
          <div className="mx-auto flex min-h-16 max-w-[1500px] items-center gap-3 px-4 sm:px-6">
            <button aria-label="Open admin menu" onClick={() => setMobileOpen(true)} className="min-h-11 min-w-11 rounded-xl border border-white/10 lg:hidden">☰</button>
            <button onClick={() => setPaletteOpen(true)} className="min-h-11 flex-1 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 text-left text-sm text-zinc-500 lg:max-w-md">
              Search… <span className="float-right hidden sm:inline">Ctrl/Cmd + K</span>
            </button>
            <span className={`rounded-full border px-3 py-1 text-xs font-bold ${paymentsEnabled ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" : "border-amber-400/30 bg-amber-400/10 text-amber-300"}`}>
              Payment: {paymentsEnabled ? "ON" : "OFF"}
            </span>
            <div className="hidden text-right sm:block">
              <p className="max-w-44 truncate text-xs font-semibold text-zinc-200">{actorLabel}</p>
              <p className="text-[11px] uppercase tracking-wider text-zinc-500">{role}</p>
            </div>
          </div>
          {!paymentsEnabled ? (
            <div className="border-t border-amber-400/10 bg-amber-400/[0.06] px-4 py-2 text-center text-xs text-amber-200">
              Payment OFF — subscription orders are intent/verification records only; approval and activation remain blocked.
            </div>
          ) : null}
        </header>
        <main className="mx-auto max-w-[1500px] px-4 py-6 pb-24 sm:px-6 lg:pb-10">{children}</main>
      </div>

      <nav aria-label="Mobile admin" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-white/[0.08] bg-[#0c0f0e]/95 text-[11px] backdrop-blur lg:hidden">
        {[["/admin","Action"],["/admin/orders","Orders"],["/admin/support","Support"],["/admin/merchants","Merchants"],["/admin/settings","More"]].map(([href,label]) => (
          <Link key={href} href={href} className={`min-h-14 px-1 py-3 text-center ${pathname === href ? "font-bold text-brass-300" : "text-zinc-400"}`}>{label}</Link>
        ))}
      </nav>

      {paletteOpen ? (
        <div className="fixed inset-0 z-[60] bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Command palette" onClick={() => setPaletteOpen(false)}>
          <div className="mx-auto mt-16 max-w-2xl overflow-hidden rounded-2xl border border-white/10 bg-[#111514] shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <input ref={inputRef} value={query} onChange={(event) => setQuery(event.target.value)}
              placeholder="Merchant, order, ticket বা section খুঁজুন…"
              className="min-h-14 w-full border-b border-white/[0.08] bg-transparent px-5 text-base outline-none placeholder:text-zinc-500" />
            <div className="max-h-[60vh] overflow-y-auto p-2">
              {results.length === 0 ? <p className="p-5 text-sm text-zinc-400">কোনো ফলাফল নেই।</p> : results.map((item, index) => (
                <button key={`${item.href}-${index}`} onClick={() => { setPaletteOpen(false); router.push(item.href); }}
                  className="flex min-h-12 w-full items-center justify-between gap-4 rounded-xl px-3 py-2 text-left hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass-500">
                  <span><span className="block text-sm font-semibold text-white">{item.label}</span><span className="block text-xs text-zinc-500">{item.detail}</span></span>
                  <span className="text-[11px] uppercase tracking-wider text-zinc-500">{item.kind}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
