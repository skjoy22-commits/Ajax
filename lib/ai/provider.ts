export type AiProviderName = "gemini" | "openrouter";

export interface AiGenerateRequest {
  prompt: string;
  provider?: AiProviderName | "auto";
  model?: string;
  keys?: {
    geminiKey?: string | null;
    openrouterKey?: string | null;
  };
}

export interface AiGenerateResult {
  ok: boolean;
  text: string;
  provider: AiProviderName | "fallback";
  model: string;
  error?: string;
}

export const DEFAULT_GEMINI_MODEL =
  process.env.GEMINI_MODEL?.trim() || "gemini-1.5-flash";
export const DEFAULT_OPENROUTER_MODEL = "meta-llama/llama-3.3-70b-instruct:free";

/**
 * Resolves which AI provider and model ID to use based on explicit choice and configured env keys.
 */
export function resolveProviderAndModel(
  requestedProvider: AiProviderName | "auto" = "auto",
  requestedModel?: string,
  env: { geminiKey?: string; openrouterKey?: string } = {
    geminiKey: process.env.GEMINI_API_KEY,
    openrouterKey: process.env.OPENROUTER_API_KEY,
  }
): { provider: AiProviderName | "fallback"; model: string } {
  const cleanModel = requestedModel?.trim();

  if (requestedProvider === "openrouter" && env.openrouterKey) {
    return { provider: "openrouter", model: cleanModel || DEFAULT_OPENROUTER_MODEL };
  }
  if (requestedProvider === "gemini" && env.geminiKey) {
    return { provider: "gemini", model: cleanModel || DEFAULT_GEMINI_MODEL };
  }

  // Auto mode: if model looks like an OpenRouter slug ("org/model") and OpenRouter key exists, use OpenRouter
  if (cleanModel?.includes("/") && env.openrouterKey) {
    return { provider: "openrouter", model: cleanModel };
  }
  if (env.geminiKey) {
    return { provider: "gemini", model: cleanModel && !cleanModel.includes("/") ? cleanModel : DEFAULT_GEMINI_MODEL };
  }
  if (env.openrouterKey) {
    return { provider: "openrouter", model: cleanModel || DEFAULT_OPENROUTER_MODEL };
  }

  return { provider: "fallback", model: "template-fallback" };
}

export async function generateAiText(req: AiGenerateRequest): Promise<AiGenerateResult> {
  const usingByok = Boolean(req.keys?.geminiKey || req.keys?.openrouterKey);
  const geminiKey = req.keys?.geminiKey || process.env.GEMINI_API_KEY;
  const openrouterKey = req.keys?.openrouterKey || process.env.OPENROUTER_API_KEY;
  const allowlist = new Set(
    (process.env.AJAX_AI_MODEL_ALLOWLIST || "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
  );
  const requestedModel =
    usingByok || !req.model || allowlist.has(req.model) ? req.model : undefined;
  const prompt = req.prompt.slice(0, 12_000);
  const { provider, model } = resolveProviderAndModel(req.provider, requestedModel, {
    geminiKey,
    openrouterKey,
  });

  if (provider === "openrouter" && openrouterKey) {
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openrouterKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
          "X-Title": "Ajax Service OS",
        },
        signal: AbortSignal.timeout(20_000),
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: prompt }],
          max_tokens: 800,
        }),
      });
      if (!res.ok) {
        return { ok: false, text: "", provider: "openrouter", model, error: "AI provider request failed" };
      }
      const json = await res.json();
      const text = json?.choices?.[0]?.message?.content?.trim();
      if (!text) {
        return { ok: false, text: "", provider: "openrouter", model, error: "Empty OpenRouter response" };
      }
      return { ok: true, text, provider: "openrouter", model };
    } catch {
      return { ok: false, text: "", provider: "openrouter", model, error: "AI provider request failed" };
    }
  }

  if (provider === "gemini" && geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
          signal: AbortSignal.timeout(20_000),
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { maxOutputTokens: 800 },
          }),
        }
      );
      if (!res.ok) {
        return { ok: false, text: "", provider: "gemini", model, error: "AI provider request failed" };
      }
      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (!text) {
        return { ok: false, text: "", provider: "gemini", model, error: "Empty Gemini response" };
      }
      return { ok: true, text, provider: "gemini", model };
    } catch {
      return { ok: false, text: "", provider: "gemini", model, error: "AI provider request failed" };
    }
  }

  return {
    ok: false,
    text: "",
    provider: "fallback",
    model: "template-fallback",
    error: "No AI API key configured (set GEMINI_API_KEY or OPENROUTER_API_KEY in .env.local)",
  };
}
