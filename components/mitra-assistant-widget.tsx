"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { VerticalLabels } from "@/lib/vertical";

interface MitraWidgetProps {
  merchantName: string;
  verticalLabels?: VerticalLabels;
  hasServices: boolean;
  hasBookingHours: boolean;
  hasContacts: boolean;
}

interface ChatMessage {
  id: string;
  sender: "user" | "mitra";
  text: string;
  time: string;
  actionLink?: { href: string; label: string };
}

const FALLBACK: VerticalLabels = {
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

export function MitraAssistantWidget({
  merchantName,
  verticalLabels,
  hasServices,
  hasBookingHours,
  hasContacts,
}: MitraWidgetProps) {
  const vl = verticalLabels ?? FALLBACK;
  const [isOpen, setIsOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
        toggleRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen]);
  const [tab, setTab] = useState<"chat" | "checklist">("chat");
  const [inputMsg, setInputMsg] = useState("");
  const [isTyping, setIsTyping] = useState(false);

  const steps = [
    {
      id: "services",
      title: vl.isBn
        ? `${vl.servicePlural} ও দাম সেট করুন`
        : `Set up your ${vl.servicePlural.toLowerCase()} & prices`,
      done: hasServices,
      href: "/merchant/services/setup",
      tip: vl.isBn
        ? `আপনার ${vl.name} টেমপ্লেট আগেই মিত্র লাগিয়ে দিয়েছে — দেখে নিন বা নতুন যোগ করুন।`
        : `Mitra already applied your ${vl.name} template — review it or add more.`,
    },
    {
      id: "hours",
      title: vl.isBn
        ? "কাজের দিন ও সময় ঠিক করুন"
        : "Set working days & hours",
      done: hasBookingHours,
      href: "/merchant/booking-settings",
      tip: vl.isBn
        ? `${vl.customerPlural} শুধু খোলার সময়ে ফাঁকা স্লট দেখবে।`
        : `Your ${vl.customerPlural.toLowerCase()} only see free slots during your opening hours.`,
    },
    {
      id: "enquiry",
      title: vl.isBn
        ? `${vl.booking} লিংক / QR শেয়ার করুন`
        : `Share your ${vl.booking.toLowerCase()} link / QR`,
      done: hasContacts,
      href: "/merchant/contacts/enquiry",
      tip: vl.isBn
        ? `ফেসবুক/হোয়াটসঅ্যাপে লিংক দিন — ${vl.bookingPlural} অটোমেটিক আসবে।`
        : `Put the link on Facebook/WhatsApp to receive ${vl.bookingPlural.toLowerCase()} automatically.`,
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: "m-0",
      sender: "mitra",
      text: vl.isBn
        ? `হ্যালো! আমি মিত্র — ${merchantName}-এর AI সহকারী (${vl.name})। আজকের ${vl.bookingPlural} নিয়ে যেকোনো প্রশ্ন করুন।`
        : `Hello! I am Mitra, the AI assistant for ${merchantName} — your ${vl.name.toLowerCase()} is on autopilot with me. Ask me anything about today's ${vl.bookingPlural.toLowerCase()}.`,
      time: "Just now",
      actionLink: { href: "/merchant/decisions", label: "View Pending Decisions →" },
    },
  ]);

  const quickPrompts = [
    {
      label: vl.todayBookings,
      query: vl.isBn
        ? `আজকের ${vl.bookingPlural} শিডিউল দেখাও`
        : `Check today's ${vl.bookingPlural.toLowerCase()} schedule`,
    },
    { label: "Create Promo", query: "Draft an urgent weekend promo offer" },
    { label: "15% Share Model", query: "Explain the 15% revenue share model" },
    { label: "Record Cash", query: "How do I record a cash expense in accounting?" },
  ];

  const handleSend = async (textToSend?: string) => {
    const text = (textToSend || inputMsg).trim();
    if (!text) return;

    const userMsg: ChatMessage = {
      id: "usr-" + Date.now(),
      sender: "user",
      text,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInputMsg("");
    setIsTyping(true);

    try {
      const res = await fetch("/api/merchant/mitra/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });

      const data = res.ok ? await res.json() : null;
      const botReply: ChatMessage = {
        id: "bot-" + Date.now(),
        sender: "mitra",
        text:
          data?.reply ??
          (vl.isBn
            ? `আপনার অনুরোধ নথিভুক্ত করেছি: "${text}"। বিস্তারিত জানতে ${vl.bookingPlural} বা Decisions দেখুন।`
            : `I have logged your request: "${text}". Check your ${vl.bookingPlural} or Decisions desk for details.`),
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        actionLink: data?.actionLink,
      };
      setMessages((prev) => [...prev, botReply]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: "bot-" + Date.now(),
          sender: "mitra",
          text: "Network error reaching Mitra. Please try again.",
          time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <>
      {/* Floating Toggle Button (Screenshot 89/90 bottom-right) */}
      <aside aria-label="Mitra AI Assistant" className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-[calc(1rem+env(safe-area-inset-right))] z-30 sm:bottom-[calc(1.5rem+env(safe-area-inset-bottom))] sm:right-[calc(1.5rem+env(safe-area-inset-right))]">
        <button
          ref={toggleRef}
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          aria-expanded={isOpen}
          aria-controls="mitra-assistant-panel"
          aria-label={isOpen ? "Close Mitra AI Assistant" : "Open Mitra AI Assistant"}
          className="flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-gradient-to-tr from-brass-500 to-brass-400 text-ink-950 shadow-2xl transition-all hover:scale-105 active:scale-95 focus:outline-none focus:ring-4 focus:ring-brass-500/40 border-2 border-brass-300"
          title="Mitra AI Assistant"
        >
          {isOpen ? (
            <span className="text-xl font-black">✕</span>
          ) : (
            <div className="relative flex items-center justify-center">
              <span className="text-xl">✨</span>
              <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-black text-[10px] font-bold text-brass-400 border border-brass-500/60">
                1
              </span>
            </div>
          )}
        </button>
      </aside>

      {/* Floating Drawer / Widget Overlay - Luxury Obsidian & Brass */}
      {isOpen && (
        <div id="mitra-assistant-panel" role="dialog" aria-label="Mitra AI Assistant" className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 flex max-h-[min(580px,calc(100dvh-7rem))] flex-col rounded-2xl border border-white/[0.12] bg-[#121915]/95 p-4 shadow-2xl backdrop-blur-xl animate-in fade-in slide-in-from-bottom-4 sm:inset-x-auto sm:right-[calc(1.5rem+env(safe-area-inset-right))] sm:w-96 sm:max-w-[calc(100vw-3rem)]">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-tr from-brass-500 to-brass-400 text-xs font-black text-ink-950 shadow-sm">
                ম
              </span>
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                  <span>Mitra AI CEO</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-brass-500/20 text-brass-300 font-mono">
                    24/7 Live
                  </span>
                </h3>
                <p className="max-w-44 truncate text-[11px] text-zinc-400" title={`${merchantName} · ${vl.name}`}>
                  {merchantName} · {vl.name}
                </p>
              </div>
            </div>

            {/* Tab switch */}
            <div className="flex rounded-lg bg-black/40 border border-white/[0.08] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setTab("chat")}
                className={`min-h-11 px-3 py-1 rounded-md font-semibold transition ${tab === "chat"
                    ? "bg-brass-500 text-ink-950 shadow-sm"
                    : "text-zinc-400 hover:text-white"
                  }`}
              >
                Chat
              </button>
              <button
                type="button"
                onClick={() => setTab("checklist")}
                className={`min-h-11 px-3 py-1 rounded-md font-semibold transition flex items-center gap-1 ${tab === "checklist"
                    ? "bg-brass-500 text-ink-950 shadow-sm"
                    : "text-zinc-400 hover:text-white"
                  }`}
              >
                <span>Setup</span>
                <span className="text-[9px] px-1 rounded-full bg-white/20">
                  {completedCount}/3
                </span>
              </button>
            </div>
          </div>

          {/* Body */}
          {tab === "chat" ? (
            <div className="flex-1 flex flex-col min-h-0 pt-3">
              {/* Message list */}
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain space-y-3 pr-1 text-sm sm:text-xs">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.sender === "user" ? "items-end" : "items-start"
                      }`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed break-words sm:text-xs ${m.sender === "user"
                          ? "bg-brass-500 text-ink-950 font-medium rounded-br-none"
                          : "bg-white/[0.06] border border-white/[0.08] text-zinc-200 rounded-bl-none shadow-sm"
                        }`}
                    >
                      <p>{m.text}</p>
                      {m.actionLink && (
                        <Link
                          href={m.actionLink.href}
                          onClick={() => setIsOpen(false)}
                          className="mt-2 block font-bold text-brass-400 hover:underline text-[11px]"
                        >
                          {m.actionLink.label}
                        </Link>
                      )}
                    </div>
                    <span className="text-[10px] text-zinc-400 mt-1 px-1">
                      {m.time}
                    </span>
                  </div>
                ))}

                {isTyping && (
                  <div className="flex items-center gap-1.5 text-xs text-brass-400 bg-white/[0.04] border border-white/[0.06] rounded-xl px-3 py-2 w-max">
                    <span className="animate-spin text-[10px]">⚙️</span>
                    <span>Mitra AI is formulating advice...</span>
                  </div>
                )}
              </div>

              {/* Quick Prompts */}
              <div className="pt-2 pb-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                  Suggested Prompts:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {quickPrompts.map((qp) => (
                    <button
                      key={qp.label}
                      type="button"
                      onClick={() => handleSend(qp.query)}
                      className="inline-flex min-h-11 items-center text-[12px] px-3.5 py-1 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-300 hover:text-white transition cursor-pointer"
                    >
                      {qp.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Input Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                className="pt-2 border-t border-white/[0.08] flex items-center gap-2"
              >
                <input
                  type="text"
                  value={inputMsg}
                  onChange={(e) => setInputMsg(e.target.value)}
                  placeholder="Ask Mitra AI anything about your store..."
                  className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/[0.12] bg-black/50 px-3 py-2 text-base text-white placeholder-zinc-400 focus:border-brass-500 focus:outline-none sm:text-xs"
                />
                <button
                  type="submit"
                  disabled={!inputMsg.trim()}
                  className="min-h-11 shrink-0 px-3.5 py-2 rounded-xl bg-brass-500 hover:bg-brass-400 disabled:opacity-40 text-ink-950 font-bold text-xs transition cursor-pointer"
                >
                  Send
                </button>
              </form>
            </div>
          ) : (
            /* Setup Checklist Tab */
            <div className="mt-3 min-h-0 space-y-2.5 overflow-y-auto overscroll-contain">
              <p className="text-xs text-zinc-300 font-medium">
                Guide your store to full autopilot:
              </p>

              {steps.map((step, idx) => (
                <Link
                  key={step.id}
                  href={step.href}
                  onClick={() => setIsOpen(false)}
                  className={`block rounded-xl border p-3 transition-colors ${step.done
                      ? "border-emerald-500/30 bg-emerald-500/5 hover:bg-emerald-500/10"
                      : "border-white/[0.08] bg-white/[0.03] hover:border-brass-500/40 hover:bg-white/[0.06]"
                    }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">
                      {idx + 1}. {step.title}
                    </span>
                    {step.done ? (
                      <span className="text-xs font-bold text-emerald-400">
                        ✓ Done
                      </span>
                    ) : (
                      <span className="text-xs font-bold text-brass-400">
                        Start →
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-400">{step.tip}</p>
                </Link>
              ))}

              <div className="mt-4 border-t border-white/[0.08] pt-3 flex items-center justify-between text-[11px] text-zinc-400">
                <Link
                  href="/merchant/support"
                  onClick={() => setIsOpen(false)}
                  className="text-brass-400 hover:underline"
                >
                  Need help? Contact support
                </Link>
                <span className="font-mono text-[10px] text-zinc-400">PDPA-2026 safe</span>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
