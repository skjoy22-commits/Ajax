"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { INDUSTRY_OPTIONS } from "@/lib/vertical";
import { saveMerchantIndustry } from "@/app/merchant/industry-actions";

/**
 * Inline industry picker for legacy merchants whose signup industry was
 * never stored. Opens from the homepage header pill and the Needs
 * attention card so a busy owner fixes it in one tap, without hunting
 * through Settings. Owner-only is enforced again in the server action
 * and the database RPC.
 */
export function IndustryPicker({
  locale,
  variant,
  title,
  detail,
  actionLabel,
}: {
  locale: "bn" | "en";
  variant: "pill" | "attention";
  title?: string;
  detail?: string;
  actionLabel?: string;
}) {
  const bn = locale === "bn";
  const L = (b: string, e: string) => (bn ? b : e);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [custom, setCustom] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [savedLabel, setSavedLabel] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return INDUSTRY_OPTIONS;
    return INDUSTRY_OPTIONS.filter(
      (o) =>
        o.name.en.toLowerCase().includes(q) ||
        o.name.bn.includes(query.trim()) ||
        o.id.includes(q.replace(/\s+/g, "_"))
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current;
    searchRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      trigger?.focus();
    };
  }, [open]);

  const save = (selected: string, customText: string) => {
    setError(null);
    startTransition(async () => {
      const res = await saveMerchantIndustry(selected, customText);
      if (!res.ok) {
        setError(
          res.error === "owner_only"
            ? L("শুধু মালিক ইন্ডাস্ট্রি বদলাতে পারবেন।", "Only the owner can change the industry.")
            : L("সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।", "Could not save. Please try again.")
        );
        return;
      }
      setSavedLabel(res.label ?? null);
      setOpen(false);
      router.refresh();
    });
  };

  return (
    <>
      {variant === "pill" ? (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          className="inline-flex min-h-11 max-w-full items-center truncate rounded-full border border-amber-400/45 bg-amber-400/10 px-3 py-1 text-[11px] font-black text-amber-200 transition hover:bg-amber-400/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
        >
          {savedLabel
            ? `${L("ইন্ডাস্ট্রি", "Industry")}: ${savedLabel}`
            : `${L("ইন্ডাস্ট্রি নির্বাচন করুন", "Select industry")} →`}
        </button>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          className="group flex min-h-11 w-full items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5 text-left transition hover:border-brass-500/35 hover:bg-white/[0.045] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/70"
        >
          <span className="shrink-0 rounded-full border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-amber-200">
            {L("গুরুত্বপূর্ণ", "High")}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block break-words text-sm font-bold leading-snug text-white">{title}</span>
            <span className="mt-0.5 block text-[11px] leading-relaxed text-zinc-400">{detail}</span>
          </span>
          <span className="shrink-0 text-xs font-black text-brass-300 group-hover:text-brass-200">
            {actionLabel ?? L("নির্বাচন করুন", "Select")} →
          </span>
        </button>
      )}

      {open ? (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-6"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={L("আপনার ইন্ডাস্ট্রি নির্বাচন করুন", "Select your industry")}
            className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl border border-white/[0.12] bg-[#101613] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-black tracking-tight text-white">
                  {L("আপনার সার্ভিস / ইন্ডাস্ট্রি কোনটি?", "What is your service / industry?")}
                </h2>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                  {L(
                    "একবার নির্বাচন করলেই হোমপেজ, ওয়ার্কস্পেস ও পাবলিক পেজে এই নামটাই দেখাবে। পরে Settings থেকে বদলানো যাবে।",
                    "Pick once and this name shows on your homepage, workspace and public page. You can change it later in Settings."
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={L("বন্ধ করুন", "Close")}
                className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.045] text-sm font-black text-zinc-200 hover:bg-white/[0.09]"
              >
                ✕
              </button>
            </div>

            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={L("ইন্ডাস্ট্রি খুঁজুন… যেমন: পার্লার, ক্লিনিক, কোচিং", "Search industry… e.g. parlour, clinic, coaching")}
              aria-label={L("ইন্ডাস্ট্রি খুঁজুন", "Search industry")}
              className="mt-4 min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080c0b] px-3.5 text-base text-white placeholder:text-zinc-500 focus:border-brass-500 focus:outline-none"
            />

            {error ? (
              <p role="alert" className="mt-3 rounded-xl border border-red-400/30 bg-red-400/[0.07] px-3 py-2 text-xs text-red-100">
                {error}
              </p>
            ) : null}

            <ul className="mt-3 grid flex-1 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-2" aria-label={L("ইন্ডাস্ট্রির তালিকা", "Industry list")}>
              {options.map((o) => (
                <li key={o.id}>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => save(o.id, "")}
                    className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-left transition hover:border-brass-500/45 hover:bg-brass-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/70 disabled:opacity-50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-white">{bn ? o.name.bn : o.name.en}</span>
                      <span className="block truncate text-[11px] text-zinc-400">{bn ? o.name.en : o.name.bn}</span>
                    </span>
                    <span aria-hidden="true" className="shrink-0 text-xs font-black text-brass-300">→</span>
                  </button>
                </li>
              ))}
              {options.length === 0 ? (
                <li className="px-2 py-4 text-center text-xs text-zinc-400 sm:col-span-2">
                  {L("মিল পাওয়া যায়নি — নিচে নিজের ইন্ডাস্ট্রির নাম লিখুন।", "No match — write your industry name below.")}
                </li>
              ) : null}
            </ul>

            <form
              className="mt-3 flex gap-2 border-t border-white/[0.08] pt-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (custom.trim().length >= 2) save("general_service", custom);
              }}
            >
              <input
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                maxLength={72}
                placeholder={L("অন্যান্য হলে প্রকৃত নাম লিখুন", "Other? Write the actual name")}
                aria-label={L("অন্যান্য ইন্ডাস্ট্রির নাম", "Other industry name")}
                className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/[0.12] bg-[#080c0b] px-3.5 text-base text-white placeholder:text-zinc-500 focus:border-brass-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={pending || custom.trim().length < 2}
                className="min-h-11 shrink-0 rounded-xl bg-brass-500 px-4 text-xs font-black text-ink-950 transition hover:bg-brass-400 disabled:opacity-40"
              >
                {pending ? L("সংরক্ষণ হচ্ছে…", "Saving…") : L("সংরক্ষণ করুন", "Save")}
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
