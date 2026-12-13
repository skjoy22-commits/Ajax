"use client";

import { useEffect, useState } from "react";

interface NudgeItem {
  id: string;
  nudge_type: string;
  title: string;
  description: string;
  suggested_action: string;
  status: string;
  created_at: string;
}

interface CreditSummary {
  balance: number;
  monthlyCap: number;
  usedLast7Days: number;
  forecast: {
    dailyAvg: number;
    daysRemaining: number | null;
    projectedRunoutDate: string | null;
    status: "healthy" | "warning" | "critical";
  };
}

export function NudgesPanel() {
  const [nudges, setNudges] = useState<NudgeItem[]>([]);
  const [credits, setCredits] = useState<CreditSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);

  const loadData = async (scan = false) => {
    if (scan) setScanning(true);
    try {
      const [nRes, cRes] = await Promise.all([
        fetch(`/api/merchant/mitra/nudges${scan ? "?scan=1" : ""}`),
        fetch("/api/merchant/mitra/usage"),
      ]);
      if (nRes.ok) {
        const nJson = await nRes.json();
        setNudges((nJson.nudges ?? []).filter((n: NudgeItem) => n.status === "pending"));
      }
      if (cRes.ok) {
        setCredits(await cRes.json());
      }
    } catch {
      // ignore if migration not yet applied
    } finally {
      setLoading(false);
      setScanning(false);
    }
  };

  useEffect(() => {
    loadData(true);
  }, []);

  const handleAction = async (id: string, action: "approve" | "dismiss") => {
    setNudges((prev) => prev.filter((n) => n.id !== id));
    await fetch("/api/merchant/mitra/nudges", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
  };

  const badgeColor =
    credits?.forecast.status === "critical"
      ? "bg-red-100 text-red-800 border-red-200"
      : credits?.forecast.status === "warning"
      ? "bg-amber-100 text-amber-800 border-amber-200"
      : "bg-emerald-100 text-emerald-800 border-emerald-200";

  return (
    <div className="space-y-4">
      {/* Credit Burn-Rate Forecast Banner */}
      {credits && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line-200 bg-paper-50 p-4">
          <div className="flex items-center gap-3">
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeColor}`}>
              {credits.balance} / {credits.monthlyCap} credits
            </span>
            <span className="text-xs text-ink-700">
              7-day avg: <strong className="nums">{credits.forecast.dailyAvg}</strong>/day
              {credits.forecast.projectedRunoutDate
                ? ` · Projected runout: ${credits.forecast.projectedRunoutDate}`
                : " · Healthy runway"}
            </span>
          </div>
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={scanning}
            className="cursor-pointer rounded-xl border border-line-200 bg-white px-3 py-1.5 text-xs font-semibold text-ink-900 hover:bg-paper-100 disabled:opacity-50"
          >
            {scanning ? "Scanning..." : "Scan Store for Nudges"}
          </button>
        </div>
      )}

      {/* Pending Proactive Nudges */}
      {!loading && nudges.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-brass-700">
            Proactive Mitra Nudges ({nudges.length})
          </h2>
          {nudges.map((n) => (
            <div
              key={n.id}
              className="rounded-2xl border border-brass-300 bg-white p-4 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
            >
              <div className="space-y-1">
                <span className="inline-block rounded-md bg-brass-100 px-2 py-0.5 text-[10px] font-bold uppercase text-brass-900">
                  {n.nudge_type.replace("_", " ")}
                </span>
                <p className="text-sm font-semibold text-ink-900">{n.title}</p>
                <p className="text-xs text-ink-700">{n.description}</p>
                <p className="text-xs font-medium text-ink-600">Suggested: {n.suggested_action}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleAction(n.id, "approve")}
                  className="cursor-pointer rounded-xl bg-brass-500 px-3.5 py-2 text-xs font-semibold text-ink-950 hover:bg-brass-400"
                >
                  Approve &amp; Act
                </button>
                <button
                  type="button"
                  onClick={() => handleAction(n.id, "dismiss")}
                  className="cursor-pointer rounded-xl border border-line-200 bg-white px-3 py-2 text-xs font-medium text-ink-700 hover:bg-paper-100"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
