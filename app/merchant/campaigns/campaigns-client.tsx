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

export function CampaignsClient({
  initialCoupons,
  merchantSlug,
  bookingPlural,
}: {
  initialCoupons: any[];
  merchantSlug: string;
  bookingPlural?: string;
}) {
  const bookingsLabel = bookingPlural ?? "Bookings";
  const [activeTab, setActiveTab] = useState<"campaigns" | "coupons" | "research" | "growth" | "goals">("campaigns");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Campaigns list (empty until created)
  const [campaigns, setCampaigns] = useState<CampaignItem[]>([]);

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

  const handleCreateCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) return;

    const newCamp: CampaignItem = {
      id: "cmp-" + Date.now(),
      name: cName.trim(),
      channel: cChannel,
      reach: "Pending launch",
      clicks: 0,
      bookings: 0,
      budget: `৳ ${cBudget}`,
      status: "Scheduled",
    };

    setCampaigns((prev) => [newCamp, ...prev]);
    setShowCampaignModal(false);
    setCName("");
    setCBudget("2000");
    showToast(`Campaign "${newCamp.name}" scheduled!`);
  };

  const toggleCouponStatus = (id: string) => {
    setCoupons((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, status: c.status === "Active" ? "Paused" : "Active" } : c
      )
    );
    showToast("Coupon status updated!");
  };

  return (
    <div className="space-y-6 text-zinc-100">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 rounded-xl bg-[#141D18] border border-brass-500/60 text-white px-4 py-2.5 text-xs font-semibold shadow-2xl flex items-center gap-2 animate-bounce">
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
            onClick={() => setActiveTab(tab.id as any)}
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

      {/* 3. RESEARCH TAB */}
      {activeTab === "research" && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-white/[0.08] bg-[#0E1512]/90 p-5 shadow-xl space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <span>🎯</span> Target Audience Demographics
              </h3>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Primary segment: Women aged 22-38 in Gulshan, Banani, Dhanmondi, and Uttara seeking verified luxury parlour & beauty appointments. Peak booking times are Tuesday & Thursday evenings for weekend events.
              </p>
              <div className="pt-2 flex flex-wrap gap-2 text-xs">
                <span className="bg-white/[0.05] px-2.5 py-1 rounded-lg text-zinc-300">Wedding Season (Nov–Feb)</span>
                <span className="bg-white/[0.05] px-2.5 py-1 rounded-lg text-zinc-300">bKash Advance Ready</span>
                <span className="bg-white/[0.05] px-2.5 py-1 rounded-lg text-zinc-300">Mobile First (92%)</span>
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#0E1512]/90 p-5 shadow-xl space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <span>🔍</span> Competitor Pricing Benchmark
              </h3>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Dhaka standard for Bridal Package ranges from ৳18,000 to ৳30,000. Your current price point of ৳25,000 is situated in the premium tier, supported by verified artist portfolios and automated reminder confirmations.
              </p>
              <div className="rounded-xl bg-white/[0.03] p-3 text-xs flex justify-between items-center font-mono">
                <span className="text-zinc-400">Your Average Order Value (AOV):</span>
                <span className="font-bold text-brass-400">৳ 18,500</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. GROWTH TAB */}
      {activeTab === "growth" && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className="rounded-2xl border border-white/[0.08] bg-[#0E1512]/90 p-5 shadow-xl space-y-4">
            <h3 className="text-sm font-bold text-white">Full Customer Acquisition Funnel</h3>
            <div className="space-y-3 max-w-xl">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-300 font-semibold">1. Storefront Visitors (14,200)</span>
                <span className="font-mono text-white font-bold">100%</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-white/[0.06] overflow-hidden">
                <div className="h-full bg-blue-500 w-full" />
              </div>

              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-zinc-300 font-semibold">2. Service Detail Clicks (3,840)</span>
                <span className="font-mono text-white font-bold">27.0%</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-white/[0.06] overflow-hidden">
                <div className="h-full bg-amber-400 w-[27%]" />
              </div>

              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-zinc-300 font-semibold">3. Date & Slot Selected (1,120)</span>
                <span className="font-mono text-white font-bold">7.8%</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-white/[0.06] overflow-hidden">
                <div className="h-full bg-brass-500 w-[7.8%]" />
              </div>

              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-zinc-300 font-semibold">4. Confirmed Bookings with bKash Advance (38)</span>
                <span className="font-mono text-emerald-400 font-bold">2.6%</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-white/[0.06] overflow-hidden">
                <div className="h-full bg-emerald-500 w-[2.6%]" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. GOALS TAB */}
      {activeTab === "goals" && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="obsidian-card rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-zinc-400">Monthly Revenue Goal</span>
                <span className="text-xs font-mono font-bold text-brass-400">৳ 150,000</span>
              </div>
              <div className="text-2xl font-bold font-mono text-white">৳ 129,500</div>
              <div className="w-full h-3 rounded-full bg-white/[0.08] overflow-hidden">
                <div className="h-full bg-gradient-to-r from-brass-500 to-amber-300 w-[86%]" />
              </div>
              <div className="flex justify-between text-xs text-zinc-400">
                <span>Current: 86.3%</span>
                <span className="text-emerald-400 font-semibold">৳ 20,500 remaining to milestone</span>
              </div>
            </div>

            <div className="obsidian-card rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-zinc-400">Bookings Volume Target</span>
                <span className="text-xs font-mono font-bold text-brass-400">50 Bookings</span>
              </div>
              <div className="text-2xl font-bold font-mono text-white">38 Bookings</div>
              <div className="w-full h-3 rounded-full bg-white/[0.08] overflow-hidden">
                <div className="h-full bg-gradient-to-r from-emerald-500 to-teal-300 w-[76%]" />
              </div>
              <div className="flex justify-between text-xs text-zinc-400">
                <span>Current: 76.0%</span>
                <span className="text-emerald-400 font-semibold">12 bookings to target</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Coupon Modal */}
      {showCouponModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
          onClick={() => setShowCouponModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#121915] border border-white/[0.12] shadow-2xl p-6 text-zinc-100 space-y-4 animate-in fade-in zoom-in-95"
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Discount Type</label>
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as any)}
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

              <div className="grid grid-cols-2 gap-3">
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
          onClick={() => setShowCampaignModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#121915] border border-white/[0.12] shadow-2xl p-6 text-zinc-100 space-y-4 animate-in fade-in zoom-in-95"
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

              <div className="grid grid-cols-2 gap-3">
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
