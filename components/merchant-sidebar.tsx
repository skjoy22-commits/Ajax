"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BusinessSwitcher } from "./business-switcher";
import { getIndustryLabel, type VerticalLabels } from "@/lib/vertical";

interface MerchantSummary {
  id: string;
  name: string;
  slug: string;
  business_type?: string | null;
}

interface MerchantSidebarProps {
  currentMerchant: MerchantSummary;
  merchants: MerchantSummary[];
  brandMark: string;
  dict?: Record<string, string>;
  /** Industry (vertical) labels — drives menu names + module visibility */
  verticalLabels?: VerticalLabels;
  servicesCount: number;
  hoursCount: number;
  contactsCount: number;
  paymentsEnabled?: boolean;
  isPlatformAdmin?: boolean;
  locale?: "bn" | "en";
  onSignOut: () => Promise<void>;
}

/** Generic fallback keeps the sidebar working if no vertical labels are passed */
const FALLBACK_LABELS: VerticalLabels = {
  id: "general_service",
  name: "Service Business",
  tagline: "Your daily work at a glance",
  service: "Service",
  servicePlural: "Services",
  booking: "Booking",
  bookingPlural: "Bookings",
  customer: "Customer",
  customerPlural: "Customers",
  allCustomers: "All contacts",
  todayBookings: "Today's bookings",
  bookingLink: "Booking link",
  countLabel: "bookings",
  noBookingToday: "No bookings today.",
  noBookingsDay: "No bookings on this day.",
  chooseService: "1. Choose a Service",
  instantBooking: "Instant Booking",
  bookAnother: "← Book another appointment",
  viewBookingLink: "View Booking Link ↗",
  bookingHoursNav: "Booking Hours",
  bookingSettingsTitle: "Booking Settings",
  availabilityIntro:
    "Customers and Mitra only see free slots inside your open hours. Untick a day to close it.",
  bookedConfirmed: "Your booking is confirmed!",
  mitraPersona:
    "You manage the daily schedule of a service business — bookings, clients and follow-ups.",
  faqSeeds: ["How do I book a slot?", "What are your prices?", "Where are you located?"],
  isBn: false,
  showCourses: true,
};

