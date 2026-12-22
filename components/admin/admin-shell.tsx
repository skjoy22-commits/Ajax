"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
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
  const drawerRef = useRef<HTMLDivElement>(null);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
  const paletteRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const drawerId = `ax-drawer-${uid}`;
  const paletteId = `ax-palette-${uid}`;
  const paletteListId = `ax-palette-list-${uid}`;

  const openDrawer = useCallback((trigger?: HTMLElement | null) => {
    triggerRef.current = trigger ?? (document.activeElement as HTMLElement | null);
    setMobileOpen(true);
  }, []);
  const openPalette = useCallback((trigger?: HTMLElement | null) => {
    triggerRef.current = trigger ?? (document.activeElement as HTMLElement | null);
    setCursor(0);
    setPaletteOpen(true);
  }, []);
  const closeDrawer = useCallback(() => setMobileOpen(false), []);
  const closePalette = useCallback(() => setPaletteOpen(false), []);

  // Scroll lock while drawer or palette is open (compensate scrollbar width).
  useEffect(() => {
    if (!mobileOpen && !paletteOpen) return;
    const { body, documentElement } = document;
    const prevOverflow = body.style.overflow;
    const prevPadding = body.style.paddingRight;
    const scrollbar = window.innerWidth - documentElement.clientWidth;
    body.style.overflow = "hidden";
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
    return () => { body.style.overflow = prevOverflow; body.style.paddingRight = prevPadding; };
  }, [mobileOpen, paletteOpen]);

  // Initial focus inside the dialog; return focus to the trigger on close.
  const wasOpenRef = useRef(false);
  const returnFocus = useCallback(() => {
    if (!wasOpenRef.current) return; // never steal focus on mount
    wasOpenRef.current = false;
    const target = triggerRef.current?.isConnected ? triggerRef.current : menuBtnRef.current;
    target?.focus?.();
  }, []);
  useEffect(() => { if (mobileOpen || paletteOpen) wasOpenRef.current = true; }, [mobileOpen, paletteOpen]);
  useEffect(() => {
    if (mobileOpen) drawerCloseRef.current?.focus();
    else if (!paletteOpen) returnFocus();
  }, [mobileOpen, paletteOpen, returnFocus]);
  useEffect(() => {
    if (paletteOpen) inputRef.current?.focus();
    else if (!mobileOpen) returnFocus();
  }, [paletteOpen, mobileOpen, returnFocus]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (paletteOpen) closePalette(); else openPalette();
      }
      if (event.key === "Escape") {
        if (paletteOpen) closePalette();
        else if (mobileOpen) closeDrawer();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paletteOpen, mobileOpen, openPalette, closePalette, closeDrawer]);

  // Keep Tab inside the open dialog.
  const trapTab = (event: React.KeyboardEvent, container: HTMLElement | null) => {
    if (event.key !== "Tab" || !container) return;
    const focusable = Array.from(container.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )).filter((el) => el.offsetParent !== null || el === document.activeElement);
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };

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

  const renderNav = (idPrefix: string, label: string) => (
    <nav aria-label={label} className="ax-nav">
      {ADMIN_NAV.map((group) => {
        const open = !closedGroups[group.group];
        return (
          <div key={group.group} className="ax-nav-group">
            <button type="button" className="ax-nav-group-head" aria-expanded={open}
              aria-controls={`${idPrefix}-${group.group.replace(/\s+/g, "-").toLowerCase()}`}
              onClick={() => setClosedGroups((s) => ({ ...s, [group.group]: open }))}>
              <span>{group.group}</span>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="m6 9 6 6 6-6" /></svg>
            </button>
            {open ? (
              <div className="ax-nav-items" id={`${idPrefix}-${group.group.replace(/\s+/g, "-").toLowerCase()}`}>
                {group.items.map((item) => {
                  const count = badge(item.href);
                  return (
                    <Link key={item.href} href={item.href} onClick={closeDrawer}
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
    <Link href="/admin" className="ax-brand" onClick={closeDrawer}>
      <span className="ax-brand-mark" aria-hidden="true">অ</span>
      <span>
        <span className="ax-brand-name">Ajax</span>
        <span className="ax-brand-sub" style={{ display: "block" }}>Operator Console</span>
      </span>
    </Link>
  );

  const renderFoot = (withActor: boolean) => (
    <div className="ax-sidebar-foot">
      {withActor ? (
        <div className="ax-env-line ax-drawer-actor">
          <span className="ax-avatar" aria-hidden="true">{actorLabel.charAt(0).toUpperCase()}</span>
          <span className="ax-drawer-actor-meta">
            <span className="ax-profile-name">{actorLabel}</span>
            <span className="ax-profile-role">{role === "owner" ? "Owner" : role}</span>
          </span>
        </div>
      ) : null}
      <div className="ax-env-line">
        <span className={`ax-dot${paymentsEnabled ? "" : " is-amber"}`} aria-hidden="true" />
        <span>Production · Payment {paymentsEnabled ? "ON" : "OFF"}</span>
      </div>
      <button type="button" aria-haspopup="dialog" aria-expanded={paletteOpen} aria-controls={paletteId}
        onClick={(e) => { closeDrawer(); openPalette(e.currentTarget); }}
        className="ax-env-line ax-sidebar-search">
        <span>দ্রুত খুঁজুন</span><kbd className="ax-kbd">Ctrl K</kbd>
      </button>
    </div>
  );

  return (
    <div className="admin-console">
      <div className="ax-shell">
        <aside className="ax-sidebar">
          {brand}
          {renderNav(`ax-nav-${uid}`, "Ajax Admin")}
          {renderFoot(false)}
        </aside>

        {mobileOpen ? (
          <div className="ax-drawer" onClick={closeDrawer}>
            <div ref={drawerRef} id={drawerId} className="ax-drawer-panel" role="dialog" aria-modal="true"
              aria-label="Admin menu" onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => trapTab(e, drawerRef.current)}>
              <div className="ax-drawer-head">
                {brand}
                <button ref={drawerCloseRef} type="button" aria-label="Close menu" onClick={closeDrawer} className="ax-icon-btn">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
                </button>
              </div>
              {renderNav(`ax-drawer-nav-${uid}`, "Admin menu")}
              {renderFoot(true)}
            </div>
          </div>
        ) : null}

        <div className="ax-main">
          <header className="ax-topbar">
            <div className="ax-topbar-inner">
              <button ref={menuBtnRef} type="button" aria-label="Open admin menu" aria-haspopup="dialog" aria-expanded={mobileOpen}
                aria-controls={drawerId} onClick={(e) => openDrawer(e.currentTarget)} className="ax-menu-btn">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
              </button>
              <span className="ax-env-pill"><span className="ax-dot" aria-hidden="true" />Production</span>
              <button type="button" className="ax-search" aria-haspopup="dialog" aria-expanded={paletteOpen}
                aria-controls={paletteId} onClick={(e) => openPalette(e.currentTarget)} aria-label="Search merchants, orders, tickets">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
                <span>Merchant, order, ticket খুঁজুন…</span>
                <kbd className="ax-kbd">Ctrl K</kbd>
              </button>
              <span className="ax-topbar-spacer" />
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
        {([["/admin", "Action"], ["/admin/orders", "Orders"], ["/admin/support", "Support"], ["/admin/merchants", "Merchants"]] as const).map(([href, label]) => (
          <Link key={href} href={href} className={isActive(href) ? "is-active" : ""}
            aria-current={isActive(href) ? "page" : undefined}>
            <Icon href={href} size={20} />
            {label}
            {badge(href) > 0 ? <span className="ax-badge">{badge(href)}</span> : null}
          </Link>
        ))}
        <button type="button" aria-label="More admin sections" aria-haspopup="dialog" aria-expanded={mobileOpen}
          aria-controls={drawerId} onClick={(e) => openDrawer(e.currentTarget)}
          className={!["/admin", "/admin/orders", "/admin/support", "/admin/merchants"].some((href) => isActive(href)) ? "is-active" : ""}>
          <Icon href="/admin/settings" size={20} />
          More
        </button>
      </nav>

      {paletteOpen ? (
        <div className="ax-overlay" onClick={closePalette}>
          <div ref={paletteRef} id={paletteId} className="ax-palette" role="dialog" aria-modal="true"
            aria-label="Command palette" onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => trapTab(e, paletteRef.current)}>
            <div className="ax-palette-head">
            <input ref={inputRef} value={query} type="search" autoComplete="off"
              role="combobox" aria-expanded="true" aria-controls={paletteListId}
              aria-activedescendant={results[cursor] ? `${paletteListId}-${cursor}` : undefined}
              onChange={(e) => { setQuery(e.target.value); setCursor(0); }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); setCursor((c) => Math.min(c + 1, results.length - 1)); }
                if (e.key === "ArrowUp") { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
                if (e.key === "Enter" && results[cursor]) { closePalette(); router.push(results[cursor].href); }
              }}
              placeholder="Merchant, order, ticket বা section খুঁজুন…" aria-label="Command palette search" />
            <button type="button" aria-label="Close search" onClick={closePalette} className="ax-icon-btn ax-palette-close">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
            </div>
            <div className="ax-palette-list" id={paletteListId} role="listbox" aria-label="Search results">
              {results.length === 0
                ? <p style={{ padding: 18, color: "var(--muted)" }}>কোনো ফলাফল নেই। অন্য নামে খুঁজে দেখুন।</p>
                : results.map((item, index) => (
                  <button key={`${item.href}-${index}`} type="button" id={`${paletteListId}-${index}`}
                    role="option" aria-selected={index === cursor}
                    className={`ax-palette-item${index === cursor ? " is-cursor" : ""}`}
                    onMouseEnter={() => setCursor(index)}
                    onClick={() => { closePalette(); router.push(item.href); }}>
                    <span className="ax-palette-item-main">{item.label}<small>{item.detail}</small></span>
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
