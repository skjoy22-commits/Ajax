"use client";

import { useState } from "react";

interface QuoteItem {
  id: string;
  quoteNumber: string;
  customer: string;
  phone: string;
  service: string;
  issuedDate: string;
  expiryDate: string;
  amount: number;
  status: "draft" | "sent" | "accepted" | "declined" | "invoiced";
  notes?: string;
}

interface InvoiceItem {
  id: string;
  invoiceNumber: string;
  customer: string;
  phone: string;
  service: string;
  issuedDate: string;
  dueDate: string;
  totalAmount: number;
  advancePaid: number;
  dueAmount: number;
  status: "paid" | "partial" | "unpaid" | "overdue";
}

export function InvoicesClient({
  initialInvoices,
  initialQuotes = [],
  customerLabel,
  serviceLabel,
  initialTab = "quotes",
  initialFilter = "all",
}: {
  initialInvoices: InvoiceItem[];
  initialQuotes?: QuoteItem[];
  customerLabel?: string;
  serviceLabel?: string;
  initialTab?: "quotes" | "invoices";
  initialFilter?: string;
}) {
  const custLabel = customerLabel ?? "Client";
  const svcLabel = serviceLabel ?? "Service";
  const [activeTab, setActiveTab] = useState<"quotes" | "invoices">(initialTab);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Quotes state (operational empty until created)
  const [quotes, setQuotes] = useState<QuoteItem[]>(initialQuotes);

  // Invoices state (hydrated from Supabase)
  const [invoices, setInvoices] = useState<InvoiceItem[]>(initialInvoices ?? []);

  // Modals state
  const [showQuoteModal, setShowQuoteModal] = useState(false);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [viewInvoice, setViewInvoice] = useState<InvoiceItem | null>(null);

  // Search & filter
  const [searchQuery, setSearchQuery] = useState("");
  const [quoteFilter, setQuoteFilter] = useState("all");
  const [invoiceFilter, setInvoiceFilter] = useState(initialFilter);

  // Quote Form
  const [qCustomer, setQCustomer] = useState("");
  const [qPhone, setQPhone] = useState("");
  const [qService, setQService] = useState("");
  const [qAmount, setQAmount] = useState("");
  const [qNotes, setQNotes] = useState("");

  // Invoice Form
  const [iCustomer, setICustomer] = useState("");
  const [iPhone, setIPhone] = useState("");
  const [iService, setIService] = useState("");
  const [iTotal, setITotal] = useState("");
  const [iAdvance, setIAdvance] = useState("");

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleCreateQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(qAmount);
    if (!qCustomer.trim() || isNaN(amt) || amt <= 0) return;

    let createdId = "q-" + Date.now();
    let quoteNumber = "QT-2026-" + Math.floor(110 + Math.random() * 880);
    try {
      const res = await fetch("/api/merchant/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: qCustomer.trim(),
          customer_phone: qPhone.trim() || "+880 1700-000000",
          service_name: qService.trim() || "Custom Service Quote",
          amount_bdt: amt,
          status: "quote",
        }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.invoice?.id) createdId = json.invoice.id;
        if (json?.invoice?.invoice_number) quoteNumber = json.invoice.invoice_number;
      }
    } catch {
      // non-blocking fallback
    }

    const newQ: QuoteItem = {
      id: createdId,
      quoteNumber,
      customer: qCustomer.trim(),
      phone: qPhone.trim() || "+880 1700-000000",
      service: qService.trim() || "Custom Service Quote",
      issuedDate: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
      expiryDate: "30 Dec 2026",
      amount: amt,
      status: "draft",
      notes: qNotes.trim(),
    };

    setQuotes((prev) => [newQ, ...prev]);
    setShowQuoteModal(false);
    setQCustomer("");
    setQPhone("");
    setQService("");
    setQAmount("");
    setQNotes("");
    showToast(`Quote ${newQ.quoteNumber} created as Draft!`);
  };

  const handleConvertQuoteToInvoice = (q: QuoteItem) => {
    const newInv: InvoiceItem = {
      id: "inv-" + Date.now(),
      invoiceNumber: "INV-2026-" + Math.floor(900 + Math.random() * 90),
      customer: q.customer,
      phone: q.phone,
      service: q.service,
      issuedDate: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
      dueDate: "In 7 Days",
      totalAmount: q.amount,
      advancePaid: 0,
      dueAmount: q.amount,
      status: "unpaid",
    };

    setInvoices((prev) => [newInv, ...prev]);
    setQuotes((prev) => prev.map((item) => (item.id === q.id ? { ...item, status: "invoiced" } : item)));
    setActiveTab("invoices");
    showToast(`Quote ${q.quoteNumber} successfully converted to Invoice ${newInv.invoiceNumber}!`);
  };

  const handleCreateInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    const tot = parseFloat(iTotal);
    const adv = parseFloat(iAdvance || "0");
    if (!iCustomer.trim() || isNaN(tot) || tot <= 0) return;

    const due = Math.max(0, tot - adv);
    const status: InvoiceItem["status"] = due === 0 ? "paid" : adv > 0 ? "partial" : "unpaid";

    const newInv: InvoiceItem = {
      id: "inv-" + Date.now(),
      invoiceNumber: "INV-2026-" + Math.floor(100 + Math.random() * 890),
      customer: iCustomer.trim(),
      phone: iPhone.trim() || "+880 1700-000000",
      service: iService.trim() || "General Service",
      issuedDate: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
      dueDate: "In 7 Days",
      totalAmount: tot,
      advancePaid: adv,
      dueAmount: due,
      status,
    };

    setInvoices((prev) => [newInv, ...prev]);
    setShowInvoiceModal(false);
    setICustomer("");
    setIPhone("");
    setIService("");
    setITotal("");
    setIAdvance("");
    showToast(`Invoice ${newInv.invoiceNumber} generated!`);
  };

  const filteredQuotes = quotes
    .filter((q) => quoteFilter === "all" || q.status === quoteFilter)
    .filter((q) => q.customer.toLowerCase().includes(searchQuery.toLowerCase()) || q.quoteNumber.toLowerCase().includes(searchQuery.toLowerCase()));

  const filteredInvoices = invoices
    .filter((i) => invoiceFilter === "all" || i.status === invoiceFilter ||
      (invoiceFilter === "overdue" && i.dueAmount > 0 && /^\d{4}-\d{2}-\d{2}/.test(i.dueDate) &&
        i.dueDate.slice(0, 10) < new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10)))
    .filter((i) => i.customer.toLowerCase().includes(searchQuery.toLowerCase()) || i.invoiceNumber.toLowerCase().includes(searchQuery.toLowerCase()));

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
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Receivables & Commercial Documents</span>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black tracking-tight text-white">Invoices & Quotes</h1>
            <p className="text-xs text-zinc-400">Send itemized price quotes, track client approvals, and issue formal tax receipts.</p>
          </div>
          <div className="flex items-center gap-2">
            {activeTab === "quotes" ? (
              <button
                type="button"
                onClick={() => setShowQuoteModal(true)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl metallic-brass-btn text-ink-950 px-4 text-xs font-bold transition shadow-sm cursor-pointer"
              >
                <span>+ New Quote</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowInvoiceModal(true)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl metallic-brass-btn text-ink-950 px-4 text-xs font-bold transition shadow-sm cursor-pointer"
              >
                <span>+ New Invoice</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Subnav Tabs (Dakio Screenshot 72) */}
      <div className="flex items-center justify-between border-b border-white/[0.08] pb-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("quotes")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === "quotes"
                ? "bg-brass-500 text-ink-950 shadow-sm"
                : "text-zinc-300 hover:text-white hover:bg-white/[0.05]"
            }`}
          >
            <span>📜</span>
            <span>Quotes ({quotes.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("invoices")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === "invoices"
                ? "bg-brass-500 text-ink-950 shadow-sm"
                : "text-zinc-300 hover:text-white hover:bg-white/[0.05]"
            }`}
          >
            <span>🧾</span>
            <span>Invoices ({invoices.length})</span>
          </button>
        </div>

        {/* Search */}
        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search number, client..."
            className="rounded-xl border border-white/[0.1] bg-[#0E1512] px-3.5 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-brass-500 w-48 sm:w-64"
          />
        </div>
      </div>

      {/* 1. QUOTES TAB (Dakio Screenshot 72) */}
      {activeTab === "quotes" && (
        <div className="space-y-4 animate-in fade-in duration-150">
          {/* Status Pills Filter */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {["all", "draft", "sent", "accepted", "declined", "invoiced"].map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setQuoteFilter(f)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition cursor-pointer ${
                  quoteFilter === f
                    ? "bg-white/10 text-brass-400 border border-brass-500/40"
                    : "text-zinc-400 hover:text-white hover:bg-white/5"
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#0E1512]/90 backdrop-blur-md shadow-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] bg-white/[0.02] text-zinc-400">
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px]">Quote #</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px]">{custLabel}</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px]">Scope / {svcLabel}</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px] text-right">Amount</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px] text-center">Status</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px] text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {filteredQuotes.length === 0 ? (
                    <tr><td colSpan={6} className="px-4 py-10 text-center text-zinc-400">No quotes found. Create a quote or clear the current filter.</td></tr>
                  ) : null}
                  {filteredQuotes.map((q) => (
                    <tr key={q.id} className="hover:bg-white/[0.03] transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-brass-400">{q.quoteNumber}</td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-white">{q.customer}</div>
                        <div className="text-[10px] text-zinc-400 font-mono">{q.phone}</div>
                      </td>
                      <td className="py-3.5 px-4 text-zinc-200">{q.service}</td>
                      <td className="py-3.5 px-4 font-mono font-bold text-right text-white">
                        ৳ {q.amount.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            q.status === "accepted"
                              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                              : q.status === "sent"
                              ? "bg-blue-500/10 text-blue-400 border border-blue-500/30"
                              : q.status === "invoiced"
                              ? "bg-brass-500/15 text-brass-400 border border-brass-500/40"
                              : "bg-white/[0.05] text-zinc-300 border border-white/[0.08]"
                          }`}
                        >
                          {q.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {q.status === "accepted" ? (
                          <button
                            type="button"
                            onClick={() => handleConvertQuoteToInvoice(q)}
                            className="metallic-brass-btn text-ink-950 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer"
                          >
                            Convert to Invoice →
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(`https://ajax.bio/quote/${q.quoteNumber}`);
                              showToast(`Shareable link for ${q.quoteNumber} copied!`);
                            }}
                            className="text-xs font-semibold text-zinc-300 hover:text-brass-400 cursor-pointer"
                          >
                            Share Link ↗
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 2. INVOICES TAB */}
      {activeTab === "invoices" && (
        <div className="space-y-4 animate-in fade-in duration-150">
          {/* Status Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {["all", "unpaid", "partial", "paid", "overdue"].map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setInvoiceFilter(f)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition cursor-pointer ${
                  invoiceFilter === f
                    ? "bg-white/10 text-brass-400 border border-brass-500/40"
                    : "text-zinc-400 hover:text-white hover:bg-white/5"
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#0E1512]/90 backdrop-blur-md shadow-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] bg-white/[0.02] text-zinc-400">
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px]">Invoice #</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px]">{custLabel}</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px]">{svcLabel}</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px] text-right">Total</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px] text-right">Due</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px] text-center">Status</th>
                    <th className="py-3 px-4 font-bold uppercase tracking-wider text-[10px] text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {filteredInvoices.length === 0 ? (
                    <tr><td colSpan={7} className="px-4 py-10 text-center text-zinc-400">No invoices found. Create an invoice or clear the current filter.</td></tr>
                  ) : null}
                  {filteredInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-white/[0.03] transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-brass-400">{inv.invoiceNumber}</td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-white">{inv.customer}</div>
                        <div className="text-[10px] text-zinc-400 font-mono">{inv.phone}</div>
                      </td>
                      <td className="py-3.5 px-4 text-zinc-200">{inv.service}</td>
                      <td className="py-3.5 px-4 font-mono font-bold text-right text-white">
                        ৳ {inv.totalAmount.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-right text-brass-400">
                        ৳ {inv.dueAmount.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            inv.status === "paid"
                              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                              : inv.status === "partial"
                              ? "bg-blue-500/10 text-blue-400 border border-blue-500/30"
                              : inv.status === "overdue"
                              ? "bg-red-500/10 text-red-400 border border-red-500/30"
                              : "bg-amber-500/10 text-amber-400 border border-amber-500/30"
                          }`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => setViewInvoice(inv)}
                          className="px-2.5 py-1 rounded-lg border border-white/10 bg-white/5 text-[11px] font-semibold text-zinc-200 hover:text-white cursor-pointer"
                        >
                          View Receipt 🖨️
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

      {/* Invoice Receipt Modal Preview */}
      {viewInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:items-center sm:p-4"
          onClick={() => setViewInvoice(null)}
        >
          <div
            role="dialog" aria-modal="true" className="w-full max-w-lg rounded-2xl bg-[#0E1412] border border-white/[0.15] shadow-2xl p-4 sm:p-6 text-zinc-100 space-y-5 animate-in fade-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brass-500 text-ink-950 font-black text-xs">
                  A
                </span>
                <span className="text-sm font-bold text-white">Official Tax Invoice & Receipt</span>
              </div>
              <button
                type="button"
                onClick={() => setViewInvoice(null)}
                className="text-zinc-400 hover:text-white text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-black/40 p-4 space-y-3 font-mono text-xs">
              <div className="flex justify-between text-zinc-400">
                <span>Invoice No:</span>
                <span className="text-white font-bold">{viewInvoice.invoiceNumber}</span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>Date of Issue:</span>
                <span className="text-white">{viewInvoice.issuedDate}</span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>Client Name:</span>
                <span className="text-white font-bold">{viewInvoice.customer}</span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>Phone / Contact:</span>
                <span className="text-white">{viewInvoice.phone}</span>
              </div>
              <div className="pt-2 border-t border-white/[0.06] flex justify-between font-bold text-white text-sm">
                <span>{viewInvoice.service}</span>
                <span>৳ {viewInvoice.totalAmount.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-emerald-400 pt-1">
                <span>Advance Paid (bKash):</span>
                <span>- ৳ {viewInvoice.advancePaid.toLocaleString()}</span>
              </div>
              <div className="pt-2 border-t border-white/[0.06] flex justify-between text-base font-bold text-brass-400">
                <span>Balance Due:</span>
                <span>৳ {viewInvoice.dueAmount.toLocaleString()}</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(`https://ajax.bio/invoices/${viewInvoice.invoiceNumber}`);
                  showToast("Invoice link copied!");
                }}
                className="text-xs text-brass-400 hover:underline font-semibold cursor-pointer"
              >
                Copy Payment Link ↗
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setViewInvoice(null)}
                  className="px-3 py-1.5 rounded-xl text-xs text-zinc-400 hover:text-white"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="metallic-brass-btn text-ink-950 px-4 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Print / Save PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Quote Modal */}
      {showQuoteModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:items-center sm:p-4"
          onClick={() => setShowQuoteModal(false)}
        >
          <div
            role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl bg-[#121915] border border-white/[0.12] shadow-2xl p-4 sm:p-6 text-zinc-100 space-y-4 animate-in fade-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-bold text-white">Create New Price Quote</h3>
              <button type="button" onClick={() => setShowQuoteModal(false)} className="text-zinc-400 hover:text-white text-sm cursor-pointer">
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateQuote} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Client Full Name</label>
                <input
                  type="text"
                  required
                  value={qCustomer}
                  onChange={(e) => setQCustomer(e.target.value)}
                  placeholder="e.g. Farhana Ahmed"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Phone Number</label>
                <input
                  type="text"
                  value={qPhone}
                  onChange={(e) => setQPhone(e.target.value)}
                  placeholder="+880 1712-xxxxxx"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500 font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Service Package / Scope</label>
                <input
                  type="text"
                  required
                  value={qService}
                  onChange={(e) => setQService(e.target.value)}
                  placeholder="e.g. Complete Bridal Makeover & Hair Spa"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Quoted Price (BDT)</label>
                <input
                  type="number"
                  required
                  value={qAmount}
                  onChange={(e) => setQAmount(e.target.value)}
                  placeholder="25000"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500 font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Notes / Terms</label>
                <textarea
                  rows={2}
                  value={qNotes}
                  onChange={(e) => setQNotes(e.target.value)}
                  placeholder="20% advance required via bKash to lock date."
                  className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2 text-xs text-white focus:outline-none focus:border-brass-500"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button type="button" onClick={() => setShowQuoteModal(false)} className="px-4 py-2 text-xs text-zinc-400">
                  Cancel
                </button>
                <button type="submit" className="metallic-brass-btn text-ink-950 px-5 py-2 rounded-xl text-xs font-bold cursor-pointer">
                  Save Quote
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Invoice Modal */}
      {showInvoiceModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:items-center sm:p-4"
          onClick={() => setShowInvoiceModal(false)}
        >
          <div
            role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl bg-[#121915] border border-white/[0.12] shadow-2xl p-4 sm:p-6 text-zinc-100 space-y-4 animate-in fade-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-bold text-white">Create New Invoice</h3>
              <button type="button" onClick={() => setShowInvoiceModal(false)} className="text-zinc-400 hover:text-white text-sm cursor-pointer">
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateInvoice} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Client Name</label>
                <input
                  type="text"
                  required
                  value={iCustomer}
                  onChange={(e) => setICustomer(e.target.value)}
                  placeholder="e.g. Farhana Ahmed"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Service Provided</label>
                <input
                  type="text"
                  required
                  value={iService}
                  onChange={(e) => setIService(e.target.value)}
                  placeholder="e.g. Facial & Glow Therapy"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500"
                />
              </div>
              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Total (BDT)</label>
                  <input
                    type="number"
                    required
                    value={iTotal}
                    onChange={(e) => setITotal(e.target.value)}
                    placeholder="15000"
                    className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Advance Received</label>
                  <input
                    type="number"
                    value={iAdvance}
                    onChange={(e) => setIAdvance(e.target.value)}
                    placeholder="3000"
                    className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500 font-mono"
                  />
                </div>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button type="button" onClick={() => setShowInvoiceModal(false)} className="px-4 py-2 text-xs text-zinc-400">
                  Cancel
                </button>
                <button type="submit" className="metallic-brass-btn text-ink-950 px-5 py-2 rounded-xl text-xs font-bold cursor-pointer">
                  Generate Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
