"use client";

import { useEffect } from "react";
import { safeNextPath } from "@/lib/auth-redirect";

export default function CallbackClient({
  loadingText,
  failUrl,
  next,
  isRecovery,
}: {
  loadingText: string;
  failUrl: string;
  next: string;
  isRecovery: boolean;
}) {
  useEffect(() => {
    let cancelled = false;

    async function finish() {
      const query = new URLSearchParams(window.location.search);
      const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const safeNext = safeNextPath(query.get("next") || next);
      const recovery =
        isRecovery ||
        query.get("type") === "recovery" ||
        fragment.get("type") === "recovery";

      if (query.get("error") || fragment.get("error")) {
        window.location.replace(failUrl);
        return;
      }

      try {
        const { createClient } = await import("@/lib/supabase/client");
        const supabase = createClient();
        const code = query.get("code");
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        }

        for (let attempt = 0; attempt < 12 && !cancelled; attempt += 1) {
          const { data } = await supabase.auth.getSession();
          if (data.session) {
            window.location.replace(
              recovery
                ? `/auth/update-password?next=${encodeURIComponent(safeNext)}`
                : safeNext
            );
            return;
          }
          await new Promise((resolve) => setTimeout(resolve, 350));
        }
      } catch {
        // Fall through to the safe failure URL below.
      }

      if (!cancelled) window.location.replace(failUrl);
    }

    void finish();
    return () => {
      cancelled = true;
    };
  }, [failUrl, isRecovery, next]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#080C0B] px-4 text-zinc-100">
      <p className="text-sm text-zinc-300">{loadingText}</p>
    </main>
  );
}