export function MerchantSidebar({
  currentMerchant,
  merchants,
  brandMark,
  dict,
  verticalLabels,
  servicesCount,
  hoursCount,
  contactsCount,
  paymentsEnabled = false,
  isPlatformAdmin = false,
  locale = "en",
  onSignOut,
}: MerchantSidebarProps) {
  const vl = verticalLabels ?? FALLBACK_LABELS;
  const L = (key: string, fallback: string) => dict?.[key] || fallback;
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<
    Array<{ id: string; title: string; desc: string; time: string; unread: boolean }>
  >([]);
  const [showMore, setShowMore] = useState(true);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  // Mobile drawer: lock body scroll, move focus in, Escape closes and
  // returns focus to the menu button. Desktop sidebar is unaffected.
  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [mobileOpen]);

  // Collapsed icon-rail is a desktop-only state; phones get full labels.
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const apply = () => {
      if (mq.matches) setCollapsed(false);
    };
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  // Route change always closes the drawer (covers links without onClick).
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setMobileOpen(false);
  }

  // Keyboard shortcut listener for Ctrl+K or Cmd+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setShowSearchModal((prev) => !prev);
      }
      if (e.key === "Escape") {
        setShowSearchModal(false);
        setShowNotifications(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Submenu accordion expansion states (matching Dakio screenshots 1-8)
  const [openSubmenu, setOpenSubmenu] = useState<string | null>(() => {
    if (pathname.startsWith("/merchant/services")) return "services";
    if (pathname.startsWith("/merchant/contacts")) return "contacts";
    if (pathname.startsWith("/merchant/inbox")) return "inbox";
    if (pathname.startsWith("/merchant/billing")) return "billing";
    if (pathname.startsWith("/merchant/mitra") || pathname.startsWith("/merchant/decisions")) return "mitra";
    if (pathname.startsWith("/merchant/accounting")) return "accounting";
    if (pathname.startsWith("/merchant/campaigns")) return "campaigns";
    return null;
  });

  const toggleSubmenu = (menu: string) => {
    setOpenSubmenu((prev) => (prev === menu ? null : menu));
  };

  // Readiness steps: 9 steps like Dakio "First Client 0/9"
  const stepItems = [
    Boolean(currentMerchant.name),
    hoursCount > 0,
    servicesCount > 0,
    servicesCount > 1,
    true, // AI default setup
    contactsCount > 0,
    true, // Link live
    true, // QR generated
    false, // First client booking
  ];
  const completedCount = stepItems.filter(Boolean).length;

  const searchItems = [
                { name: "Home Dashboard", href: "/merchant", icon: "🏠", category: "Workspace" },
                ...(isPlatformAdmin
                  ? [{ name: "Platform Admin Panel", href: "/admin", icon: "🛡️", category: "Admin" }]
                  : []),
                { name: "Mitra AI Knowledge Base & FAQ", href: "/merchant/mitra", icon: "✨", category: "AI" },
                { name: "Mitra Supervision & Decisions", href: "/merchant/decisions", icon: "⚖️", category: "AI" },
                { name: vl.allCustomers, href: "/merchant/contacts", icon: "👥", category: "CRM" },
                { name: "Custom Fields", href: "/merchant/contacts/fields", icon: "📝", category: "CRM" },
                { name: "Enquiry Form", href: "/merchant/contacts/enquiry", icon: "📋", category: "CRM" },
                { name: "Deals Pipeline (Sales Kanban)", href: "/merchant/pipeline", icon: "📊", category: "Sales" },
                { name: vl.isBn ? `${vl.servicePlural} ক্যাটালগ` : `${vl.servicePlural} & Catalog`, href: "/merchant/services", icon: "🛎️", category: "Catalog" },
                { name: "Set up with Mitra", href: "/merchant/services/setup", icon: "🪄", category: "Catalog" },
                { name: vl.isBn ? `${vl.bookingPlural} ও শিডিউল` : `${vl.bookingPlural} & Schedule`, href: "/merchant/bookings", icon: "📅", category: "Schedule" },
                { name: "Inbox & Messages", href: "/merchant/inbox", icon: "💬", category: "Messages" },
                { name: "Media Library & Uploads", href: "/merchant/media", icon: "🖼️", category: "Content" },
                { name: "Courses & Academy", href: "/merchant/courses", icon: "🎓", category: "Education" },
                { name: "Comments & Social Feed", href: "/merchant/comments", icon: "🗨️", category: "Community" },
                { name: "Accounting & Ledger", href: "/merchant/accounting", icon: "📒", category: "Finance" },
                { name: "Invoices & Receipts", href: "/merchant/invoices", icon: "🧾", category: "Finance" },
                { name: "Social & Content Calendar", href: "/merchant/social", icon: "🗓️", category: "Marketing" },
                { name: "Content Studio (AI Copywriter)", href: "/merchant/content-studio", icon: "✍️", category: "Marketing" },
                { name: "Ads Studio (Meta & Google)", href: "/merchant/ads-studio", icon: "📢", category: "Marketing" },
                { name: "Marketing Campaigns & Coupons", href: "/merchant/campaigns", icon: "🏷️", category: "Marketing" },
                { name: "Billing & Plans", href: "/merchant/billing", icon: "💳", category: "Account" },
                { name: vl.isBn ? `${vl.bookingHoursNav} ও সেটিংস` : `${vl.bookingHoursNav} & Settings`, href: "/merchant/booking-settings", icon: "⏰", category: "Settings" },
                { name: "QR Codes Generator", href: "/merchant/qr", icon: "🏁", category: "Tools" },
                { name: "Support Desk", href: "/merchant/support", icon: "🛟", category: "Help" },
                { name: "Store Settings", href: "/merchant/settings", icon: "⚙️", category: "Settings" },
  ];
  const normalizedSearch = searchQuery.trim().toLowerCase();
  const searchResults = searchItems.filter(
    (item) =>
      (vl.showCourses || item.href !== "/merchant/courses") &&
      (item.name.toLowerCase().includes(normalizedSearch) ||
        item.category.toLowerCase().includes(normalizedSearch))
  );
  const coursesSearchBlocked =
    !vl.showCourses &&
    normalizedSearch.length > 0 &&
    ("courses academy education".includes(normalizedSearch) ||
      normalizedSearch.includes("course") ||
      normalizedSearch.includes("academy"));


  return (
    <>
      {/* Mobile Header Bar */}
      <div className="md:hidden flex w-full items-center justify-between gap-2 bg-[#121815] border-b border-ink-800 px-3 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] sticky top-0 z-40 text-zinc-100 shadow-sm">
        <div className="flex items-center gap-2.5">
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-white/10"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            aria-controls="merchant-sidebar"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <div className="flex min-w-0 items-center gap-2 font-black tracking-tight">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brass-500 text-xs font-black text-ink-900 shadow-xs">
              {brandMark}
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block max-w-[4.25rem] truncate text-sm min-[360px]:max-w-28 text-zinc-100 font-bold min-[430px]:max-w-44" title={currentMerchant.name}>{currentMerchant.name}</span>
              <span className="block max-w-[4.25rem] truncate text-[11px] min-[360px]:max-w-28 font-semibold text-brass-300 min-[430px]:max-w-44" title={getIndustryLabel(currentMerchant.business_type, locale)}>{getIndustryLabel(currentMerchant.business_type, locale)}</span>
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isPlatformAdmin && (
            <Link
              href="/admin"
              className="inline-flex min-h-11 items-center rounded-lg border border-brass-500/40 bg-brass-500/15 px-2.5 py-1.5 text-xs font-bold text-brass-300"
            >
              Admin
            </Link>
          )}
          <Link
            href={`/b/${currentMerchant.slug}`}
            target="_blank"
            className="inline-flex min-h-11 items-center whitespace-nowrap text-xs bg-ink-800/90 border border-ink-700/80 px-2.5 py-1.5 rounded-lg text-brass-400 font-semibold hover:bg-ink-700"
          >
            {L("dash.storeLink", "Store ↗")}
          </Link>
        </div>
      </div>

      {/* Mobile Backdrop */}
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close menu"
          className="fixed inset-0 z-40 bg-black/60 md:hidden backdrop-blur-xs"
          onClick={() => {
            setMobileOpen(false);
            menuButtonRef.current?.focus();
          }}
        />
      )}

      {/* Left Sidebar */}
      <aside
        id="merchant-sidebar"
        aria-label="Merchant navigation"
        className={`fixed inset-y-0 left-0 z-50 flex w-[min(18rem,calc(100vw-3rem))] flex-col bg-[#121815] border-r border-ink-800/90 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-zinc-100 transition-all duration-200 select-none ${collapsed ? "md:w-20" : "md:w-64"
          } ${mobileOpen ? "visible translate-x-0" : "invisible -translate-x-full md:visible md:translate-x-0"
          }`}
      >
        {/* Top Branding & Expand/Collapse Toggle */}
        <div className="flex h-16 items-center justify-between px-4 border-b border-ink-800/80">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brass-500 text-xs font-black text-ink-900 shrink-0 shadow-xs">
              {brandMark}
            </span>
            {!collapsed && (
              <div className="flex items-baseline gap-1.5">
                <span className="text-lg font-black tracking-tight text-zinc-100">ajax</span>
                <span className="text-[10px] font-bold text-brass-400 uppercase tracking-widest">PRO</span>
              </div>
            )}
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => {
              setMobileOpen(false);
              menuButtonRef.current?.focus();
            }}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-zinc-200 hover:bg-white/10 md:hidden"
            aria-label="Close menu"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
          <button
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            className="hidden md:flex h-11 w-11 items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/5 transition-colors"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <svg
              className={`w-4 h-4 transition-transform ${collapsed ? "rotate-180" : ""}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
            </svg>
          </button>
        </div>

        {/* Search Bar & Notification Bell (Dakio Top Nav Header in Sidebar) */}
        {!collapsed && (
          <div className="px-3 pt-3 pb-1 relative">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowSearchModal(true)}
                className="relative flex min-h-11 flex-1 items-center justify-between rounded-xl bg-white/[0.05] border border-white/10 pl-8 pr-3 py-1.5 text-xs text-zinc-300 hover:border-brass-400 hover:text-white transition-all cursor-pointer text-left"
              >
                <svg
                  className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <span>{L("common.search", "Search...")}</span>
                <kbd className="rounded bg-white/10 border border-white/10 px-1.5 py-0.5 text-[9px] font-mono text-zinc-300">
                  Ctrl K
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => setShowNotifications(!showNotifications)}
                aria-expanded={showNotifications}
                aria-label="Notifications"
                className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ink-800/80 border border-ink-700/60 text-zinc-200 hover:text-white font-medium hover:bg-ink-700/80 transition-colors cursor-pointer"
                title="Notifications"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
                {notifications.some((n) => n.unread) && (
                  <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-brass-400" />
                )}
              </button>
            </div>

            {/* Notification Dropdown Popover */}
            {showNotifications && (
              <div className="absolute left-3 right-3 top-12 z-50 rounded-2xl bg-ink-900 border border-ink-700/80 shadow-2xl p-3 text-xs space-y-2">
                <div className="flex items-center justify-between border-b border-ink-800 pb-2">
                  <span className="font-bold text-zinc-100">{L("common.notifications", "Notifications")}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })))
                    }
                    className="inline-flex min-h-11 items-center text-[11px] text-brass-400 hover:underline cursor-pointer font-semibold"
                  >
                    {L("common.markAllRead", "Mark all read")}
                  </button>
                </div>

                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`p-2 rounded-xl border transition cursor-pointer ${n.unread
                          ? "bg-white/5 border-brass-500/40 text-zinc-100"
                          : "bg-transparent border-transparent text-zinc-300"
                        }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[11px] text-zinc-100">{n.title}</span>
                        <span className="text-[9px] text-zinc-500">{n.time}</span>
                      </div>
                      <p className="text-[10px] text-zinc-200 mt-0.5 leading-snug">{n.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Primary Workspace Navigation with Dakio Nested Accordion */}
        <nav className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2 space-y-1">
          {/* 1. Home */}
          <Link
            href="/merchant"
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${pathname === "/merchant"
                ? "bg-brass-500 text-ink-900 shadow-xs font-bold"
                : "text-zinc-100 hover:text-white hover:bg-white/10"
              }`}
          >
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
            </svg>
            {!collapsed && <span>{L("nav.home", "Home")}</span>}
          </Link>

          {isPlatformAdmin && (
            <Link
              href="/admin"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-3 rounded-xl border border-brass-500/30 bg-brass-500/10 px-3 py-2 text-xs font-bold text-brass-300 transition-all hover:bg-brass-500/20 hover:text-brass-200"
            >
              <svg className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12l2 2 4-4m5.6-2A11.9 11.9 0 0112 3a11.9 11.9 0 01-8.6 3A12 12 0 003 12c0 5 3.8 8.7 9 9 5.2-.3 9-4 9-9 0-.7-.1-1.4-.4-2z" />
              </svg>
              {!collapsed && <span>Platform Admin</span>}
            </Link>
          )}

          {/* 2. Mitra AI (Collapsible) */}
          <div>
            <button
              type="button"
              onClick={() => toggleSubmenu("mitra")}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${openSubmenu === "mitra" || pathname.startsWith("/merchant/mitra") || pathname.startsWith("/merchant/decisions")
                  ? "bg-white/10 text-zinc-100 font-bold"
                  : "text-zinc-100 hover:text-white hover:bg-white/10"
                }`}
            >
              <div className="flex items-center gap-3">
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
                </svg>
                {!collapsed && <span>{L("nav.mitra", "Mitra AI")}</span>}
              </div>
              {!collapsed && (
                <svg
                  className={`w-3.5 h-3.5 text-zinc-500 transition-transform ${openSubmenu === "mitra" ? "rotate-90 text-brass-400" : ""}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              )}
            </button>
            {!collapsed && openSubmenu === "mitra" && (
              <div className="pl-6 pr-2 py-1.5 space-y-1">
                <Link
                  href="/merchant/mitra"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${pathname === "/merchant/mitra"
                      ? "bg-brass-500/15 text-brass-400 font-bold border border-brass-500/30"
                      : "text-zinc-200 hover:text-white hover:bg-white/10"
                    }`}
                >
                  <span>•</span>
                  <span>{L("nav.mitraKb", "Knowledge Base & FAQ")}</span>
                </Link>
                <Link
                  href="/merchant/decisions"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${pathname === "/merchant/decisions"
                      ? "bg-brass-500/15 text-brass-400 font-bold border border-brass-500/30"
                      : "text-zinc-200 hover:text-white hover:bg-white/10"
                    }`}
                >
                  <span>•</span>
                  <span>{L("nav.mitraDecisions", "Supervision & Decisions")}</span>
                </Link>
              </div>
            )}
          </div>

          {/* 3. Contacts (Collapsible like Screenshot 3) */}
          <div>
            <button
              type="button"
              onClick={() => toggleSubmenu("contacts")}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${openSubmenu === "contacts" || pathname.startsWith("/merchant/contacts")
                  ? "bg-brass-500 text-ink-900 font-bold shadow-xs"
                  : "text-zinc-100 hover:text-white hover:bg-white/10"
                }`}
            >
              <div className="flex items-center gap-3">
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
                {!collapsed && <span>{vl.customerPlural}</span>}
              </div>
              {!collapsed && (
                <svg
                  className={`w-3.5 h-3.5 transition-transform ${openSubmenu === "contacts" ? "rotate-90 text-ink-900" : "text-zinc-500"}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              )}
            </button>
            {!collapsed && openSubmenu === "contacts" && (
              <div className="pl-6 pr-2 py-1.5 space-y-1">
                <Link
                  href="/merchant/contacts"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${pathname === "/merchant/contacts"
                      ? "bg-brass-500/15 text-brass-400 font-bold border border-brass-500/30"
                      : "text-zinc-200 hover:text-white hover:bg-white/10"
                    }`}
                >
                  <span>•</span>
                  <span>{vl.allCustomers}</span>
                </Link>
                <Link
                  href="/merchant/contacts/fields"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${pathname === "/merchant/contacts/fields"
                      ? "bg-brass-500/15 text-brass-400 font-bold border border-brass-500/30"
                      : "text-zinc-200 hover:text-white hover:bg-white/10"
                    }`}
                >
                  <span>•</span>
                  <span>{L("nav.fields", "Fields (Custom)")}</span>
                </Link>
                <Link
                  href="/merchant/contacts/enquiry"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${pathname === "/merchant/contacts/enquiry"
                      ? "bg-brass-500/15 text-brass-400 font-bold border border-brass-500/30"
                      : "text-zinc-200 hover:text-white hover:bg-white/10"
                    }`}
                >
                  <span>•</span>
                  <span>{L("nav.enquiryForm", "Enquiry form")}</span>
                </Link>
              </div>
            )}
          </div>

          {/* 4. Pipeline (Deals Kanban) */}
          <Link
            href="/merchant/pipeline"
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${pathname === "/merchant/pipeline"
                ? "bg-brass-500 text-ink-900 shadow-xs font-bold"
                : "text-zinc-100 hover:text-white hover:bg-white/10"
              }`}
          >
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            {!collapsed && <span>{L("nav.pipeline", "Pipeline")}</span>}
          </Link>

          {/* 5. Services (Collapsible like Screenshot 1) */}
          <div>
            <button
              type="button"
              onClick={() => toggleSubmenu("services")}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${openSubmenu === "services" || pathname.startsWith("/merchant/services")
                  ? "bg-brass-500 text-ink-900 font-bold shadow-xs"
                  : "text-zinc-100 hover:text-white hover:bg-white/10"
                }`}
            >
              <div className="flex items-center gap-3">
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                </svg>
                {!collapsed && <span>{vl.servicePlural}</span>}
              </div>
              {!collapsed && (
                <svg
                  className={`w-3.5 h-3.5 transition-transform ${openSubmenu === "services" ? "rotate-90 text-ink-900" : "text-zinc-500"}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              )}
            </button>
            {!collapsed && openSubmenu === "services" && (
              <div className="pl-6 pr-2 py-1.5 space-y-1">
                <Link
                  href="/merchant/services"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${pathname === "/merchant/services"
                      ? "bg-brass-500/15 text-brass-400 font-bold border border-brass-500/30"
                      : "text-zinc-200 hover:text-white hover:bg-white/10"
                    }`}
                >
                  <span>•</span>
                  <span>{vl.servicePlural}</span>
                </Link>
                <Link
                  href="/merchant/services/setup"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${pathname === "/merchant/services/setup"
                      ? "bg-brass-500/15 text-brass-400 font-bold border border-brass-500/30"
                      : "text-zinc-200 hover:text-white hover:bg-white/10"
                    }`}
                >
                  <span>•</span>
                  <span>Set up with Mitra</span>
                </Link>
              </div>
            )}
          </div>

          {/* 6. Bookings */}
          <Link
            href="/merchant/bookings"
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${pathname === "/merchant/bookings"
                ? "bg-brass-500 text-ink-900 shadow-xs font-bold"
                : "text-zinc-100 hover:text-white hover:bg-white/10"
              }`}
          >
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            {!collapsed && <span>{vl.bookingPlural}</span>}
          </Link>

          {/* 7. Inbox (Collapsible like Screenshot 4) */}
          <div>
            <button
              type="button"
              onClick={() => toggleSubmenu("inbox")}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${openSubmenu === "inbox" || pathname.startsWith("/merchant/inbox")
                  ? "bg-brass-500 text-ink-900 font-bold shadow-xs"
                  : "text-zinc-100 hover:text-white hover:bg-white/10"
                }`}
            >
              <div className="flex items-center gap-3">
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
                </svg>
                {!collapsed && <span>{L("nav.inbox", "Inbox")}</span>}
              </div>
              {!collapsed && (
                <svg
                  className={`w-3.5 h-3.5 transition-transform ${openSubmenu === "inbox" ? "rotate-90 text-ink-900" : "text-zinc-500"}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              )}
            </button>
            {!collapsed && openSubmenu === "inbox" && (
              <div className="pl-6 pr-2 py-1.5 space-y-1">
                <Link
                  href="/merchant/inbox"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${pathname === "/merchant/inbox"
                      ? "bg-brass-500/15 text-brass-400 font-bold border border-brass-500/30"
                      : "text-zinc-200 hover:text-white hover:bg-white/10"
                    }`}
                >
                  <span>•</span>
                  <span>{L("nav.inboxOpen", "Open Messages")}</span>
                </Link>
                <Link
                  href="/merchant/inbox/insights"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${pathname === "/merchant/inbox/insights"
                      ? "bg-brass-500/15 text-brass-400 font-bold border border-brass-500/30"
                      : "text-zinc-200 hover:text-white hover:bg-white/10"
                    }`}
                >
                  <span>•</span>
                  <span>{L("nav.inboxInsights", "Insights & Stats")}</span>
                </Link>
              </div>
            )}
          </div>

          {/* Section Divider & "More" Accordion Header (Dakio Screenshots 2 & 5) */}
          <div className="pt-2 pb-1">
            <div className="h-[1px] bg-ink-800/80 mx-2" />
          </div>

          <div>
            <button
              type="button"
              onClick={() => setShowMore(!showMore)}
              className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-xs font-semibold text-zinc-300 hover:text-white hover:bg-white/5 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <span className="font-bold tracking-widest text-[10px] uppercase">••• {L("nav.more", "More")}</span>
              </div>
              {!collapsed && (
                <svg
                  className={`w-3.5 h-3.5 transition-transform ${showMore ? "rotate-90 text-brass-400" : ""}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              )}
            </button>

            {showMore && (
              <div className="space-y-1 pt-1">
                {/* 8. Media */}
                <Link
                  href="/merchant/media"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${pathname === "/merchant/media"
                      ? "bg-brass-500 text-ink-900 shadow-xs font-bold"
                      : "text-zinc-100 hover:text-white hover:bg-white/10"
                    }`}
                >
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  {!collapsed && (
                    <span className="flex flex-1 items-center justify-between">
                      <span>{L("nav.media", "Media")}</span>
                    </span>
                  )}
                </Link>

                {/* 9. Courses (education verticals only) */}
                {vl.showCourses && (
                  <Link
                    href="/merchant/courses"
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${pathname === "/merchant/courses"
                        ? "bg-brass-500 text-ink-900 shadow-xs font-bold"
                        : "text-zinc-100 hover:text-white hover:bg-white/10"
                      }`}
                  >
                    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                    {!collapsed && (
                      <span className="flex flex-1 items-center justify-between">
                      <span>{L("nav.courses", "Courses")}</span>
                      </span>
                    )}
                  </Link>
                )}

                {/* 10. Comments */}
                <Link
                  href="/merchant/comments"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${pathname === "/merchant/comments"
                      ? "bg-brass-500 text-ink-900 shadow-xs font-bold"
                      : "text-zinc-100 hover:text-white hover:bg-white/10"
                    }`}
                >
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
                  </svg>
                  {!collapsed && (
                    <span className="flex flex-1 items-center justify-between">
                      <span>{L("nav.comments", "Comments")}</span>
                    </span>
                  )}
                </Link>

                {/* 11. Accounting (Collapsible like Screenshot 6) */}
                <div>
                  <button
                    type="button"
                    onClick={() => toggleSubmenu("accounting")}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${openSubmenu === "accounting" || pathname.startsWith("/merchant/accounting")
                        ? "bg-brass-500 text-ink-900 font-bold shadow-xs"
                        : "text-zinc-100 hover:text-white hover:bg-white/10"
                      }`}
                  >
                    <div className="flex items-center gap-3">
                      <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                      </svg>
                      {!collapsed && <span>{L("nav.accounting", "Accounting")}</span>}
                    </div>
                    {!collapsed && (
                      <svg
                        className={`w-3.5 h-3.5 transition-transform ${openSubmenu === "accounting" ? "rotate-90 text-ink-900" : "text-zinc-500"}`}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    )}
                  </button>
                  {!collapsed && openSubmenu === "accounting" && (
                    <div className="pl-6 pr-2 py-1.5 space-y-1">
                      <Link
                        href="/merchant/accounting"
                        onClick={() => setMobileOpen(false)}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${pathname === "/merchant/accounting"
                            ? "bg-brass-500/15 text-brass-400 font-bold border border-brass-500/30"
                            : "text-zinc-200 hover:text-white hover:bg-white/10"
                          }`}
                      >
                        <span>•</span>
                        <span>{L("nav.accountingOverview", "Overview")}</span>
                      </Link>
                      <Link
                        href="/merchant/accounting#ledger"
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold text-zinc-200 hover:text-white hover:bg-white/10 transition-colors"
                      >
                        <span>•</span>
                        <span>{L("nav.ledger", "Ledger & Advances")}</span>
                      </Link>
                      <Link
                        href="/merchant/accounting#reports"
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold text-zinc-200 hover:text-white hover:bg-white/10 transition-colors"
                      >
                        <span>•</span>
                        <span>{L("nav.reports", "Monthly Reports")}</span>
                      </Link>
                    </div>
                  )}
                </div>

                {/* 12. Invoices */}
                <Link
                  href="/merchant/invoices"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${pathname === "/merchant/invoices"
                      ? "bg-brass-500 text-ink-900 shadow-xs font-bold"
                      : "text-zinc-100 hover:text-white hover:bg-white/10"
                    }`}
                >
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  {!collapsed && <span>{L("nav.invoices", "Invoices")}</span>}
                </Link>

                {/* Social & Content Calendar */}
                <Link
                  href="/merchant/social"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${pathname === "/merchant/social"
                      ? "bg-brass-500 text-ink-900 shadow-xs font-bold"
                      : "text-zinc-100 hover:text-white hover:bg-white/10"
                    }`}
                >
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  {!collapsed && <span>{vl.isBn ? "সোশ্যাল ও ক্যালেন্ডার" : "Social & Calendar"}</span>}
                </Link>

                {/* 13. Content Studio */}
                <Link
                  href="/merchant/content-studio"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${pathname === "/merchant/content-studio"
                      ? "bg-brass-500 text-ink-900 shadow-xs font-bold"
                      : "text-zinc-100 hover:text-white hover:bg-white/10"
                    }`}
                >
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                  </svg>
                  {!collapsed && <span>{L("nav.contentStudio", "Content Studio")}</span>}
                </Link>

                {/* 14. Ads Studio */}
                <Link
                  href="/merchant/ads-studio"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${pathname === "/merchant/ads-studio"
                      ? "bg-brass-500 text-ink-900 shadow-xs font-bold"
                      : "text-zinc-100 hover:text-white hover:bg-white/10"
                    }`}
                >
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
                  </svg>
                  {!collapsed && (
                    <span className="flex flex-1 items-center justify-between">
                      <span>{L("nav.adsStudio", "Ads Studio")}</span>
                    </span>
                  )}
                </Link>

                {/* 15. Campaigns (Collapsible like Screenshot 8) */}
                <div>
                  <button
                    type="button"
                    onClick={() => toggleSubmenu("campaigns")}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${openSubmenu === "campaigns" || pathname.startsWith("/merchant/campaigns")
                        ? "bg-brass-500 text-ink-900 font-bold shadow-xs"
                        : "text-zinc-100 hover:text-white hover:bg-white/10"
                      }`}
                  >
                    <div className="flex items-center gap-3">
                      <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M13 10V3L4 14h7v7l9-11h-7z" />
                      </svg>
                      {!collapsed && <span>{L("nav.campaigns", "Campaigns")}</span>}
                    </div>
                    {!collapsed && (
                      <svg
                        className={`w-3.5 h-3.5 transition-transform ${openSubmenu === "campaigns" ? "rotate-90 text-ink-900" : "text-zinc-500"}`}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    )}
                  </button>
                  {!collapsed && openSubmenu === "campaigns" && (
                    <div className="pl-6 pr-2 py-1.5 space-y-1">
                      <Link
                        href="/merchant/campaigns"
                        onClick={() => setMobileOpen(false)}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${pathname === "/merchant/campaigns"
                            ? "bg-brass-500/15 text-brass-400 font-bold border border-brass-500/30"
                            : "text-zinc-200 hover:text-white hover:bg-white/10"
                          }`}
                      >
                        <span>•</span>
                        <span>{L("nav.allCampaigns", "All Campaigns")}</span>
                      </Link>
                      <Link
                        href="/merchant/campaigns#coupons"
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold text-zinc-200 hover:text-white hover:bg-white/10 transition-colors"
                      >
                        <span>•</span>
                        <span>{L("nav.coupons", "Coupons & Codes")}</span>
                      </Link>
                      <Link
                        href="/merchant/campaigns#goals"
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold text-zinc-200 hover:text-white hover:bg-white/10 transition-colors"
                      >
                        <span>•</span>
                        <span>{L("nav.growthGoals", "Growth Goals")}</span>
                      </Link>
                    </div>
                  )}
                </div>

                {/* 16. Billing & Plans (Collapsible like Screenshot 7) */}
                <div>
                  <button
                    type="button"
                    onClick={() => toggleSubmenu("billing")}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${openSubmenu === "billing" || pathname.startsWith("/merchant/billing")
                        ? "bg-white/10 text-zinc-100 font-bold"
                        : "text-zinc-100 hover:text-white hover:bg-white/10"
                      }`}
                  >
                    <div className="flex items-center gap-3">
                      <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                      </svg>
                      {!collapsed && <span>{L("nav.billing", "Billing")}</span>}
                    </div>
                    {!collapsed && (
                      <svg
                        className={`w-3.5 h-3.5 text-zinc-500 transition-transform ${openSubmenu === "billing" ? "rotate-90 text-brass-400" : ""}`}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    )}
                  </button>
                  {!collapsed && openSubmenu === "billing" && (
                    <div className="pl-6 pr-2 py-1.5 space-y-1">
                      <Link
                        href="/merchant/billing"
                        onClick={() => setMobileOpen(false)}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${pathname === "/merchant/billing"
                            ? "bg-brass-500/15 text-brass-400 font-bold border border-brass-500/30"
                            : "text-zinc-200 hover:text-white hover:bg-white/10"
                          }`}
                      >
                        <span>•</span>
                        <span>{L("nav.subscription", "Subscription & Plan")}</span>
                      </Link>
                      <Link
                        href={paymentsEnabled ? "/merchant/billing#payment" : "/merchant/billing"}
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold text-zinc-200 hover:text-white hover:bg-white/10 transition-colors"
                      >
                        <span>•</span>
                        <span>{paymentsEnabled ? L("nav.topups", "Top-ups (bKash/Nagad)") : L("nav.planInfo", "Plan information (coming soon)")}</span>
                      </Link>
                    </div>
                  )}
                </div>

                {/* 17. Booking Hours & Settings */}
                <Link
                  href="/merchant/booking-settings"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-all ${pathname === "/merchant/booking-settings"
                      ? "bg-white/10 text-brass-400 font-semibold"
                      : "text-zinc-200 hover:text-white hover:bg-white/10 font-medium"
                    }`}
                >
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  {!collapsed && <span>{vl.bookingHoursNav}</span>}
                </Link>

                {/* 18. QR Codes */}
                <Link
                  href="/merchant/qr"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-all ${pathname === "/merchant/qr"
                      ? "bg-white/10 text-brass-400 font-semibold"
                      : "text-zinc-200 hover:text-white hover:bg-white/10 font-medium"
                    }`}
                >
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
                  </svg>
                  {!collapsed && <span>{L("nav.qr", "QR Codes")}</span>}
                </Link>

                {/* 19. Support */}
                <Link
                  href="/merchant/support"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-all ${pathname === "/merchant/support"
                      ? "bg-white/10 text-brass-400 font-semibold"
                      : "text-zinc-200 hover:text-white hover:bg-white/10 font-medium"
                    }`}
                >
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z" />
                  </svg>
                  {!collapsed && <span>{L("nav.support", "Support")}</span>}
                </Link>
              </div>
            )}
          </div>
        </nav>

        {/* Readiness Checklist Card (Exact Dakio "First Client 0/9" style with 9-dot timeline) */}
        {!collapsed && (
          <div className="mx-2.5 mb-2 shrink-0 rounded-2xl border border-white/[0.1] bg-white/[0.05] p-3 text-xs shadow-xs">
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-brass-500 text-[11px] text-ink-900 font-bold">
                  🚀
                </span>
                <div>
                  <span className="font-bold text-white text-xs block leading-tight">{L("ready.title", "First Client")}</span>
                  <span className="text-[10px] text-zinc-300 font-medium block truncate max-w-[110px]">
                    {completedCount === 9 ? L("ready.allDone", "All ready!") : L("ready.next", "Next: Set up your business...")}
                  </span>
                </div>
              </div>
              <span className="text-[11px] font-bold text-brass-400 font-mono">
                {completedCount}/9
              </span>
            </div>

            {/* Dakio 9-Dot Progress Indicator with Trophy Icon at end */}
            <div className="mt-2.5 flex items-center justify-between px-1">
              {Array.from({ length: 9 }).map((_, i) => (
                <span
                  key={i}
                  className={`h-2 w-2 rounded-full transition-all ${i < completedCount
                      ? "bg-brass-400 scale-110 shadow-xs"
                      : "bg-white/20"
                    }`}
                />
              ))}
              <span className="text-[11px] text-brass-400 ml-1">🏆</span>
            </div>
          </div>
        )}

        {/* Bottom User / Business Profile & Popover (Dakio Screenshot 9 style) */}
        <div className="p-2.5 border-t border-ink-800/90 bg-[#101513] shrink-0 z-10 relative">
          <BusinessSwitcher
            currentMerchant={currentMerchant}
            merchants={merchants}
            brandMark={brandMark}
            locale={locale}
            onSignOut={onSignOut}
          />
        </div>
      </aside>

      {/* Quick Command Palette / Search Dialog */}
      {showSearchModal && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 backdrop-blur-xs p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-[calc(0.75rem+env(safe-area-inset-top))] sm:p-4 sm:pt-20"
          onClick={() => setShowSearchModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Search pages and tools"
            className="max-h-[calc(100dvh-1.5rem)] w-full max-w-xl overflow-y-auto rounded-2xl bg-[#121815] border border-ink-700 shadow-2xl p-4 text-zinc-100 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative">
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search any page, action, or tool... (e.g. Invoices, Mitra, Deals)"
                className="w-full rounded-xl bg-ink-800 border border-ink-700 pl-10 pr-12 py-3 text-sm text-zinc-100 placeholder-paper-50/40 focus:outline-none focus:border-brass-500"
              />
              <svg className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <button
                type="button"
                onClick={() => setShowSearchModal(false)}
                className="absolute right-1.5 top-1/2 flex min-h-11 -translate-y-1/2 items-center text-zinc-300 hover:text-white text-xs px-2.5 rounded-lg bg-ink-700 cursor-pointer"
              >
                ESC
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-1 text-xs">
              {searchResults.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setShowSearchModal(false)}
                    className="flex min-h-11 items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-white/5 transition-colors group"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-base">{item.icon}</span>
                      <span className="font-semibold text-zinc-100 group-hover:text-brass-400">{item.name}</span>
                    </div>
                    <span className="text-[10px] uppercase font-bold text-zinc-500">{item.category}</span>
                  </Link>
                ))}
              {coursesSearchBlocked ? (
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                  <p className="font-semibold text-zinc-100">Courses &amp; Academy</p>
                  <p className="mt-1 text-zinc-400">
                    Courses are enabled for coaching and education businesses. This workspace uses a different business type, so the module is hidden.
                  </p>
                </div>
              ) : null}
              {searchResults.length === 0 && !coursesSearchBlocked ? (
                <p className="rounded-xl border border-dashed border-white/[0.12] p-4 text-center text-zinc-400">
                  No results for “{searchQuery}”. Try “Bookings”, “Invoices” or “Mitra”.
                </p>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
