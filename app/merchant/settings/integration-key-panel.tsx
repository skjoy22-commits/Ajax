"use client";

import { useState } from "react";
import { MASKED_SECRET_PLACEHOLDER } from "@/lib/secrets";

export function IntegrationKeyPanel() {
  const [secret, setSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function fetchSecret(): Promise<string | null> {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/merchant/integration-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = (await res.json().catch(() => null)) as
        | { integrationKey?: string; error?: string }
        | null;
      if (!res.ok || !data?.integrationKey) {
        setMessage(data?.error || "Could not rotate the integration secret.");
        return null;
      }
      setSecret(data.integrationKey);
      return data.integrationKey;
    } catch {
      setMessage("Could not rotate the integration secret. Please try again.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy() {
    const value = await fetchSecret();
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setMessage("New integration secret copied. The previous secret no longer works.");
    } catch {
      setMessage("Copy failed. Copy the new secret manually now; it will not be shown again.");
    }
  }

  return (
    <div>
      <div className="mt-4 rounded-xl border border-line-200/80 bg-paper-50 p-3">
        <div className="mb-1 flex items-center justify-between text-[11px] text-ink-500">
          <span>Webhook Integration Secret</span>
          <span className="font-mono">Bearer</span>
        </div>
        <code className="nums block overflow-x-auto rounded-lg border border-line-200 bg-white p-2.5 font-mono text-xs text-ink-900 select-all">
          {secret ?? MASKED_SECRET_PLACEHOLDER}
        </code>
        <div className="mt-3 flex flex-wrap gap-2">
          {secret ? (
            <button
              type="button"
              onClick={() => {
                setSecret(null);
                setMessage(null);
              }}
              className="inline-flex min-h-8 cursor-pointer items-center rounded-lg border border-line-200 bg-white px-3 text-xs font-semibold text-ink-900 hover:bg-paper-100"
            >
              Hide
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void fetchSecret()}
              className="inline-flex min-h-8 cursor-pointer items-center rounded-lg border border-line-200 bg-white px-3 text-xs font-semibold text-ink-900 hover:bg-paper-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? "Rotating…" : "Rotate secret"}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleCopy()}
            className="inline-flex min-h-8 cursor-pointer items-center rounded-lg bg-ink-900 px-3 text-xs font-semibold text-paper-50 hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Copy
          </button>
        </div>
        {message ? (
          <p className="mt-2 text-[11px] font-medium text-ink-600" role="status">
            {message}
          </p>
        ) : null}
      </div>
      <p className="mt-2 text-[11px] text-ink-600">
        The secret is stored hashed and shown only once after rotation. Rotating immediately invalidates the previous secret, so update your integration right away.
      </p>
    </div>
  );
}
