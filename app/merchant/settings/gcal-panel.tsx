"use client";

import { useEffect, useState } from "react";
import { PasswordInput } from "@/components/password-input";

export function GcalPanel() {
  const [calendarId, setCalendarId] = useState("primary");
  const [syncEnabled, setSyncEnabled] = useState(false);
  const [accessToken, setAccessToken] = useState("");
  const [hasToken, setHasToken] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/merchant/google-calendar")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setCalendarId(d.calendar_id || "primary");
          setSyncEnabled(Boolean(d.sync_enabled));
          setHasToken(Boolean(d.has_token));
        }
      })
      .catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/merchant/google-calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          calendar_id: calendarId,
          sync_enabled: syncEnabled,
          access_token: accessToken || undefined,
        }),
      });
      if (res.ok) {
        if (accessToken) setHasToken(true);
        setAccessToken("");
        setMsg("Google Calendar sync settings saved!");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl border border-line-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-base font-semibold text-ink-900">Google Calendar 2-Way Sync</h2>
          <p className="mt-0.5 text-xs text-ink-700">
            Block public booking slots automatically when your Google Calendar has busy events.
          </p>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
            syncEnabled ? "bg-emerald-100 text-emerald-800" : "bg-paper-100 text-ink-600"
          }`}
        >
          {syncEnabled ? "SYNC ON" : "OFF"}
        </span>
      </div>

      <form onSubmit={handleSave} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-ink-700 mb-1">Calendar ID</label>
            <input
              value={calendarId}
              onChange={(e) => setCalendarId(e.target.value)}
              placeholder="primary"
              className="w-full rounded-xl border border-line-200 px-3 py-2 text-xs font-mono text-ink-900 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-700 mb-1">
              OAuth Access Token {hasToken && <span className="text-emerald-700">(Saved)</span>}
            </label>
            <PasswordInput
              tone="light"
              value={accessToken}
              fieldLabel="OAuth access token"
              onChange={(e) => setAccessToken(e.target.value)}
              placeholder="Paste Google OAuth token"
              className="w-full rounded-xl border border-line-200 px-3 py-2 text-xs font-mono text-ink-900 focus:outline-none"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-ink-800 cursor-pointer">
          <input
            type="checkbox"
            checked={syncEnabled}
            onChange={(e) => setSyncEnabled(e.target.checked)}
            className="rounded border-line-300"
          />
          <span>Enable automatic busy-slot blocking on /b/[slug]</span>
        </label>

        <div className="flex items-center justify-between pt-1">
          <span className="text-[11px] text-emerald-700 font-medium">{msg ?? ""}</span>
          <button
            type="submit"
            disabled={saving}
            className="cursor-pointer rounded-xl bg-ink-900 px-4 py-2 text-xs font-semibold text-paper-50 hover:bg-ink-800 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Calendar Sync"}
          </button>
        </div>
      </form>
    </section>
  );
}
