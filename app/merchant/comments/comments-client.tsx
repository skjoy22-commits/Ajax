"use client";

import { useState } from "react";

interface CommentItem {
  id: string;
  author: string;
  channel: "Facebook" | "Instagram";
  postTitle: string;
  commentText: string;
  sentiment: "Positive" | "Question" | "Booking Intent";
  time: string;
  status: "unanswered" | "answered" | "flagged";
  aiReplyDraft: string;
}

export function CommentsClient({
  initialComments,
  bookingWord,
}: {
  initialComments?: any[];
  bookingWord?: string;
}) {
  const bw = bookingWord ?? "Booking";
  const [selectedChannel, setSelectedChannel] = useState<"All" | "Facebook" | "Instagram">("All");
  const [statusFilter, setStatusFilter] = useState<"All" | "unanswered" | "answered" | "Booking Intent">("All");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Dakio Screenshot 67 comment feed items
  const [comments, setComments] = useState<CommentItem[]>([
    {
      id: "cm-1",
      author: "Farzana Yasmin",
      channel: "Facebook",
      postTitle: "Weekend Bridal Glow Privilege Offer (20% Off)",
      commentText: "Ami Friday 4 PM e bridal package korte chai. Slot ki available ache? Advance kivabe pathabo?",
      sentiment: "Booking Intent",
      time: "10m ago",
      status: "unanswered",
      aiReplyDraft: "প্রিয় ফারজানা আপু, আগামী শুক্রবার বিকেল ৪টায় স্লট ফাঁকা আছে! ২০% ছাড়ে আপনার পছন্দের ব্রাইডাল মেকওভার শিডিউল বুক করতে এই লিঙ্কে ক্লিক করুন: https://ajax.bio/shop-a?service=bridal",
    },
    {
      id: "cm-2",
      author: "Nabila Tabassum",
      channel: "Instagram",
      postTitle: "Hydra Facial Routine Before Wedding Season",
      commentText: "Hydra Facial er sathe hair spa combo nile total koto pore?",
      sentiment: "Question",
      time: "35m ago",
      status: "unanswered",
      aiReplyDraft: "Hello Nabila! Hydra Facial + Hair Spa combo package price ৳4,500. You can choose your specialist and reserve instant slot here: https://ajax.bio/shop-a",
    },
    {
      id: "cm-3",
      author: "Sadia Sultana",
      channel: "Facebook",
      postTitle: "Pre-Bridal Package Announcement",
      commentText: "Best makeup artist in Dhaka! Last year amar biye te service niyechilam, sobai onek pochondo koreche ❤️",
      sentiment: "Positive",
      time: "2h ago",
      status: "answered",
      aiReplyDraft: "অনেক ধন্যবাদ সাদিয়া আপু আপনার সুন্দর মতামতের জন্য! আপনার ভালোবাসাই আমাদের প্রেরণা ❤️",
    },
  ]);

  const [activeCommentId, setActiveCommentId] = useState<string>("cm-1");
  const [replyText, setReplyText] = useState(comments[0]?.aiReplyDraft || "");

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const activeComment = comments.find((c) => c.id === activeCommentId) || comments[0];

  const handleSelectComment = (c: CommentItem) => {
    setActiveCommentId(c.id);
    setReplyText(c.aiReplyDraft);
  };

  const handleApproveReply = () => {
    setComments((prev) =>
      prev.map((c) => (c.id === activeCommentId ? { ...c, status: "answered", aiReplyDraft: replyText } : c))
    );
    showToast(`Reply published to ${activeComment.channel}!`);
  };

  const handleInsertBookingLink = () => {
    const link = " https://ajax.bio/shop-a";
    setReplyText((prev) => prev + link);
    showToast("Booking link inserted into draft!");
  };

  const filteredComments = comments
    .filter((c) => {
      if (selectedChannel === "All") return true;
      return c.channel === selectedChannel;
    })
    .filter((c) => {
      if (statusFilter === "All") return true;
      if (statusFilter === "Booking Intent") return c.sentiment === "Booking Intent";
      return c.status === statusFilter;
    });

  const unansweredCount = comments.filter((c) => c.status === "unanswered").length;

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
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Social CRM & Comment Auto-Moderation</span>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black tracking-tight text-white">Comments Moderation</h1>
            <p className="text-xs text-zinc-400">Respond to Facebook and Instagram comments with Mitra AI auto-generated booking links.</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-3 py-1 text-xs font-semibold text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Mitra AI Connected (FB + IG)
            </span>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
        {/* Channel selector */}
        <div className="flex items-center gap-1.5">
          {["All", "Facebook", "Instagram"].map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => setSelectedChannel(ch as any)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                selectedChannel === ch
                  ? "bg-brass-500 text-ink-950 shadow-xs"
                  : "text-zinc-400 hover:text-white hover:bg-white/5"
              }`}
            >
              {ch}
            </button>
          ))}
        </div>

        {/* Status Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {["All", "unanswered", "Booking Intent", "answered"].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st as any)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize transition cursor-pointer ${
                statusFilter === st
                  ? "bg-white/10 text-brass-400 border border-brass-500/40"
                  : "text-zinc-400 hover:text-white hover:bg-white/5"
              }`}
            >
              {st === "unanswered" ? `Unanswered (${unansweredCount})` : st}
            </button>
          ))}
        </div>
      </div>

      {/* 2-Column Dakio Screenshot 67 Layout */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-6 items-start">
        {/* Left Feed Column (2 cols) */}
        <div className="md:col-span-2 space-y-3 max-h-[min(680px,calc(100dvh-12rem))] overflow-y-auto overscroll-contain pr-1">
          {filteredComments.map((c) => {
            const isSelected = activeComment?.id === c.id;
            return (
              <div
                key={c.id}
                onClick={() => handleSelectComment(c)}
                className={`rounded-2xl border p-4 transition-all cursor-pointer space-y-2 ${
                  isSelected
                    ? "bg-[#141E19] border-brass-400 shadow-md ring-1 ring-brass-400/30"
                    : "bg-[#0E1512]/90 border-white/[0.08] hover:border-white/[0.18]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.08] text-xs font-bold text-white">
                      {c.author.charAt(0)}
                    </span>
                    <span className="font-bold text-white text-xs">{c.author}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-mono text-zinc-400">{c.time}</span>
                    <span className="text-xs">
                      {c.channel === "Facebook" ? "🔵" : "🟣"}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-zinc-200 line-clamp-2 leading-snug">
                  "{c.commentText}"
                </p>

                <div className="flex items-center justify-between pt-1 border-t border-white/[0.04]">
                  <span
                    className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded-full ${
                      c.sentiment === "Booking Intent"
                        ? "bg-brass-500/15 text-brass-400 border border-brass-500/30"
                        : "bg-white/[0.05] text-zinc-400"
                    }`}
                  >
                    {c.sentiment}
                  </span>
                  <span
                    className={`text-[10px] font-semibold ${
                      c.status === "unanswered" ? "text-amber-400" : "text-emerald-400"
                    }`}
                  >
                    {c.status === "unanswered" ? "● Needs Reply" : "✓ Answered"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right Detail & AI Approval Column (3 cols) */}
        <div className="md:col-span-3 rounded-2xl border border-white/[0.08] bg-[#0E1512]/95 backdrop-blur-md p-6 shadow-2xl space-y-5">
          {activeComment ? (
            <>
              {/* Post Context */}
              <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3.5 space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Commented on Post ({activeComment.channel})
                </span>
                <p className="text-xs font-semibold text-white">{activeComment.postTitle}</p>
              </div>

              {/* Customer Comment */}
              <div className="space-y-1.5 border-l-2 border-brass-500 pl-3 py-0.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white text-sm">{activeComment.author}</span>
                  <span className="text-[11px] font-mono text-zinc-400">{activeComment.time}</span>
                </div>
                <p className="text-xs text-zinc-200 leading-relaxed">
                  "{activeComment.commentText}"
                </p>
              </div>

              {/* Mitra AI Draft Reply Box (Screenshot 67) */}
              <div className="space-y-2 pt-2 border-t border-white/[0.06]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-brass-400 font-bold">✨ Mitra AI Generated Reply</span>
                    <span className="text-[10px] bg-brass-500/10 text-brass-400 px-2 py-0.5 rounded-full font-mono">
                      High Conversion
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleInsertBookingLink}
                    className="text-xs font-semibold text-zinc-300 hover:text-brass-400 cursor-pointer flex items-center gap-1"
                  >
                    <span>+ Insert {bw} Link</span>
                  </button>
                </div>

                <textarea
                  rows={4}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.12] bg-black/40 p-3.5 text-xs text-white leading-relaxed focus:outline-none focus:border-brass-500 transition-all font-sans"
                />

                <div className="flex items-center justify-between pt-2">
                  <span className="text-[11px] text-zinc-400">
                    Will post directly to {activeComment.channel} as verified shop.
                  </span>
                  <button
                    type="button"
                    onClick={handleApproveReply}
                    className="metallic-brass-btn text-ink-950 px-5 py-2.5 rounded-xl text-xs font-bold transition shadow-md cursor-pointer flex items-center gap-1.5"
                  >
                    <span>Approve & Send to {activeComment.channel}</span>
                    <span>→</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="p-12 text-center text-zinc-400">Select a comment to review AI reply</div>
          )}
        </div>
      </div>
    </div>
  );
}
