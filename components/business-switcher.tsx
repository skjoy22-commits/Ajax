"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { INDUSTRY_OPTIONS, getIndustryLabel, industrySelectionValue, isValidIndustrySelection } from "@/lib/vertical";

interface MerchantSummary {
  id: string;
  name: string;
  slug: string;
  business_type?: string | null;
}

interface BusinessSwitcherProps {
  currentMerchant: MerchantSummary;
  merchants: MerchantSummary[];
  mitraName?: string;
  brandMark: string;
  locale?: "bn" | "en";
  onSignOut?: () => Promise<void>;
}

export function BusinessSwitcher({
  currentMerchant,
  merchants,
  mitraName = "মিত্র (Mitra)",
  brandMark,
  locale = "en",
  onSignOut,
}: BusinessSwitcherProps) {
  const [open, setOpen] = useState(false);
  const [addingBusiness, setAddingBusiness] = useState(false);
  const [newBizName, setNewBizName] = useState("");
  const [newBizIndustry, setNewBizIndustry] = useState("");
  const [newBizCustomIndustry, setNewBizCustomIndustry] = useState("");
  const [creatingBiz, setCreatingBiz] = useState(false);
  const [editingMitra, setEditingMitra] = useState(false);
  const [nameInput, setNameInput] = useState(mitraName);
  const [currentMitra, setCurrentMitra] = useState(mitraName);
  const [savingMitra, setSavingMitra] = useState(false);
  const [currentLang, setCurrentLang] = useState<string>("en");
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setAddingBusiness(false);
        setEditingMitra(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Load language from cookie on mount
  useEffect(() => {
    const match = document.cookie.match(/ajax-locale=([^;]+)/);
    if (match && (match[1] === "bn" || match[1] === "en")) {
      setCurrentLang(match[1]);
    }
  }, []);

  const handleSwitchLanguage = (lang: string) => {
    document.cookie = `ajax-locale=${lang}; path=/; max-age=31536000; SameSite=Lax`;
    setCurrentLang(lang);
    window.location.reload();
  };

  const handleCreateBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    const businessType = industrySelectionValue(newBizIndustry, newBizCustomIndustry);
    if (!newBizName.trim() || !isValidIndustrySelection(businessType)) return;
    setCreatingBiz(true);
    try {
      const res = await fetch("/api/merchant/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newBizName.trim(), business_type: businessType, custom_industry: newBizCustomIndustry.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.merchant?.id) {
        document.cookie = `ajax_active_merchant=${data.merchant.id}; path=/; max-age=31536000`;
        setAddingBusiness(false);
        setOpen(false);
        window.location.reload();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setCreatingBiz(false);
    }
  };

  const handleSaveMitra = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    setSavingMitra(true);
    try {
      const res = await fetch("/api/merchant/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mitra_name: nameInput.trim() }),
      });
      if (res.ok) {
        setCurrentMitra(nameInput.trim());
        setEditingMitra(false);
        router.refresh();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSavingMitra(false);
    }
  };

  return (
    <div className="relative">
      {/* Profile Bar (Bottom Left of Sidebar - exact Dakio Screenshot 1-9) */}
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex min-h-11 items-center gap-2.5 rounded-xl px-2.5 py-2 hover:bg-white/10 transition-colors text-left w-full cursor-pointer group"
        aria-label="Switch business or edit Mitra profile"
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brass-500 text-sm font-black text-ink-900 shrink-0 shadow-xs group-hover:scale-105 transition-transform">
          {brandMark}
        </span>
        <div className="block truncate flex-1 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="font-bold leading-tight text-white text-sm truncate">
              {currentMerchant.name}
            </span>
            <svg
              className={`w-3.5 h-3.5 shrink-0 text-zinc-300 transition-transform ${open ? "rotate-180 text-brass-400" : ""}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 9l4-4 4 4m0 6l-4 4-4-4" />
            </svg>
          </div>
          <span className="mt-0.5 block truncate text-[11px] font-semibold text-brass-300">
            {getIndustryLabel(currentMerchant.business_type, locale)}
          </span>
          <span className="text-[11px] text-zinc-300 font-medium block truncate">
            AI: <span className="text-brass-400 font-bold">{currentMitra}</span>
          </span>
        </div>
      </button>

      {/* Dakio Screenshot 9 Full Profile Popover Menu */}
      {open && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/40 backdrop-blur-2xs"
            onClick={() => {
              setOpen(false);
              setAddingBusiness(false);
              setEditingMitra(false);
            }}
          />
          <div role="dialog" aria-label="Switch business" className="absolute bottom-full left-0 z-50 mb-2 max-h-[min(32rem,calc(100dvh-6rem))] w-[min(19rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-2xl border border-ink-700/80 bg-[#161D19] p-3 text-zinc-100 shadow-2xl animate-in fade-in slide-in-from-bottom-2">
            {/* Header: Stores Roster */}
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-ink-800">
              <span className="text-[11px] font-bold text-zinc-100/70 uppercase tracking-wider">
                ব্যবসা নির্বাচন করুন
              </span>
              <span className="text-[10px] font-mono bg-ink-800 px-2 py-0.5 rounded text-brass-400 font-semibold border border-ink-700">
                {merchants.length} Stores
              </span>
            </div>

            {/* Business switcher list */}
            <div className="space-y-1 max-h-40 overflow-y-auto mb-2">
              {merchants.map((m) => {
                const isActive = m.id === currentMerchant.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => {
                      if (!isActive) {
                        document.cookie = `ajax_active_merchant=${m.id}; path=/; max-age=31536000`;
                        setOpen(false);
                        window.location.reload();
                      }
                    }}
                    className={`flex min-h-11 w-full items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-xs text-left transition-colors cursor-pointer ${
                      isActive
                        ? "bg-brass-500/20 text-brass-300 font-bold border border-brass-500/30"
                        : "hover:bg-white/5 text-zinc-100/80"
                    }`}
                  >
                    <div className="truncate">
                      <div className="truncate font-semibold">{m.name}</div>
                      <div className="truncate text-[10px] font-semibold text-brass-300">{getIndustryLabel(m.business_type, locale)}</div>
                      <div className="text-[10px] text-zinc-100/50 font-mono">/{m.slug}</div>
                    </div>
                    {isActive && (
                      <span className="text-xs text-brass-400 font-bold shrink-0">✓</span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Quick Add Business form (Dakio 104-106) */}
            {addingBusiness ? (
              <form onSubmit={handleCreateBusiness} className="space-y-2 py-2 border-t border-ink-800">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-100">Add a new business</span>
                  <button
                    type="button"
                    onClick={() => setAddingBusiness(false)}
                    className="text-zinc-100/60 hover:text-white text-[11px]"
                  >
                    ✕
                  </button>
                </div>
                <input
                  type="text"
                  value={newBizName}
                  onChange={(e) => setNewBizName(e.target.value)}
                  className="w-full rounded-xl bg-ink-900 border border-ink-700 px-2.5 py-1.5 text-xs text-white placeholder:text-zinc-100/40 focus:outline-none focus:border-brass-500"
                  placeholder="e.g. Barber Studio Banani"
                  maxLength={50}
                  autoFocus
                />
                <select
                  value={newBizIndustry}
                  onChange={(e) => setNewBizIndustry(e.target.value)}
                  required
                  aria-label={locale === "bn" ? "ইন্ডাস্ট্রি নির্বাচন করুন" : "Select industry"}
                  className="min-h-11 w-full rounded-xl bg-ink-900 border border-ink-700 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-brass-500"
                >
                  <option value="" disabled>{locale === "bn" ? "ইন্ডাস্ট্রি নির্বাচন করুন" : "Select industry"}</option>
                  {INDUSTRY_OPTIONS.map((option) => (
                    <option key={option.id} value={option.id}>{locale === "bn" ? `${option.name.bn} (${option.name.en})` : option.name.en}</option>
                  ))}
                  <option value="general_service">{locale === "bn" ? "অন্যান্য (নাম লিখুন)" : "Other (write name)"}</option>
                </select>
                <input
                  type="text"
                  value={newBizCustomIndustry}
                  onChange={(e) => setNewBizCustomIndustry(e.target.value)}
                  className="min-h-11 w-full rounded-xl bg-ink-900 border border-ink-700 px-2.5 py-1.5 text-xs text-white placeholder:text-zinc-100/40 focus:outline-none focus:border-brass-500"
                  placeholder={locale === "bn" ? "অন্যান্য হলে প্রকৃত ইন্ডাস্ট্রির নাম" : "If Other, actual industry name"}
                  maxLength={72}
                />
                <div className="flex justify-end gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setAddingBusiness(false)}
                    className="px-2 py-1 text-[11px] rounded-lg hover:bg-white/5 text-zinc-100/60"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creatingBiz || !newBizName.trim() || !isValidIndustrySelection(industrySelectionValue(newBizIndustry, newBizCustomIndustry))}
                    className="px-3 py-1 text-[11px] rounded-lg bg-brass-500 text-ink-900 font-bold hover:bg-brass-400 disabled:opacity-50"
                  >
                    {creatingBiz ? "Creating..." : "Create"}
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setAddingBusiness(true)}
                className="w-full text-left py-1 text-xs text-brass-400 hover:text-brass-300 font-medium flex items-center gap-1.5 cursor-pointer border-t border-ink-800/80 pt-2"
              >
                <span>+ Add a new business</span>
              </button>
            )}

            {/* Edit Mitra Name */}
            <div className="pt-2 border-t border-ink-800">
              {!editingMitra ? (
                <div className="flex items-center justify-between text-xs py-1">
                  <span className="text-[11px] text-zinc-100/70">
                    Mitra AI Name: <strong className="text-brass-400">{currentMitra}</strong>
                  </span>
                  <button
                    onClick={() => setEditingMitra(true)}
                    className="text-[10px] text-zinc-100/60 hover:text-white underline cursor-pointer"
                  >
                    Edit
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSaveMitra} className="space-y-1.5 py-1">
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    className="w-full rounded-lg bg-ink-900 border border-ink-700 px-2 py-1 text-xs text-white focus:outline-none focus:border-brass-500"
                    placeholder="Assistant Name"
                    maxLength={30}
                    autoFocus
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingMitra(false)}
                      className="px-2 py-0.5 text-[10px] rounded hover:bg-white/5 text-zinc-100/60"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingMitra || !nameInput.trim()}
                      className="px-2 py-0.5 text-[10px] rounded bg-brass-500 text-ink-900 font-bold hover:bg-brass-400"
                    >
                      Save
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Dakio Screenshot 9 Navigation Links */}
            <div className="pt-2 mt-2 border-t border-ink-800 space-y-0.5 text-xs text-zinc-100/80">
              <Link
                href="/merchant/settings"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-white/5 hover:text-zinc-100 transition-colors"
              >
                <span>⚙️</span>
                <span>Settings</span>
              </Link>
              <Link
                href="/merchant/mitra"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-white/5 hover:text-zinc-100 transition-colors"
              >
                <span>✨</span>
                <span>Mitra AI settings</span>
              </Link>
              <Link
                href="/merchant/contacts/fields"
                onClick={() => setOpen(false)}
                className="flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-white/5 hover:text-zinc-100 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <span>👥</span>
                  <span>HR & Employees</span>
                </div>
                <span className="text-[10px] text-zinc-100/40">🔒</span>
              </Link>
              <Link
                href="/merchant/settings#integrations"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-white/5 hover:text-zinc-100 transition-colors"
              >
                <span>🧩</span>
                <span>Connections</span>
              </Link>
              <Link
                href="/merchant/support"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-white/5 hover:text-zinc-100 transition-colors"
              >
                <span>💬</span>
                <span>Support</span>
              </Link>
              <Link
                href="/merchant/courses"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-white/5 hover:text-zinc-100 transition-colors"
              >
                <span>🎓</span>
                <span>Ajax Academy</span>
              </Link>
              <Link
                href="/merchant/settings#notifications"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-white/5 hover:text-zinc-100 transition-colors"
              >
                <span>📱</span>
                <span>App and notifications</span>
              </Link>
            </div>

            {/* Language Switcher Pill (Dakio Screenshot 9) */}
            <div className="pt-2 mt-2 border-t border-ink-800">
              <span className="text-[10px] uppercase font-bold text-zinc-100/40 block mb-1">Language</span>
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-ink-900 p-1 border border-ink-800 text-[11px] text-center font-bold">
                <button
                  type="button"
                  onClick={() => handleSwitchLanguage("en")}
                  className={`rounded-lg py-1 transition cursor-pointer ${
                    currentLang === "en"
                      ? "bg-brass-500 text-ink-950 font-bold shadow-xs"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchLanguage("bn")}
                  className={`rounded-lg py-1 transition cursor-pointer ${
                    currentLang === "bn"
                      ? "bg-brass-500 text-ink-950 font-bold shadow-xs"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  বাংলা <span className="text-[9px] font-normal opacity-70">Beta</span>
                </button>
              </div>
            </div>

            {/* Logout Button */}
            {onSignOut && (
              <div className="pt-2 mt-2 border-t border-ink-800">
                <form action={onSignOut}>
                  <button
                    type="submit"
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-err-400 hover:bg-err-500/10 hover:text-err-300 transition-colors"
                  >
                    <span>🚪</span>
                    <span>Log out</span>
                  </button>
                </form>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
