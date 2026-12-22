"use client";

import { useState } from "react";

const MODEL_PRESETS = [
  { label: "Auto (Default)", provider: "auto", model: "" },
  { label: "Gemini Flash (configured default)", provider: "gemini", model: "" },
  { label: "OpenRouter: Llama 3.3 70B (Free)", provider: "openrouter", model: "meta-llama/llama-3.3-70b-instruct:free" },
  { label: "OpenRouter: GPT-4o Mini", provider: "openrouter", model: "openai/gpt-4o-mini" },
  { label: "OpenRouter: Claude 3.5 Haiku", provider: "openrouter", model: "anthropic/claude-3.5-haiku" },
  { label: "Custom Model ID...", provider: "custom", model: "" },
];

export function AiPromoWriter({ defaultService = "Consultation" }: { defaultService?: string }) {
  const [serviceName, setServiceName] = useState(defaultService);
  const [couponCode, setCouponCode] = useState("");
  const [language, setLanguage] = useState<"bn" | "en">("bn");
  const [presetIdx, setPresetIdx] = useState(0);
  const [customProvider, setCustomProvider] = useState<"gemini" | "openrouter">("openrouter");
  const [customModel, setCustomModel] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    copy: string;
    bookingUrl: string;
    model: string;
    aiError?: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceName.trim()) return;
    setLoading(true);
    setCopied(false);

    const preset = MODEL_PRESETS[presetIdx];
    const provider = preset.provider === "custom" ? customProvider : preset.provider;
    const model = preset.provider === "custom" ? customModel.trim() : preset.model;

    try {
      const res = await fetch("/api/merchant/mitra/promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceName: serviceName.trim(),
          couponCode: couponCode.trim(),
          language,
          provider,
          model: model || undefined,
        }),
      });
      if (res.ok) {
        setResult(await res.json());
      } else {
        setResult({
          copy: "",
          bookingUrl: "",
          model: "error",
          aiError: `HTTP ${res.status}: Could not generate content.`,
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const copyText = () => {
    if (!result?.copy) return;
    navigator.clipboard.writeText(result.copy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const isCustom = MODEL_PRESETS[presetIdx].provider === "custom";

  return (
    <div className="mb-6 rounded-2xl border border-brass-500/30 bg-[#121915] p-5 text-zinc-100 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-brass-400">
            Mitra AI · Multi-Model (Gemini &amp; OpenRouter)
          </span>
          <h2 className="text-base font-bold text-white">AI Promo &amp; Caption Writer</h2>
        </div>
        {result?.model && (
          <span className="rounded-full bg-brass-500/20 px-2.5 py-0.5 text-[10px] font-mono text-brass-300">
            {result.model}
          </span>
        )}
      </div>

      <form onSubmit={handleGenerate} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-4">
          <input
            value={serviceName}
            onChange={(e) => setServiceName(e.target.value)}
            placeholder="Service (e.g. Bridal Makeup)"
            className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-zinc-300 focus:border-brass-500 focus:outline-none sm:col-span-2"
          />
          <input
            value={couponCode}
            onChange={(e) => setCouponCode(e.target.value)}
            placeholder="Coupon (optional)"
            className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs font-mono uppercase text-white placeholder:text-zinc-300 focus:border-brass-500 focus:outline-none"
          />
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as "bn" | "en")}
            className="rounded-xl border border-white/10 bg-black/40 px-2.5 py-2 text-xs text-white focus:border-brass-500 focus:outline-none"
          >
            <option value="bn">বাংলা</option>
            <option value="en">English</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <select
            value={presetIdx}
            onChange={(e) => setPresetIdx(Number(e.target.value))}
            className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white focus:border-brass-500 focus:outline-none"
          >
            {MODEL_PRESETS.map((p, idx) => (
              <option key={p.label} value={idx}>
                {p.label}
              </option>
            ))}
          </select>

          {isCustom && (
            <>
              <select
                value={customProvider}
                onChange={(e) => setCustomProvider(e.target.value as "gemini" | "openrouter")}
                className="rounded-xl border border-white/10 bg-black/40 px-2.5 py-2 text-xs text-white focus:border-brass-500 focus:outline-none"
              >
                <option value="openrouter">OpenRouter</option>
                <option value="gemini">Gemini</option>
              </select>
              <input
                value={customModel}
                onChange={(e) => setCustomModel(e.target.value)}
                placeholder="Model ID (e.g. deepseek/deepseek-chat)"
                className="flex-1 min-w-[180px] rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs font-mono text-white placeholder:text-zinc-300 focus:border-brass-500 focus:outline-none"
              />
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="ml-auto cursor-pointer rounded-xl bg-brass-500 px-4 py-2 text-xs font-bold text-ink-950 hover:bg-brass-400 disabled:opacity-70"
          >
            {loading ? "Writing..." : "Generate Copy"}
          </button>
        </div>
      </form>

      {result?.aiError && (
        <div className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
          AI Provider Notice: {result.aiError}
        </div>
      )}

      {result?.copy && (
        <div className="mt-4 rounded-xl border border-white/10 bg-black/40 p-4 space-y-2">
          <p className="whitespace-pre-wrap text-xs leading-relaxed text-zinc-200">{result.copy}</p>
          <div className="flex items-center justify-between pt-2 border-t border-white/10 text-[11px] text-zinc-300">
            <span>Link: {result.bookingUrl}</span>
            <button
              type="button"
              onClick={copyText}
              className="cursor-pointer rounded-lg bg-white/10 px-2.5 py-1 font-semibold text-white hover:bg-white/20"
            >
              {copied ? "Copied ✓" : "Copy Post"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
