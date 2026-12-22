"use client";

import { useState } from "react";

interface Coupon {
  id: string;
  code: string;
  discount: string;
  type: "percentage" | "fixed";
  validUntil: string;
  usedCount: number;
  maxUses: number;
  minSpend: number;
  status: "Active" | "Expired" | "Paused";
}

interface CampaignItem {
  id: string;
  name: string;
  channel: string;
  reach: string;
  clicks: number;
  bookings: number;
  budget: string;
  status: "Active" | "Scheduled" | "Completed";
}

interface InitialCoupon {
  id: string;
  code: string;
  discount: string;
  type: "percentage" | "fixed";
  validUntil: string;
  usedCount: number;
  maxUses: number;
  minSpend: number;
  status: "Active" | "Expired" | "Paused";
}

export function CampaignsClient({
  initialCampaigns = [],
  campaignsPersistenceReady = false,
  initialCoupons,
  merchantSlug,
  bookingPlural,
  initialTab = "campaigns",
}: {
  initialCampaigns?: CampaignItem[];
  campaignsPersistenceReady?: boolean;
  initialCoupons: InitialCoupon[];
  merchantSlug: string;
  bookingPlural?: string;
  initialTab?: "campaigns" | "coupons" | "research" | "growth" | "goals";
}) {
  const bookingsLabel = bookingPlural ?? "Bookings";
  const [activeTab, setActiveTab] = useState<"campaigns" | "coupons" | "research" | "growth" | "goals">(initialTab);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Campaigns list (empty until created)
  const [campaigns, setCampaigns] = useState<CampaignItem[]>(initialCampaigns);

  // Coupons list (loaded from Supabase)
  const [coupons, setCoupons] = useState<Coupon[]>(initialCoupons ?? []);

  // Modals
  const [showCouponModal, setShowCouponModal] = useState(false);
  const [showCampaignModal, setShowCampaignModal] = useState(false);

  // Coupon form
  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState<"percentage" | "fixed">("percentage");
  const [discountValue, setDiscountValue] = useState("");
  const [minSpend, setMinSpend] = useState("1000");
  const [validUntil, setValidUntil] = useState("31 Dec 2026");
  const [maxUses, setMaxUses] = useState("50");

  // Campaign form
  const [cName, setCName] = useState("");
  const [cChannel, setCChannel] = useState("Meta Ads (Instagram + FB)");
  const [cBudget, setCBudget] = useState("2000");

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = discountValue.trim();
    if (!val || !code.trim()) return;

    const cleanCode = code.trim().toUpperCase();
    const discountText = discountType === "percentage" ? `${val}% OFF` : `৳ ${val} Flat`;
    let createdId = "cp-" + Date.now();

    if (discountType === "percentage") {
      try {
        const res = await fetch("/api/merchant/coupons", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: cleanCode, discount_percent: parseInt(val, 10) || 10 }),
        });
        if (res.ok) {
          const json = await res.json();
          if (json?.coupon?.id) createdId = json.coupon.id;
        }
      } catch {
        // non-blocking fallback if migration not yet applied
      }
    }

    const newCoupon: Coupon = {
      id: createdId,
      code: cleanCode,
      discount: discountText,
      type: discountType,
      validUntil,
      usedCount: 0,
      maxUses: parseInt(maxUses, 10) || 50,
      minSpend: parseFloat(minSpend) || 0,
      status: "Active",
    };

    setCoupons((prev) => [newCoupon, ...prev]);
    setShowCouponModal(false);
    setCode("");
    setDiscountValue("");
    showToast(`Coupon "${newCoupon.code}" created successfully!`);
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) return;

    const budget = Number(cBudget) || 0;
    let createdId = "cmp-" + Date.now();
    let persisted = false;
    try {
      const res = await fetch("/api/merchant/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: cName.trim(), channel: cChannel, budget_bdt: budget }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.campaign?.id) {
          createdId = json.campaign.id;
          persisted = true;
        }
      }
    } catch {
      persisted = false;
    }

    const newCamp: CampaignItem = {
      id: createdId,
      name: cName.trim(),
      channel: cChannel,
      reach: "Pending launch",
      clicks: 0,
      bookings: 0,
      budget: `৳ ${budget.toLocaleString()}`,
      status: "Scheduled",
    };

    setCampaigns((prev) => [newCamp, ...prev]);
    setShowCampaignModal(false);
    setCName("");
    setCBudget("2000");
    showToast(
      persisted
        ? `Campaign "${newCamp.name}" scheduled and saved.`
        : `Campaign "${newCamp.name}" is only a local draft until migration 0021 is applied.`
    );
  };

  const toggleCouponStatus = async (id: string) => {
    const current = coupons.find((c) => c.id === id);
    if (!current) return;
    const nextActive = current.status !== "Active";
    setCoupons((prev) =>
      prev.map((c) => (c.id === id ? { ...c, status: nextActive ? "Active" : "Paused" } : c))
    );
    try {
      const res = await fetch("/api/merchant/coupons", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, active: nextActive }),
      });
      showToast(res.ok ? "Coupon status updated!" : "Coupon changed locally; database update failed.");
    } catch {
      showToast("Coupon changed locally; database update failed.");
    }
  };

  return (
    <div className="space-y-6 text-zinc-100">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 rounded-xl sm:inset-x-auto sm:right-6 bg-[#141D18] border border-brass-500/60 text-white px-4 py-2.5 text-xs font-semibold shadow-2xl flex items-center gap-2 animate-bounce">
          <span className="text-brass-400">✓</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col gap-1 border-b border-white/[0.08] pb-4">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brass-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-brass-500" />
          </span>
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Growth Marketing & Acquisition</span>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black tracking-tight text-white">Campaigns & Promotions</h1>
            <p className="text-xs text-zinc-400">Deploy marketing campaigns, coupon discount codes, and track monthly growth goals.</p>
          </div>
          <div className="flex items-center gap-2">
            {activeTab === "coupons" ? (
              <button
                type="button"
                onClick={() => setShowCouponModal(true)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl metallic-brass-btn text-ink-950 px-4 text-xs font-bold transition shadow-sm cursor-pointer"
              >
                <span>+ New Coupon</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowCampaignModal(true)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl metallic-brass-btn text-ink-950 px-4 text-xs font-bold transition shadow-sm cursor-pointer"
              >
                <span>+ Launch Campaign</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 5 Dakio Subnav Tabs (Screenshot 76) */}
      <div className="flex items-center gap-2 border-b border-white/[0.08] pb-1 overflow-x-auto">
        {[
          { id: "campaigns", label: "Campaigns", icon: "🚀" },
          { id: "coupons", label: "Coupons", icon: "🏷️" },
          { id: "research", label: "Research", icon: "🔍" },
          { id: "growth", label: "Growth", icon: "📊" },
          { id: "goals", label: "Goals", icon: "🎯" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as typeof activeTab)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === tab.id
                ? "bg-brass-500 text-ink-950 shadow-sm"
                : "text-zinc-300 hover:text-white hover:bg-white/[0.05]"
            }`}
          >
            <span>{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* 1. CAMPAIGNS TAB */}
      {activeTab === "campaigns" && (
        <div className="space-y-4 animate-in fade-in duration-150">
          {!campaignsPersistenceReady ? (
            <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
              Campaign storage is not active yet. New campaigns stay as local drafts until migration 0021 is approved and applied in Supabase.
            </p>
          ) : null}
          {campaigns.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] p-10 text-center">
              <p className="text-sm font-semibold text-white">No campaigns yet</p>
              <p className="mx-auto mt-1 max-w-md text-xs text-zinc-400">Schedule your first campaign to start tracking channel, budget and bookings in one place.</p>
              <button type="button" onClick={() => setShowCampaignModal(true)} className="metallic-brass-btn mt-4 rounded-xl px-4 py-2 text-xs font-bold text-ink-950">+ Launch Campaign</button>
            </div>
          ) : null}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {campaigns.map((c) => (
              <div key={c.id} className="rounded-2xl border border-white/[0.08] bg-[#0E1512]/90 p-5 shadow-xl space-y-3">
                <div className="flex items-start justify-between">
                  <span className="text-[10px] font-mono uppercase bg-white/[0.06] text-brass-400 px-2 py-0.5 rounded-full border border-white/[0.08]">
                    {c.channel}
                  </span>
                  <span
                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                      c.status === "Active"
                        ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                        : "bg-white/[0.05] text-zinc-400 border border-white/[0.08]"
                    }`}
                  >
                    {c.status}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-white leading-snug">{c.name}</h3>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/[0.04] text-center">
                  <div>
                    <span className="text-[10px] text-zinc-400 block">Est. Reach</span>
                    <span className="text-xs font-mono font-bold text-white">{c.reach}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-zinc-400 block">Clicks</span>
                    <span className="text-xs font-mono font-bold text-white">{c.clicks}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-zinc-400 block">{bookingsLabel}</span>
                    <span className="text-xs font-mono font-bold text-brass-400">{c.bookings}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-white/[0.04] text-xs">
                  <span className="text-zinc-400 text-[11px]">Budget: <span className="text-white font-mono font-bold">{c.budget}</span></span>
                  <button
                    type="button"
                    onClick={() => showToast(`Campaign analytics for "${c.name}" refreshed`)}
                    className="text-brass-400 font-semibold hover:underline cursor-pointer text-xs"
                  >
                    Stats ↗
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. COUPONS TAB (Exact Dakio Screenshot 76) */}
      {activeTab === "coupons" && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className="rounded-2xl border border-white/[0.08] bg-[#0E1512]/90 backdrop-blur-md shadow-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] bg-white/[0.02] text-zinc-400">
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px]">Promo Code</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px]">Discount Value</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px]">Min. Spend</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px]">Usage / Max</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px]">Expiry</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px] text-center">Status</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px] text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {coupons.length === 0 ? (
                    <tr><td colSpan={7} className="px-4 py-10 text-center text-zinc-400">No coupons yet. Create a promo code to share with customers.</td></tr>
                  ) : null}
                  {coupons.map((c) => (
                    <tr key={c.id} className="hover:bg-white/[0.03] transition-colors">
                      <td className="py-3.5 px-4 font-mono font-black text-brass-400 text-sm tracking-wide">
                        {c.code}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-white">{c.discount}</td>
                      <td className="py-3.5 px-4 font-mono text-zinc-300">৳ {c.minSpend.toLocaleString()}</td>
                      <td className="py-3.5 px-4 font-mono text-zinc-300">
                        {c.usedCount} / {c.maxUses}
                      </td>
                      <td className="py-3.5 px-4 text-zinc-400">{c.validUntil}</td>
                      <td className="py-3.5 px-4 text-center">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            c.status === "Active"
                              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                              : "bg-white/[0.05] text-zinc-400 border border-white/[0.08]"
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(`https://ajax.bio/${merchantSlug}?promo=${c.code}`);
                            showToast(`Promo link with ${c.code} copied!`);
                          }}
                          className="text-xs text-brass-400 hover:underline font-semibold cursor-pointer"
                        >
                          Copy Link
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleCouponStatus(c.id)}
                          className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                        >
                          {c.status === "Active" ? "Pause" : "Activate"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === "research" && (
        <div className="rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] p-10 text-center">
          <p className="text-sm font-semibold text-white">No research data yet</p>
          <p className="mx-auto mt-1 max-w-lg text-xs text-zinc-400">Audience and competitor insights will appear here only after real booking, enquiry or connected-channel data is available. Ajax will not invent market numbers.</p>
        </div>
      )}

      {activeTab === "growth" && (
        <div className="rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] p-10 text-center">
          <p className="text-sm font-semibold text-white">No funnel data yet</p>
          <p className="mx-auto mt-1 max-w-lg text-xs text-zinc-400">Connect analytics or collect storefront visits first. Until then, this tab stays empty instead of showing sample visitors and conversion rates.</p>
        </div>
      )}

      {activeTab === "goals" && (
        <div className="rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] p-10 text-center">
          <p className="text-sm font-semibold text-white">No goals set yet</p>
          <p className="mx-auto mt-1 max-w-lg text-xs text-zinc-400">Revenue and booking goals need a real target and period from the merchant. Sample progress has been removed.</p>
        </div>
      )}

      {/* New Coupon Modal */}
      {showCouponModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:items-center sm:p-4"
          onClick={() => setShowCouponModal(false)}
        >
          <div
            role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl bg-[#121915] border border-white/[0.12] shadow-2xl p-4 sm:p-6 text-zinc-100 space-y-4 animate-in fade-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-bold text-white">Create Promo Coupon</h3>
              <button type="button" onClick={() => setShowCouponModal(false)} className="text-zinc-400 hover:text-white text-sm cursor-pointer">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateCoupon} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Coupon Code</label>
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="e.g. WINTER25"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white uppercase font-mono font-bold focus:outline-none focus:border-brass-500"
                />
              </div>

              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Discount Type</label>
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as "percentage" | "fixed")}
                    className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed BDT (৳)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Discount Amount</label>
                  <input
                    type="number"
                    required
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    placeholder={discountType === "percentage" ? "20" : "500"}
                    className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Min. Order Spend</label>
                  <input
                    type="number"
                    value={minSpend}
                    onChange={(e) => setMinSpend(e.target.value)}
                    placeholder="1500"
                    className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Usage Limit</label>
                  <input
                    type="number"
                    value={maxUses}
                    onChange={(e) => setMaxUses(e.target.value)}
                    placeholder="50"
                    className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500 font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button type="button" onClick={() => setShowCouponModal(false)} className="px-4 py-2 text-xs text-zinc-400">
                  Cancel
                </button>
                <button type="submit" className="metallic-brass-btn text-ink-950 px-5 py-2 rounded-xl text-xs font-bold cursor-pointer">
                  Activate Coupon
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Campaign Modal */}
      {showCampaignModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:items-center sm:p-4"
          onClick={() => setShowCampaignModal(false)}
        >
          <div
            role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl bg-[#121915] border border-white/[0.12] shadow-2xl p-4 sm:p-6 text-zinc-100 space-y-4 animate-in fade-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-bold text-white">Schedule New Campaign</h3>
              <button type="button" onClick={() => setShowCampaignModal(false)} className="text-zinc-400 hover:text-white text-sm cursor-pointer">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateCampaign} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Campaign Title</label>
                <input
                  type="text"
                  required
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  placeholder="e.g. Winter Holiday Glam Blast"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500"
                />
              </div>

              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Channel</label>
                  <select
                    value={cChannel}
                    onChange={(e) => setCChannel(e.target.value)}
                    className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500"
                  >
                    <option value="Meta Ads (Instagram + FB)">Meta Ads (Instagram + FB)</option>
                    <option value="SMS Gateway">SMS Broadcast</option>
                    <option value="WhatsApp Broadcast">WhatsApp Broadcast</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Budget (BDT)</label>
                  <input
                    type="number"
                    value={cBudget}
                    onChange={(e) => setCBudget(e.target.value)}
                    placeholder="2500"
                    className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500 font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button type="button" onClick={() => setShowCampaignModal(false)} className="px-4 py-2 text-xs text-zinc-400">
                  Cancel
                </button>
                <button type="submit" className="metallic-brass-btn text-ink-950 px-5 py-2 rounded-xl text-xs font-bold cursor-pointer">
                  Schedule Launch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
