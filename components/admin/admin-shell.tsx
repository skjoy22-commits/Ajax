"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ADMIN_NAV } from "@/lib/admin";

export interface AdminSearchItem { label: string; detail: string; href: string; kind: string }

const ICONS: Record<string, React.ReactNode> = {
  "/admin": <path d="M13 2 4.5 13.5H11L9.5 22 19 10h-6.5L13 2Z" />,
  "/admin/orders": <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18" /></>,
  "/admin/merchants": <><path d="M4 21V8l8-5 8 5v13" /><path d="M9 21v-6h6v6" /></>,
  "/admin/support": <><path d="M21 12a8 8 0 0 1-8 8H4l-1 1V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8Z" /></>,
  "/admin/activation": <path d="M5 21c8 0 14-6 14-14V3l-4 4c-6 0-10 4-10 10v4Z" />,
  "/admin/subscriptions": <><path d="M21 12a9 9 0 1 1-2.6-6.4" /><path d="M21 3v6h-6" /></>,
  "/admin/invoices": <><path d="M6 2h9l5 5v15H6Z" /><path d="M14 2v6h6M9 13h6M9 17h6" /></>,
  "/admin/revenue": <path d="M4 20V10M10 20V4M16 20v-8M22 20H2" />,
  "/admin/usage": <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 3" /></>,
  "/admin/plans": <><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 13 9 5 9-5" /></>,
  "/admin/flags": <path d="M5 21V4h12l-2.5 4L17 12H5" />,
  "/admin/integrations": <><circle cx="6" cy="6" r="3" /><circle cx="18" cy="18" r="3" /><path d="M8.5 8.5 15.5 15.5" /></>,
  "/admin/health": <path d="M3 12h4l2.5-6 4 12L16 12h5" />,
  "/admin/audit": <><path d="M6 2h9l5 5v15H6Z" /><path d="M9 12h7M9 16h7" /></>,
  "/admin/team": <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.2 3.4-5 6.5-5s5.7 1.8 6.5 5M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 15.3c1.6.7 2.7 2.2 3 4.7" /></>,
  "/admin/settings": <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1" /></>,
};

