"use client";

import { useState } from "react";

interface PostItem {
  id: string;
  title: string;
  channel: "Facebook" | "Instagram" | "WhatsApp" | "SMS";
  status: "needs_copy" | "draft" | "scheduled" | "missed" | "published";
  scheduledDate: string;
  bnCopy: string;
  enCopy: string;
  tags: string[];
  theme: string;
}

export function ContentStudioClient({
  initialSnippets,
  defaultService = "Core Service",
}: {
  initialSnippets?: any[];
  defaultService?: string;
} = {}) {
  const [plannerView, setPlannerView] = useState<"week" | "month">("week");
  const [activeTab, setActiveTab] = useState<"needs_copy" | "draft" | "scheduled" | "missed" | "published">("draft");
  const [showModal, setShowModal] = useState(false);
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Form State for + New Post
  const [postTitle, setPostTitle] = useState("");
  const [postChannel, setPostChannel] = useState<"Facebook" | "Instagram" | "WhatsApp" | "SMS">("Facebook");
  const [postTheme, setPostTheme] = useState("Offer & Promo");
  const [serviceFocus, setServiceFocus] = useState(defaultService);
  const [postDate, setPostDate] = useState(new Date().toISOString().slice(0, 10));
  const [generating, setGenerating] = useState(false);
  const [generatedBn, setGeneratedBn] = useState("");
  const [generatedEn, setGeneratedEn] = useState("");

  const [posts, setPosts] = useState<PostItem[]>([]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleGenerateAiCopy = async () => {
    setGenerating(true);
    try {
      const [bnRes, enRes] = await Promise.all([
        fetch("/api/merchant/mitra/promo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ serviceName: serviceFocus, language: "bn" }),
        }),
        fetch("/api/merchant/mitra/promo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ serviceName: serviceFocus, language: "en" }),
        }),
      ]);
      const bnJson = bnRes.ok ? await bnRes.json() : null;
      const enJson = enRes.ok ? await enRes.json() : null;
      setGeneratedBn(
        bnJson?.copy ??
          `✨ ${serviceFocus}-এ সীমিত সময়ের স্পেশাল ডিসকাউন্ট! আজই অ্যাপয়েন্টমেন্ট স্লট বুক করুন।`
      );
      setGeneratedEn(
        enJson?.copy ??
          `Looking for premier ${serviceFocus}? Book your verified appointment slot now via Ajax.`
      );
      showToast(`Mitra AI (${bnJson?.model ?? "template-fallback"}) generated fresh copy!`);
    } catch {
      showToast("Could not reach AI service. Please try again.");
    } finally {
      setGenerating(false);
    }
  };

  const handleSavePost = (e: React.FormEvent) => {
    e.preventDefault();
    const newPost: PostItem = {
      id: "p-" + Date.now(),
      title: postTitle.trim() || `${serviceFocus} Campaign`,
      channel: postChannel,
      status: "scheduled",
      scheduledDate: postDate,
      bnCopy: generatedBn || "নতুন অফার আসছে...",
      enCopy: generatedEn || "Exciting new announcement coming soon...",
      tags: ["#AjaxExclusive", `#${serviceFocus.replace(/\s+/g, "")}`],
      theme: postTheme,
    };
    setPosts((prev) => [newPost, ...prev]);
    setShowModal(false);
    setPostTitle("");
    setGeneratedBn("");
    setGeneratedEn("");
    showToast("Local draft saved here only. Use Social & Calendar to schedule real publishing.");
  };

  const filteredPosts = posts.filter((p) => p.status === activeTab);

  // 7-day planner for the current local week (Sunday-Saturday)
  const today = new Date();
  const weekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay());
  const plannerDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + index);
    const fullDate = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");
    return {
      day: date.toLocaleDateString("en-GB", { weekday: "short" }).toUpperCase(),
      date: String(date.getDate()),
      fullDate,
      isToday: date.toDateString() === today.toDateString(),
    };
  });
  const todayLabel = today
    .toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })
    .toUpperCase();
  const weekRangeLabel = `${new Date(`${plannerDays[0].fullDate}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} – ${new Date(`${plannerDays[6].fullDate}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;
  const todayIso = plannerDays.find((d) => d.isToday)?.fullDate;
  const dueToday = posts.filter((p) => p.scheduledDate === todayIso);

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 rounded-xl sm:inset-x-auto sm:right-6 bg-ink-900 border border-brass-500/50 text-white px-4 py-2.5 text-xs font-semibold shadow-2xl flex items-center gap-2 animate-bounce">
          <span className="text-brass-400">✓</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header matching Dakio Screenshot 73 */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-2 w-2 rounded-full bg-brass-500 animate-pulse" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-brass-400">Content Studio</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white mt-1">Content Studio</h1>
          <p className="text-xs text-zinc-300">Plan posts, schedule social media updates, and let Mitra AI craft high-converting copy.</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHowItWorks(!showHowItWorks)}
            className="px-3 py-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] text-zinc-300 hover:text-white hover:bg-white/[0.08] text-xs font-semibold transition cursor-pointer"
          >
            How it works
          </button>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="metallic-brass-btn px-4 py-2 rounded-xl text-ink-950 text-xs font-black shadow-md cursor-pointer flex items-center gap-1.5"
          >
            <span>+ New post</span>
          </button>
        </div>
      </div>

      {/* "How it works" Accordion Banner */}
      {showHowItWorks && (
        <div className="rounded-2xl border border-brass-500/30 bg-brass-500/5 p-4 text-xs text-zinc-300 space-y-2 animate-in fade-in">
          <p className="font-bold text-white text-sm">How Content Studio Drives Client Bookings:</p>
          <ul className="list-disc pl-5 space-y-1 text-zinc-300">
            <li><strong className="text-zinc-200">AI Copywriter:</strong> Select any service from your catalog, and Mitra AI writes both Bangla and English copy with relevant hashtags.</li>
            <li><strong className="text-zinc-200">Visual Weekly Planner:</strong> Plan what goes live each day so you maintain steady social consistency on Facebook and Instagram.</li>
            <li><strong className="text-zinc-200">1-Click Clipboard:</strong> Directly copy formatted post text to paste into Meta Business Suite or WhatsApp Broadcasts.</li>
          </ul>
        </div>
      )}

      {/* UP TODAY Dark Alert Card (Exact Dakio Screenshot 73) */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#121915]/95 p-5 shadow-xl backdrop-blur-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-brass-400 block mb-1">
            UP TODAY · {todayLabel}
          </span>
          <h3 className="text-base font-bold text-white">{dueToday.length > 0 ? `${dueToday.length} post${dueToday.length === 1 ? "" : "s"} due today` : "Nothing due today"}</h3>
          <p className="text-xs text-zinc-300 mt-0.5">Plan a post and it shows up here on the day so you never miss an audience touchpoint.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="px-3.5 py-2 rounded-xl bg-brass-500 text-ink-950 font-bold text-xs hover:bg-brass-400 transition cursor-pointer"
          >
            + New post
          </button>
          <button
            type="button"
            onClick={() => {
              setPostTheme("Offer & Promo");
              setShowModal(true);
            }}
            className="px-3.5 py-2 rounded-xl border border-white/[0.1] bg-white/[0.05] text-zinc-200 font-semibold text-xs hover:bg-white/[0.1] transition cursor-pointer"
          >
            Write one now
          </button>
        </div>
      </div>

      {/* Planner Calendar Section (Exact Dakio Screenshot 73) */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#121915]/90 p-5 shadow-xl backdrop-blur-xl space-y-4">
        <div className="flex items-center justify-between pb-1 border-b border-white/[0.06]">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-bold text-white">Planner</h2>
            <div className="flex rounded-lg bg-black/40 p-0.5 border border-white/[0.08] text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setPlannerView("week")}
                className={`px-2.5 py-1 rounded-md transition cursor-pointer ${plannerView === "week" ? "bg-brass-500 text-ink-950 font-bold shadow-xs" : "text-zinc-300 hover:text-white"
                  }`}
              >
                Week
              </button>
              <button
                type="button"
                onClick={() => setPlannerView("month")}
                className={`px-2.5 py-1 rounded-md transition cursor-pointer ${plannerView === "month" ? "bg-brass-500 text-ink-950 font-bold shadow-xs" : "text-zinc-300 hover:text-white"
                  }`}
              >
                Month
              </button>
            </div>
            <span className="text-xs text-zinc-300 font-mono hidden sm:inline">{weekRangeLabel}</span>
          </div>

          <span className="text-[11px] text-zinc-300 font-mono">
            {posts.filter((p) => p.status === "scheduled").length} Scheduled
          </span>
        </div>

        {/* 7-Day Columns */}
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5">
          {plannerDays.map((d) => {
            const dayPosts = posts.filter((p) => p.scheduledDate === d.fullDate);
            return (
              <div
                key={d.fullDate}
                className={`rounded-xl border p-3 flex flex-col justify-between min-h-[110px] transition ${d.isToday
                  ? "border-brass-400/80 bg-brass-500/10 shadow-md shadow-brass-500/10 ring-1 ring-brass-400/30"
                  : "border-white/[0.06] bg-white/[0.02] hover:border-white/[0.12] hover:bg-white/[0.04]"
                  }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-[10px] font-bold uppercase tracking-wider ${d.isToday ? "text-brass-400" : "text-zinc-300"}`}>
                    {d.day}
                  </span>
                  <span className={`text-xs font-mono font-bold ${d.isToday ? "text-white" : "text-zinc-300"}`}>
                    {d.date}
                  </span>
                </div>

                <div className="my-1.5 space-y-1">
                  {dayPosts.map((dp) => (
                    <div
                      key={dp.id}
                      className="rounded bg-black/50 border border-white/[0.08] p-1 text-[10px] text-zinc-200 truncate"
                      title={dp.title}
                    >
                      <span className="text-brass-400 mr-1">●</span>
                      {dp.title}
                    </div>
                  ))}
                  {dayPosts.length === 0 && (
                    <span className="text-[10px] text-zinc-300 italic">No posts</span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setPostDate(d.fullDate);
                    setShowModal(true);
                  }}
                  className="text-[10px] text-zinc-300 hover:text-brass-400 text-left font-semibold cursor-pointer transition"
                >
                  + Add
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Posts Status Tabs & Filter (Exact Dakio Screenshot 73) */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#121915]/90 p-5 shadow-xl backdrop-blur-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-white/[0.06] pb-3">
          <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-none">
            {[
              { id: "draft", label: "Drafts" },
              { id: "scheduled", label: "Scheduled" },
              { id: "needs_copy", label: "Needs copy" },
              { id: "published", label: "Published" },
              { id: "missed", label: "Missed" },
            ].map((tab) => {
              const count = posts.filter((p) => p.status === tab.id).length;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as typeof activeTab)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer shrink-0 flex items-center gap-1.5 ${isActive
                    ? "bg-brass-500 text-ink-950 font-bold shadow-xs"
                    : "bg-white/[0.03] text-zinc-300 hover:text-white hover:bg-white/[0.07]"
                    }`}
                >
                  <span>{tab.label}</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${isActive ? "bg-black/30 text-ink-950" : "bg-white/10 text-zinc-300"}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-zinc-300 font-mono">
              Total {posts.length} entries
            </span>
          </div>
        </div>

        {/* Posts List */}
        <div className="space-y-3">
          {filteredPosts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/[0.1] p-10 text-center space-y-2 bg-black/20">
              <span className="text-2xl block">✍️</span>
              <p className="text-xs text-zinc-300 font-semibold">No {activeTab} posts yet.</p>
              <p className="text-[11px] text-zinc-300">Click below to start an AI-assisted draft for your store.</p>
              <button
                type="button"
                onClick={() => setShowModal(true)}
                className="mt-2 inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-brass-500 text-ink-950 font-bold text-xs hover:bg-brass-400 transition cursor-pointer"
              >
                + New post
              </button>
            </div>
          ) : (
            filteredPosts.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.04] p-4 transition space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-white">{p.title}</span>
                    <span className="rounded-md bg-brass-500/10 border border-brass-500/30 px-2 py-0.5 text-[10px] font-semibold text-brass-400">
                      {p.channel}
                    </span>
                    <span className="rounded-md bg-white/[0.05] px-2 py-0.5 text-[10px] text-zinc-300">
                      {p.theme}
                    </span>
                  </div>
                  <span className="text-xs font-mono text-zinc-300">
                    📅 {p.scheduledDate}
                  </span>
                </div>

                <div className="rounded-lg bg-black/40 border border-white/[0.05] p-3 text-xs space-y-2 text-zinc-200">
                  <p className="leading-relaxed"><strong className="text-brass-400 font-medium">বাংলা:</strong> {p.bnCopy}</p>
                  <p className="leading-relaxed text-zinc-300"><strong className="text-zinc-300 font-medium">English:</strong> {p.enCopy}</p>
                </div>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {p.tags.map((tag) => (
                      <span key={tag} className="text-[10px] text-brass-400 font-mono">
                        {tag}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(`${p.bnCopy}\n\n${p.enCopy}\n\n${p.tags.join(" ")}`);
                        showToast(`Copied post text to clipboard!`);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-zinc-200 font-semibold text-[11px] transition cursor-pointer"
                    >
                      Copy All
                    </button>
                    {p.status !== "published" && (
                      <button
                        type="button"
                        onClick={() => {
                          setPosts((prev) =>
                            prev.map((item) => (item.id === p.id ? { ...item, status: "published" } : item))
                          );
                          showToast("Not published. Open Social & Calendar to publish to a connected account.");
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 font-semibold text-[11px] transition cursor-pointer"
                      >
                        Publish via Calendar
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* + New Post AI Creator Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:items-center sm:p-4">
          <div role="dialog" aria-modal="true" className="w-full max-w-lg rounded-2xl bg-[#121915] border border-white/[0.12] p-4 sm:p-6 shadow-2xl space-y-4 text-zinc-100 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div>
                <h3 className="text-base font-bold text-white">Mitra AI Post Creator</h3>
                <p className="text-[11px] text-zinc-300">Generate high-converting bilingual copy for your services.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-zinc-300 hover:text-white text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSavePost} className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                  Post Title
                </label>
                <input
                  type="text"
                  required
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  placeholder="e.g. Special Bridal Glow Discount"
                  className="w-full rounded-xl border border-white/[0.12] bg-black/40 px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-brass-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                    Channel
                  </label>
                  <select
                    value={postChannel}
                    onChange={(e) => setPostChannel(e.target.value as typeof postChannel)}
                    className="w-full rounded-xl border border-white/[0.12] bg-[#0E1412] px-3 py-2 text-xs text-white focus:border-brass-500 focus:outline-none cursor-pointer"
                  >
                    <option value="Facebook">Facebook Feed & Story</option>
                    <option value="Instagram">Instagram Caption</option>
                    <option value="WhatsApp">WhatsApp Broadcast</option>
                    <option value="SMS">SMS Text Notification</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                    Service Focus
                  </label>
                  <input
                    type="text"
                    value={serviceFocus}
                    onChange={(e) => setServiceFocus(e.target.value)}
                    placeholder="e.g. Facial, Bridal, Coaching"
                    className="w-full rounded-xl border border-white/[0.12] bg-black/40 px-3 py-2 text-xs text-white focus:border-brass-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                    Theme / Objective
                  </label>
                  <select
                    value={postTheme}
                    onChange={(e) => setPostTheme(e.target.value)}
                    className="w-full rounded-xl border border-white/[0.12] bg-[#0E1412] px-3 py-2 text-xs text-white focus:border-brass-500 focus:outline-none cursor-pointer"
                  >
                    <option value="Offer & Promo">Offer & Promotion</option>
                    <option value="Educational">Educational & Care Tips</option>
                    <option value="Testimonial">Client Review & Social Proof</option>
                    <option value="Urgency">Urgency / Limited Weekend Slots</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300 mb-1">
                    Schedule Date
                  </label>
                  <input
                    type="date"
                    value={postDate}
                    onChange={(e) => setPostDate(e.target.value)}
                    className="w-full rounded-xl border border-white/[0.12] bg-black/40 px-3 py-2 text-xs text-white focus:border-brass-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Generate Button */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={handleGenerateAiCopy}
                  disabled={generating}
                  className="w-full py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.12] border border-brass-500/40 text-brass-400 font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span>✨</span>
                  <span>{generating ? "Mitra AI is generating copy..." : "Generate Bilingual Copy with Mitra AI"}</span>
                </button>
              </div>

              {/* Generated previews */}
              {generatedBn && (
                <div className="space-y-2 rounded-xl bg-black/50 border border-white/[0.08] p-3 text-[11px]">
                  <div>
                    <span className="font-bold text-brass-400 block mb-0.5">Bangla Copy:</span>
                    <p className="text-zinc-200 leading-relaxed">{generatedBn}</p>
                  </div>
                  <div>
                    <span className="font-bold text-zinc-300 block mb-0.5">English Copy:</span>
                    <p className="text-zinc-300 leading-relaxed">{generatedEn}</p>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl text-zinc-300 hover:text-white text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="metallic-brass-btn px-5 py-2 rounded-xl text-ink-950 font-black text-xs cursor-pointer shadow-md"
                >
                  Schedule Post
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
