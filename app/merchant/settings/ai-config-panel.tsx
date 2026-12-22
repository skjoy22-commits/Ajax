"use client";

import { useEffect, useState } from "react";
import { PasswordInput } from "@/components/password-input";

export function AiConfigPanel() {
  const [provider, setProvider] = useState<"auto" | "gemini" | "openrouter">("auto");
  const [model, setModel] = useState("");
  const [geminiKey, setGeminiKey] = useState("");
  const [openrouterKey, setOpenrouterKey] = useState("");
  const [status, setStatus] = useState<{
    has_gemini_key: boolean;
    has_openrouter_key: boolean;
    gemini_preview: string | null;
    openrouter_preview: string | null;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const loadConfig = async () => {
    const res = await fetch("/api/merchant/ai-config");
    if (res.ok) {
      const data = await res.json();
      setProvider(data.ai_provider || "auto");
      setModel(data.ai_model || "");
      setStatus(data);
    }
  };

  useEffect(() => {
    loadConfig().catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      const res = await fetch("/api/merchant/ai-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ai_provider: provider,
          ai_model: model,
          gemini_api_key: geminiKey || undefined,
          openrouter_api_key: openrouterKey || undefined,
        }),
      });
      if (res.ok) {
        setGeminiKey("");
        setOpenrouterKey("");
        await loadConfig();
        setSavedMsg("AI API Keys & Model settings saved! Active immediately.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl border border-line-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-base font-semibold text-ink-900">AI Provider &amp; API Keys (BYOK)</h2>
          <p className="mt-0.5 text-xs text-ink-700">
            Paste your own OpenRouter or Gemini API key and pick any model anytime — no restart needed.
          </p>
        </div>
        <span className="rounded-full bg-brass-100/70 px-2.5 py-0.5 text-[10px] font-semibold text-brass-800">
          LIVE CONFIG
        </span>
      </div>

      <form onSubmit={handleSave} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-ink-700 mb-1">Default AI Provider</label>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as "auto" | "gemini" | "openrouter")}
              className="w-full rounded-xl border border-line-200 px-3 py-2 text-xs text-ink-900 focus:outline-none"
            >
              <option value="auto">Auto (OpenRouter / Gemini)</option>
              <option value="openrouter">OpenRouter (Multi-Model)</option>
              <option value="gemini">Google Gemini Direct</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-700 mb-1">
              Default Model ID (optional)
            </label>
            <input
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="e.g. openai/gpt-4o-mini or your configured Gemini model"
              className="w-full rounded-xl border border-line-200 px-3 py-2 text-xs font-mono text-ink-900 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-ink-700 mb-1">
              OpenRouter API Key{" "}
              {status?.has_openrouter_key && (
                <span className="text-emerald-700 font-mono">
                  ({status.openrouter_preview || "Env active"})
                </span>
              )}
            </label>
            <PasswordInput
              tone="light"
              value={openrouterKey}
              fieldLabel="OpenRouter API key"
              onChange={(e) => setOpenrouterKey(e.target.value)}
              placeholder="sk-or-v1-..."
              className="w-full rounded-xl border border-line-200 px-3 py-2 text-xs font-mono text-ink-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-700 mb-1">
              Gemini API Key{" "}
              {status?.has_gemini_key && (
                <span className="text-emerald-700 font-mono">
                  ({status.gemini_preview || "Env active"})
                </span>
              )}
            </label>
            <PasswordInput
              tone="light"
              value={geminiKey}
              fieldLabel="Gemini API key"
              onChange={(e) => setGeminiKey(e.target.value)}
              placeholder="Paste Gemini API key to override"
              className="w-full rounded-xl border border-line-200 px-3 py-2 text-xs font-mono text-ink-900 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <span className="text-[11px] text-emerald-700 font-medium">{savedMsg ?? ""}</span>
          <button
            type="submit"
            disabled={saving}
            className="cursor-pointer rounded-xl bg-ink-900 px-4 py-2 text-xs font-semibold text-paper-50 hover:bg-ink-800 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save AI Settings"}
          </button>
        </div>
      </form>
    </section>
  );
}
