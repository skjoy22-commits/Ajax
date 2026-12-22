"use client";

import { useState } from "react";

export function RevealOrderPii({ orderId }: { orderId: string }) {
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<Record<string, string | null> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function reveal() {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/admin/orders/reveal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, reason }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error("reveal_failed");
      setResult(data);
    } catch {
      setError("Reveal হয়নি; Owner/Ops permission ও কারণ যাচাই করুন।");
    } finally { setBusy(false); }
  }
  return (
    <div className="mt-5 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
      <p className="font-semibold text-zinc-100">Audited PII reveal</p>
      <p className="mt-1 text-xs leading-5 text-zinc-500">Provider statement মেলানোর জন্য Owner/Ops full sender/TrxID দেখতে পারবেন; প্রতিটি reveal audit log-এ যাবে।</p>
      {result ? (
        <dl className="mt-3 space-y-2 text-sm">
          {[["Owner email", result.owner_email], ["Sender", result.sender_msisdn], ["TrxID", result.trx_id]].map(([label, value]) => (
            <div key={label} className="flex flex-wrap justify-between gap-x-4 gap-y-1"><dt className="text-zinc-500">{label}</dt><dd className="min-w-0 break-all text-right font-mono text-zinc-100">{value || "—"}</dd></div>
          ))}
        </dl>
      ) : (
        <div className="mt-3 space-y-3">
          <input value={reason} onChange={(event) => setReason(event.target.value)} autoComplete="off" placeholder="Reveal-এর কারণ লিখুন" className="min-h-11 w-full rounded-xl border border-white/[0.09] bg-[#090c0b] px-3 py-2 text-sm text-white outline-none focus:border-brass-500/60" aria-label="PII reveal reason" />
          <button type="button" disabled={busy || reason.trim().length < 3} onClick={reveal} className="min-h-11 w-full rounded-xl border border-brass-500/35 bg-brass-500/10 px-4 py-2 text-sm font-bold text-brass-200 disabled:opacity-45">
            {busy ? "Revealing…" : "Reveal with audit"}
          </button>
          {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
        </div>
      )}
    </div>
  );
}
