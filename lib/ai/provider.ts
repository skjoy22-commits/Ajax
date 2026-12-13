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

export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";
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
  const geminiKey = req.keys?.geminiKey || process.env.GEMINI_API_KEY;
  const openrouterKey = req.keys?.openrouterKey || process.env.OPENROUTER_API_KEY;
  const { provider, model } = resolveProviderAndModel(req.provider, req.model, {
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
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: req.prompt }],
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        return { ok: false, text: "", provider: "openrouter", model, error: `OpenRouter ${res.status}: ${errText.slice(0, 180)}` };
      }
      const json = await res.json();
      const text = json?.choices?.[0]?.message?.content?.trim();
      if (!text) {
        return { ok: false, text: "", provider: "openrouter", model, error: "Empty OpenRouter response" };
      }
      return { ok: true, text, provider: "openrouter", model };
    } catch (err) {
      return {
        ok: false,
        text: "",
        provider: "openrouter",
        model,
        error: err instanceof Error ? err.message : "OpenRouter request failed",
      };
    }
  }

  if (provider === "gemini" && geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: req.prompt }] }],
          }),
        }
      );
      if (!res.ok) {
        const errText = await res.text();
        return { ok: false, text: "", provider: "gemini", model, error: `Gemini ${res.status}: ${errText.slice(0, 180)}` };
      }
      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (!text) {
        return { ok: false, text: "", provider: "gemini", model, error: "Empty Gemini response" };
      }
      return { ok: true, text, provider: "gemini", model };
    } catch (err) {
      return {
        ok: false,
        text: "",
        provider: "gemini",
        model,
        error: err instanceof Error ? err.message : "Gemini request failed",
      };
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