function Icon({ href, size = 18 }: { href: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[href] ?? <circle cx="12" cy="12" r="8" />}
    </svg>
  );
}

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
  const [cursor, setCursor] = useState(0);
  const [closedGroups, setClosedGroups] = useState<Record<string, boolean>>({});
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCursor(0); setPaletteOpen((v) => !v);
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
    if (href === "/admin/orders") return counts.pending_orders || 0;
    if (href === "/admin/support") return counts.open_tickets || 0;
    if (href === "/admin") return (counts.pending_orders || 0) + (counts.open_tickets || 0);
    return 0;
  };
  const queueCount = (counts.pending_orders || 0) + (counts.open_tickets || 0);
  const isActive = (href: string) => href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);

  const nav = (
    <nav aria-label="Ajax Admin" className="ax-nav">
      {ADMIN_NAV.map((group) => {
        const open = !closedGroups[group.group];
        return (
          <div key={group.group} className="ax-nav-group">
            <button type="button" className="ax-nav-group-head" aria-expanded={open}
              onClick={() => setClosedGroups((s) => ({ ...s, [group.group]: open }))}>
              <span>{group.group}</span>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="m6 9 6 6 6-6" /></svg>
            </button>
            {open ? (
              <div className="ax-nav-items">
                {group.items.map((item) => {
                  const count = badge(item.href);
                  return (
                    <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)}
                      className={`ax-nav-item${isActive(item.href) ? " is-active" : ""}`}
                      aria-current={isActive(item.href) ? "page" : undefined}>
                      <Icon href={item.href} />
                      <span className="ax-nav-label">{item.label}<small>{item.bn}</small></span>
                      {count > 0 ? <span className="ax-badge">{count}</span> : null}
                    </Link>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      })}
    </nav>
  );

  const brand = (
    <Link href="/admin" className="ax-brand" onClick={() => setMobileOpen(false)}>
      <span className="ax-brand-mark" aria-hidden="true">অ</span>
      <span>
        <span className="ax-brand-name">Ajax</span>
        <span className="ax-brand-sub" style={{ display: "block" }}>Operator Console</span>
      </span>
    </Link>
  );

  const sidebarFoot = (
    <div className="ax-sidebar-foot">
      <div className="ax-env-line">
        <span className={`ax-dot${paymentsEnabled ? "" : " is-amber"}`} aria-hidden="true" />
        <span>Production · Payment {paymentsEnabled ? "ON" : "OFF"}</span>
      </div>
      <button type="button" onClick={() => { setMobileOpen(false); setCursor(0); setPaletteOpen(true); }}
        className="ax-env-line" style={{ background: "none", border: 0, padding: 0, cursor: "pointer", color: "inherit", font: "inherit", textAlign: "left" }}>
        <span>দ্রুত খুঁজুন</span><kbd className="ax-kbd">Ctrl K</kbd>
      </button>
    </div>
  );

  return (
    <div className="admin-console">
      <div className="ax-shell">
        <aside className="ax-sidebar">
          {brand}
          {nav}
          {sidebarFoot}
        </aside>

        {mobileOpen ? (
          <div className="ax-drawer" role="dialog" aria-modal="true" aria-label="Admin menu" onClick={() => setMobileOpen(false)}>
            <div className="ax-drawer-panel" onClick={(e) => e.stopPropagation()}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingRight: 14 }}>
                {brand}
                <button type="button" aria-label="Close menu" onClick={() => setMobileOpen(false)} className="ax-bell">×</button>
              </div>
              {nav}
              {sidebarFoot}
            </div>
          </div>
        ) : null}

        <div className="ax-main">
          <header className="ax-topbar">
            <div className="ax-topbar-inner">
              <button type="button" aria-label="Open admin menu" onClick={() => setMobileOpen(true)} className="ax-menu-btn">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
              </button>
              <span className="ax-env-pill"><span className="ax-dot" aria-hidden="true" />Production</span>
              <button type="button" className="ax-search" onClick={() => { setCursor(0); setPaletteOpen(true); }} aria-label="Search merchants, orders, tickets">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
                <span>Merchant, order, ticket খুঁজুন…</span>
                <kbd className="ax-kbd">Ctrl K</kbd>
              </button>
              <span style={{ flex: 1 }} />
              <span className={`ax-pay-pill${paymentsEnabled ? " is-on" : ""}`}>
                <span className={`ax-dot${paymentsEnabled ? "" : " is-red"}`} aria-hidden="true" />
                Payment {paymentsEnabled ? "ON" : "OFF"}
              </span>
              <button type="button" className="ax-bell" aria-label={`Action queue: ${queueCount} item`}
                onClick={() => router.push("/admin")}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M18 9a6 6 0 1 0-12 0c0 6-2.5 7-2.5 7h17S18 15 18 9ZM10 20a2.2 2.2 0 0 0 4 0" /></svg>
                {queueCount > 0 ? <span className="ax-badge">{queueCount}</span> : null}
              </button>
              <div className="ax-profile">
                <span className="ax-avatar" aria-hidden="true">{actorLabel.charAt(0).toUpperCase()}</span>
                <span className="ax-profile-meta">
                  <span className="ax-profile-name" style={{ display: "block" }}>{actorLabel}</span>
                  <span className="ax-profile-role" style={{ display: "block" }}>{role === "owner" ? "Owner" : role}</span>
                </span>
              </div>
            </div>
          </header>
          <main className="ax-content">{children}</main>
        </div>
      </div>

      <nav aria-label="Mobile admin" className="ax-bottom-nav">
        {([["/admin", "Action"], ["/admin/orders", "Orders"], ["/admin/support", "Support"], ["/admin/merchants", "Merchants"], ["/admin/settings", "More"]] as const).map(([href, label]) => (
          <Link key={href} href={href} className={isActive(href) && href !== "/admin/settings" || pathname === href ? "is-active" : ""}>
            <Icon href={href} size={20} />
            {label}
            {badge(href) > 0 ? <span className="ax-badge">{badge(href)}</span> : null}
          </Link>
        ))}
      </nav>

      {paletteOpen ? (
        <div className="ax-overlay" role="dialog" aria-modal="true" aria-label="Command palette" onClick={() => setPaletteOpen(false)}>
          <div className="ax-palette" onClick={(e) => e.stopPropagation()}>
            <input ref={inputRef} value={query}
              onChange={(e) => { setQuery(e.target.value); setCursor(0); }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); setCursor((c) => Math.min(c + 1, results.length - 1)); }
                if (e.key === "ArrowUp") { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
                if (e.key === "Enter" && results[cursor]) { setPaletteOpen(false); router.push(results[cursor].href); }
              }}
              placeholder="Merchant, order, ticket বা section খুঁজুন…" aria-label="Command palette search" />
            <div className="ax-palette-list">
              {results.length === 0
                ? <p style={{ padding: 18, color: "var(--muted)" }}>কোনো ফলাফল নেই। অন্য নামে খুঁজে দেখুন।</p>
                : results.map((item, index) => (
                  <button key={`${item.href}-${index}`} type="button"
                    className={`ax-palette-item${index === cursor ? " is-cursor" : ""}`}
                    onMouseEnter={() => setCursor(index)}
                    onClick={() => { setPaletteOpen(false); router.push(item.href); }}>
                    <span>{item.label}<small>{item.detail}</small></span>
                    <span className="ax-palette-kind">{item.kind}</span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
