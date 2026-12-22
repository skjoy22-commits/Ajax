"use client";

import { useState } from "react";

interface AdCampaign {
  id: string;
  name: string;
  platform: string;
  status: "Active" | "Paused";
  budget: string;
  clicks: number;
  leads: number;
  cpa: string;
  headline: string;
  body: string;
  cta: string;
}

export function AdsStudioClient({ initialAds, merchantSlug }: { initialAds: AdCampaign[]; merchantSlug: string }) {
  const [ads, setAds] = useState<AdCampaign[]>(initialAds);
  const [targetService, setTargetService] = useState("Bridal & Special Occasion");
  const [platform, setPlatform] = useState("Facebook / Instagram Feed & Reels");
  const [angle, setAngle] = useState("Limited Time Discount (Urgency)");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editHeadline, setEditHeadline] = useState("");
  const [editBody, setEditBody] = useState("");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // New ad form
  const [newAdName, setNewAdName] = useState("");
  const [newAdBudget, setNewAdBudget] = useState("");

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Dynamic preview text based on selected angle & service
  const getDynamicHeadline = () => {
    if (angle.includes("Urgency")) return `Exclusive 20% OFF on ${targetService} in Dhaka!`;
    if (angle.includes("Social Proof")) return `Premium ${targetService}, booked in minutes`;
    return `Doorstep ${targetService} at Your Convenient Time`;
  };

  const getDynamicBody = () => {
    if (angle.includes("Urgency")) {
      return `বুক করুন সহজে — কোনো অগ্রিম ঝামেলা ছাড়াই! আমাদের প্রিমিয়াম প্যাকেজে পাচ্ছেন ২০% বিশেষ ছাড়। আজই আপনার স্লট রিজার্ভ করুন।`;
    }
    if (angle.includes("Social Proof")) {
      return `ঢাকার শীর্ষ প্রফেশনালদের সাথে আপনার প্রিমিয়াম সার্ভিস নিশ্চিত করুন। শতভাগ গ্রাহক সন্তুষ্টি এবং নিশ্চিত কোয়ালিটি।`;
    }
    return `ঘরের স্বাচ্ছন্দ্যে উপভোগ করুন এক্সক্লুসিভ পার্লার ও স্টুডিও সার্ভিস। সরাসরি হোয়াটসঅ্যাপে বুকিং ও রিয়েল-টাইম কনফার্মেশন।`;
  };

  const handleGenerateVariant = () => {
    showToast(`Generated fresh ad copy for ${targetService} on ${platform}!`);
  };

  const handleCreateAd = (e: React.FormEvent) => {
    e.preventDefault();
    const newAd: AdCampaign = {
      id: "ad-" + Date.now(),
      name: newAdName.trim() || `${targetService} Promo`,
      platform,
      status: "Active",
      budget: `৳ ${newAdBudget || "2,000"} / week`,
      clicks: 0,
      leads: 0,
      cpa: "৳ 0.00",
      headline: getDynamicHeadline(),
      body: getDynamicBody(),
      cta: platform.includes("Google") ? "Book Now" : "Book on WhatsApp",
    };

    setAds((prev) => [newAd, ...prev]);
    setShowCreateModal(false);
    setNewAdName("");
    setNewAdBudget("");
    showToast(`Ad draft "${newAd.name}" saved in this workspace. Connect an ad account to publish it.`);
  };

  const toggleStatus = (id: string) => {
    setAds((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: a.status === "Active" ? "Paused" : "Active" } : a))
    );
    showToast("Ad status updated!");
  };

  const startEdit = (ad: AdCampaign) => {
    setEditingId(ad.id);
    setEditHeadline(ad.headline);
    setEditBody(ad.body);
  };

  const saveEdit = (id: string) => {
    setAds((prev) =>
      prev.map((a) => (a.id === id ? { ...a, headline: editHeadline, body: editBody } : a))
    );
    setEditingId(null);
    showToast("Ad copy updated successfully!");
  };

  return (
    <div className="space-y-6 text-zinc-100">
      {/* Toast Notification */}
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
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Paid Acquisition & Meta Ads</span>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black tracking-tight text-white">Ads Studio</h1>
            <p className="text-xs text-zinc-400">Generate high-converting ad copy and track paid campaigns on Meta, Google, and TikTok.</p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl metallic-brass-btn text-ink-950 px-4 text-xs font-bold transition shadow-sm cursor-pointer self-start sm:self-auto"
          >
            <span>+ Create New Ad</span>
          </button>
        </div>
      </div>

      {/* Ads Creative Generator Box - Luxury Obsidian & Brass */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0E1512]/90 backdrop-blur-md p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between pb-1 border-b border-white/[0.06]">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <span className="text-brass-400">✨</span>
            <span>Mitra AI Ad Copy & Format Generator</span>
          </h2>
          <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-brass-500/20 text-brass-300 border border-brass-500/30">
            Creative draft
          </span>
        </div>
        <p className="text-xs text-zinc-400">
          Generate ready-to-run copy in Bengali and English tailored to your services.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1">Target Service</label>
            <select
              value={targetService}
              onChange={(e) => setTargetService(e.target.value)}
              className="w-full rounded-xl border border-white/[0.12] bg-[#121915] px-3 py-2 text-xs font-medium text-white focus:outline-none focus:border-brass-500 cursor-pointer"
            >
              <option>All Services (General Brand)</option>
              <option>Bridal & Special Occasion</option>
              <option>Corporate Photography</option>
              <option>Home Spa & Wellness</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1">Target Platform</label>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              className="w-full rounded-xl border border-white/[0.12] bg-[#121915] px-3 py-2 text-xs font-medium text-white focus:outline-none focus:border-brass-500 cursor-pointer"
            >
              <option>Facebook / Instagram Feed & Reels</option>
              <option>Google Search Ads</option>
              <option>TikTok / YouTube Shorts</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1">Campaign Angle</label>
            <select
              value={angle}
              onChange={(e) => setAngle(e.target.value)}
              className="w-full rounded-xl border border-white/[0.12] bg-[#121915] px-3 py-2 text-xs font-medium text-white focus:outline-none focus:border-brass-500 cursor-pointer"
            >
              <option>Limited Time Discount (Urgency)</option>
              <option>Social Proof & 5-Star Reviews</option>
              <option>Convenience & Doorstep Booking</option>
            </select>
          </div>
        </div>

        {/* Live Dynamic Preview */}
        <div className="rounded-xl border border-brass-500/30 bg-black/40 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold text-brass-400 tracking-wider">Live Ad Copy Variant</span>
            <span className="text-[11px] text-zinc-400 font-mono">Auto-tailored to {targetService}</span>
          </div>
          <div className="text-xs font-bold text-white">{getDynamicHeadline()}</div>
          <p className="text-xs text-zinc-300 leading-relaxed font-sans">{getDynamicBody()}</p>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={handleGenerateVariant}
            className="rounded-xl bg-white/[0.08] hover:bg-white/[0.12] border border-brass-500/40 text-brass-400 px-4 py-2 text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
          >
            <span>✨</span>
            <span>Generate New Copy Variant</span>
          </button>
        </div>
      </div>

      {/* Ad Campaigns List */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold text-white flex items-center justify-between">
          <span>Ad Drafts ({ads.length})</span>
          <span className="text-xs text-zinc-400 font-normal">Connect Meta/Google to sync live metrics</span>
        </h2>

        {ads.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] p-10 text-center">
            <p className="text-sm font-semibold text-white">No ad drafts yet</p>
            <p className="mx-auto mt-1 max-w-md text-xs text-zinc-400">
              Create a draft above. Live clicks, leads and cost metrics will appear only after a real ad account is connected.
            </p>
          </div>
        ) : null}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ads.map((ad) => (
            <div
              key={ad.id}
              className="rounded-2xl border border-white/[0.08] bg-[#0E1512]/90 backdrop-blur-md p-4 shadow-xl flex flex-col justify-between space-y-3 hover:border-brass-500/30 transition-all"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white">{ad.name}</span>
                    <span className="text-[10px] font-mono text-zinc-400">({ad.platform})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleStatus(ad.id)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer transition ${ad.status === "Active"
                        ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                        : "bg-zinc-700/40 text-zinc-400 border border-white/[0.08]"
                      }`}
                  >
                    {ad.status}
                  </button>
                </div>

                {/* Ad Creative Card Preview */}
                {editingId === ad.id ? (
                  <div className="space-y-2 p-3 bg-black/50 rounded-xl border border-brass-500/40 mb-3">
                    <input
                      type="text"
                      value={editHeadline}
                      onChange={(e) => setEditHeadline(e.target.value)}
                      className="w-full text-xs font-bold text-white bg-[#121915] border border-white/[0.12] rounded px-2 py-1 focus:outline-none"
                    />
                    <textarea
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                      rows={3}
                      className="w-full text-xs text-zinc-300 bg-[#121915] border border-white/[0.12] rounded px-2 py-1 focus:outline-none resize-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="text-[11px] text-zinc-400 hover:text-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEdit(ad.id)}
                        className="text-[11px] font-bold text-ink-950 bg-brass-500 rounded px-3 py-1 cursor-pointer"
                      >
                        Save Copy
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 bg-black/40 rounded-xl border border-white/[0.06] mb-3 space-y-1.5">
                    <div className="text-xs font-bold text-brass-400">{ad.headline}</div>
                    <p className="text-xs text-zinc-300 leading-relaxed font-sans">{ad.body}</p>
                    <div className="pt-2 flex items-center justify-between border-t border-white/[0.06]">
                      <span className="text-[11px] text-zinc-400">CTA: <strong className="text-white">{ad.cta}</strong></span>
                      <span className="text-[11px] text-brass-400 font-bold font-mono">ajax.bio/{merchantSlug}</span>
                    </div>
                  </div>
                )}

                {/* Metrics */}
                <div className="grid grid-cols-3 gap-2 text-center py-2 bg-black/30 border border-white/[0.05] rounded-xl mb-3">
                  <div>
                    <div className="text-[10px] text-zinc-400">Clicks</div>
                    <div className="text-xs font-bold text-white font-mono">{ad.clicks}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-zinc-400">Leads</div>
                    <div className="text-xs font-bold text-emerald-400 font-mono">{ad.leads}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-zinc-400">Cost/Lead</div>
                    <div className="text-xs font-bold text-brass-400 font-mono">{ad.cpa}</div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
                <span className="text-xs font-semibold text-zinc-400 font-mono">{ad.budget}</span>
                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => startEdit(ad)}
                    className="text-xs font-bold text-zinc-300 hover:text-brass-400 transition cursor-pointer"
                  >
                    Edit Ad
                  </button>
                  <button
                    type="button"
                    onClick={() => showToast("Connect an ad account to view live performance.")}
                    className="text-xs font-bold text-brass-400 hover:underline cursor-pointer"
                  >
                    View Analytics →
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Create Ad Modal - Luxury Obsidian & Brass */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:items-center sm:p-4">
          <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl bg-[#121915] p-4 sm:p-6 shadow-2xl border border-white/[0.12] space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-bold text-white">Create Ad Draft</h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-zinc-400 hover:text-white text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateAd} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Campaign Title</label>
                <input
                  type="text"
                  required
                  value={newAdName}
                  onChange={(e) => setNewAdName(e.target.value)}
                  placeholder="e.g. Ramadan Special Discount"
                  className="w-full rounded-xl border border-white/[0.12] bg-black/40 px-3 py-2 text-xs text-white placeholder-zinc-400 focus:outline-none focus:border-brass-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Weekly Budget (৳)</label>
                <input
                  type="number"
                  required
                  min="500"
                  value={newAdBudget}
                  onChange={(e) => setNewAdBudget(e.target.value)}
                  placeholder="e.g. 3500"
                  className="w-full rounded-xl border border-white/[0.12] bg-black/40 px-3 py-2 text-xs font-mono text-white placeholder-zinc-400 focus:outline-none focus:border-brass-500"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl border border-white/[0.12] text-xs font-semibold text-zinc-400 hover:text-white hover:bg-white/[0.05]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="metallic-brass-btn px-5 py-2 rounded-xl text-ink-950 text-xs font-bold cursor-pointer"
                >
                  Launch Campaign
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
