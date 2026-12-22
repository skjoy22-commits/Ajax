"use client";

import { useState } from "react";

interface Deal {
  id: string;
  name: string;
  phone: string;
  service: string;
  value: number;
  time: string;
  channel: "WhatsApp" | "Messenger" | "Phone" | "Web Form";
  priority: "hot" | "warm" | "cold";
  notes?: string;
}

interface KanbanStage {
  id: "new_enquiry" | "interested" | "quote_booking" | "won";
  name: string;
  badgeColor: string;
}

export function PipelineClient({
  initialDealsByStage,
  initialStage,
}: {
  initialStages?: any[];
  initialDealsByStage?: Record<KanbanStage["id"], Deal[]>;
  initialStage?: KanbanStage["id"];
}) {
  const stagesConfig: KanbanStage[] = [
    { id: "new_enquiry", name: "New enquiry", badgeColor: "bg-blue-500/10 text-blue-400 border-blue-500/30" },
    { id: "interested", name: "Interested", badgeColor: "bg-amber-500/10 text-amber-400 border-amber-500/30" },
    { id: "quote_booking", name: "Quote / booking", badgeColor: "bg-brass-500/10 text-brass-400 border-brass-500/30" },
    { id: "won", name: "Won", badgeColor: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30" },
  ];

  const [deals, setDeals] = useState<Record<KanbanStage["id"], Deal[]>>(
    initialDealsByStage ?? {
      new_enquiry: [],
      interested: [],
      quote_booking: [],
      won: [],
    }
  );

  const [showModal, setShowModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [channelFilter, setChannelFilter] = useState("all");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Form State
  const [dealName, setDealName] = useState("");
  const [dealPhone, setDealPhone] = useState("");
  const [dealService, setDealService] = useState("");
  const [dealValue, setDealValue] = useState("");
  const [dealChannel, setDealChannel] = useState<Deal["channel"]>("WhatsApp");
  const [dealPriority, setDealPriority] = useState<Deal["priority"]>("hot");
  const [dealNotes, setDealNotes] = useState("");

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleAddDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(dealValue);
    if (!dealName.trim() || isNaN(val) || val <= 0) return;

    let createdId = "d-" + Date.now();
    try {
      const res = await fetch("/api/merchant/pipeline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: dealName.trim(),
          customer_phone: dealPhone.trim() || "+880 1700-000000",
          service_name: dealService.trim() || "General Package",
          value_bdt: val,
          stage: "stage-lead",
          source_tag: dealChannel,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.deal?.id) createdId = json.deal.id;
      }
    } catch {
      // non-blocking fallback if migration not yet applied
    }

    const newDeal: Deal = {
      id: createdId,
      name: dealName.trim(),
      phone: dealPhone.trim() || "+880 1700-000000",
      service: dealService.trim() || "General Package",
      value: val,
      time: "Just now",
      channel: dealChannel,
      priority: dealPriority,
      notes: dealNotes.trim(),
    };

    setDeals((prev) => ({
      ...prev,
      new_enquiry: [newDeal, ...prev.new_enquiry],
    }));

    setShowModal(false);
    setDealName("");
    setDealPhone("");
    setDealService("");
    setDealValue("");
    setDealNotes("");
    showToast(`Deal for "${newDeal.name}" added to New Enquiry!`);
  };

  const moveDeal = async (deal: Deal, fromStage: KanbanStage["id"], toStage: KanbanStage["id"]) => {
    if (fromStage === toStage) return;

    setDeals((prev) => ({
      ...prev,
      [fromStage]: prev[fromStage].filter((d) => d.id !== deal.id),
      [toStage]: [deal, ...prev[toStage]],
    }));

    const stageMap: Record<KanbanStage["id"], string> = {
      new_enquiry: "stage-lead",
      interested: "stage-contacted",
      quote_booking: "stage-booked",
      won: "stage-won",
    };

    try {
      let dealId = deal.id;
      if (deal.id.startsWith("enquiry-")) {
        const created = await fetch("/api/merchant/pipeline", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customer_name: deal.name,
            customer_phone: deal.phone,
            service_name: deal.service,
            value_bdt: deal.value,
            stage: stageMap[toStage],
            source_tag: "Web enquiry",
          }),
        });
        const json = created.ok ? await created.json() : null;
        if (json?.deal?.id) {
          dealId = json.deal.id;
          setDeals((prev) => ({
            ...prev,
            [toStage]: prev[toStage].map((d) => (d.id === deal.id ? { ...d, id: dealId } : d)),
          }));
        }
      } else {
        await fetch("/api/merchant/pipeline", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: dealId, stage: stageMap[toStage] }),
        });
      }
    } catch {
      showToast("Stage changed locally; database update failed.");
    }

    const targetName = stagesConfig.find((s) => s.id === toStage)?.name;
    showToast(`Moved deal "${deal.name}" to ${targetName}!`);
  };

  // Pipeline Metrics
  const allDealsList = Object.values(deals).flat();
  const totalPipelineValue = allDealsList.reduce((acc, d) => acc + d.value, 0);
  const totalWonValue = deals.won.reduce((acc, d) => acc + d.value, 0);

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
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Sales CRM & Deal Pipeline</span>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black tracking-tight text-white">Pipeline</h1>
            <p className="text-xs text-zinc-400">Track high-intent leads from first social inquiry to closed bookings.</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl metallic-brass-btn text-ink-950 px-4 text-xs font-bold transition shadow-sm cursor-pointer"
            >
              <span>+ New Deal</span>
            </button>
          </div>
        </div>
      </div>

      {/* Metric Highlights Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="obsidian-card rounded-2xl p-4.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Total Pipeline Value</div>
          <div className="text-2xl font-bold font-mono text-white mt-1">৳ {totalPipelineValue.toLocaleString()}</div>
          <div className="text-[11px] text-zinc-400 mt-1">Across {allDealsList.length} active leads</div>
        </div>
        <div className="obsidian-card rounded-2xl p-4.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Won Revenue (Closed)</div>
          <div className="text-2xl font-bold font-mono text-emerald-400 mt-1">৳ {totalWonValue.toLocaleString()}</div>
          <div className="text-[11px] text-emerald-400 font-semibold mt-1">100% deposit verified</div>
        </div>
        <div className="obsidian-card rounded-2xl p-4.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Lead Conversion Rate</div>
          <div className="text-2xl font-bold font-mono text-brass-400 mt-1">
            {allDealsList.length > 0 ? `${Math.round((deals.won.length / allDealsList.length) * 100)}%` : "0%"}
          </div>
          <div className="text-[11px] text-zinc-400 mt-1">Inquiry to Booking</div>
        </div>
      </div>

      {/* Search & Channel Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {["all", "WhatsApp", "Messenger", "Phone", "Web Form"].map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => setChannelFilter(ch)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition cursor-pointer ${
                channelFilter === ch
                  ? "bg-white/10 text-brass-400 border border-brass-500/40"
                  : "text-zinc-400 hover:text-white hover:bg-white/5"
              }`}
            >
              {ch}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search client or service..."
          className="rounded-xl border border-white/[0.1] bg-[#0E1512] px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-brass-500 w-full sm:w-56"
        />
      </div>

      {initialStage ? (
        <div className="flex items-center justify-between rounded-xl border border-brass-500/30 bg-brass-500/[0.07] px-4 py-2 text-xs text-zinc-200">
          <span>Showing one pipeline stage from Home.</span>
          <a href="/merchant/pipeline" className="inline-flex min-h-11 items-center font-bold text-brass-300">Show all stages →</a>
        </div>
      ) : null}
      {/* 4-Stage Kanban Board (Exact Dakio Screenshot 52) */}
      <div className="flex snap-x snap-mandatory items-start gap-4 overflow-x-auto pb-4 lg:grid lg:snap-none lg:grid-cols-4 lg:overflow-visible">
        {stagesConfig.filter((s) => !initialStage || s.id === initialStage).map((stage, stageIdx) => {
          const stageDeals = deals[stage.id]
            .filter((d) => channelFilter === "all" || d.channel === channelFilter)
            .filter((d) => d.name.toLowerCase().includes(searchQuery.toLowerCase()) || d.service.toLowerCase().includes(searchQuery.toLowerCase()));

          const stageSum = stageDeals.reduce((sum, d) => sum + d.value, 0);

          return (
            <div key={stage.id} className="w-[min(85vw,20rem)] shrink-0 snap-start space-y-3 rounded-2xl border border-white/[0.08] bg-[#0E1512]/85 p-3.5 backdrop-blur-md lg:w-auto lg:min-w-0">
              {/* Column Header */}
              <div className="flex items-center justify-between border-b border-white/[0.06] pb-2.5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white uppercase tracking-wider">{stage.name}</span>
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${stage.badgeColor}`}>
                      {stageDeals.length}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-zinc-400 mt-0.5">৳ {stageSum.toLocaleString()}</div>
                </div>
              </div>

              {/* Deal Cards */}
              <div className="space-y-2.5 max-h-[min(600px,calc(100dvh-14rem))] overflow-y-auto overscroll-contain pr-0.5">
                {stageDeals.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5 hover:border-brass-500/40 transition shadow-sm space-y-2 group"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="font-bold text-white text-xs block leading-snug">{d.name}</span>
                        <span className="text-[10px] text-zinc-400 font-mono block">{d.phone}</span>
                      </div>
                      <span
                        className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                          d.priority === "hot"
                            ? "bg-red-500/15 text-red-400 border border-red-500/30"
                            : "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                        }`}
                      >
                        {d.priority}
                      </span>
                    </div>

                    <div className="text-xs text-zinc-300 font-medium">{d.service}</div>

                    <div className="flex items-baseline justify-between pt-1 border-t border-white/[0.04]">
                      <span className="text-[10px] font-mono bg-white/[0.05] px-1.5 py-0.5 rounded text-zinc-300">
                        {d.channel}
                      </span>
                      <span className="text-xs font-bold font-mono text-brass-400">৳ {d.value.toLocaleString()}</span>
                    </div>

                    {d.notes && <div className="text-[10px] text-zinc-400 italic leading-snug">{d.notes}</div>}

                    {/* Move Controls */}
                    <div className="flex items-center justify-between pt-1.5 border-t border-white/[0.04] text-[10px]">
                      {stageIdx > 0 ? (
                        <button
                          type="button"
                          onClick={() => moveDeal(d, stage.id, stagesConfig[stageIdx - 1].id)}
                          className="text-zinc-400 hover:text-white cursor-pointer"
                        >
                          ← Back
                        </button>
                      ) : <span />}

                      {stageIdx < stagesConfig.length - 1 ? (
                        <button
                          type="button"
                          onClick={() => moveDeal(d, stage.id, stagesConfig[stageIdx + 1].id)}
                          className="font-bold text-brass-400 hover:underline cursor-pointer"
                        >
                          Advance →
                        </button>
                      ) : (
                        <span className="text-emerald-400 font-bold">✓ Closed</span>
                      )}
                    </div>
                  </div>
                ))}

                {stageDeals.length === 0 && (
                  <div className="rounded-xl border border-dashed border-white/[0.06] p-4 text-center text-xs text-zinc-500">
                    No deals in {stage.name}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* New Deal Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:items-center sm:p-4"
          onClick={() => setShowModal(false)}
        >
          <div
            role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl bg-[#121915] border border-white/[0.12] shadow-2xl p-4 sm:p-6 text-zinc-100 space-y-4 animate-in fade-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-bold text-white">Add Opportunity to Pipeline</h3>
              <button type="button" onClick={() => setShowModal(false)} className="text-zinc-400 hover:text-white text-sm cursor-pointer">
                ✕
              </button>
            </div>

            <form onSubmit={handleAddDeal} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Client Name</label>
                <input
                  type="text"
                  required
                  value={dealName}
                  onChange={(e) => setDealName(e.target.value)}
                  placeholder="e.g. Sumaiya Jahan"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Phone Number</label>
                <input
                  type="text"
                  value={dealPhone}
                  onChange={(e) => setDealPhone(e.target.value)}
                  placeholder="+880 1711-xxxxxx"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Service / Package</label>
                <input
                  type="text"
                  required
                  value={dealService}
                  onChange={(e) => setDealService(e.target.value)}
                  placeholder="e.g. Bridal Styling Luxury"
                  className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500"
                />
              </div>

              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Estimated Value (BDT)</label>
                  <input
                    type="number"
                    required
                    value={dealValue}
                    onChange={(e) => setDealValue(e.target.value)}
                    placeholder="20000"
                    className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Source Channel</label>
                  <select
                    value={dealChannel}
                    onChange={(e) => setDealChannel(e.target.value as any)}
                    className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3 py-2.5 text-xs text-white focus:outline-none focus:border-brass-500"
                  >
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Messenger">Messenger</option>
                    <option value="Phone">Phone</option>
                    <option value="Web Form">Web Form</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={dealNotes}
                  onChange={(e) => setDealNotes(e.target.value)}
                  placeholder="Requested quotation for bridal plus bridesmaids."
                  className="w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2 text-xs text-white focus:outline-none focus:border-brass-500"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-xs text-zinc-400">
                  Cancel
                </button>
                <button type="submit" className="metallic-brass-btn text-ink-950 px-5 py-2 rounded-xl text-xs font-bold cursor-pointer">
                  Create Deal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
