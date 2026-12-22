"use client";

import { useEffect } from "react";
import { safeNextPath } from "@/lib/auth-redirect";
import { isPkceVerifierMissing, parseCallbackParams } from "@/lib/auth-errors";

/**
 * Handles legacy callback links that carry credentials in the URL itself:
 * PKCE ?code= (needs the code-verifier cookie from the requesting browser)
 * and implicit-flow fragment tokens. New recovery emails use token_hash and
 * are confirmed server-side in page.tsx instead.
 */
export default function CallbackClient({
  loadingText,
  failExpiredUrl,
  failBrowserUrl,
  failGenericUrl,
  next,
  isRecovery,
}: {
  loadingText: string;
  failExpiredUrl: string;
  failBrowserUrl: string;
  failGenericUrl: string;
  next: string;
  isRecovery: boolean;
}) {
  useEffect(() => {
    let cancelled = false;

    async function finish() {
      const params = parseCallbackParams(window.location.search, window.location.hash);
      const safeNext = safeNextPath(params.next || next);
      const recovery = isRecovery || params.type === "recovery";
      const destination = recovery
        ? `/auth/update-password?next=${encodeURIComponent(safeNext)}`
        : safeNext;

      if (params.kind === "error") {
        window.location.replace(failExpiredUrl);
        return;
      }

      try {
        const { createClient } = await import("@/lib/supabase/client");
        const supabase = createClient();

        if (params.kind === "code" && params.code) {
          const { error } = await supabase.auth.exchangeCodeForSession(params.code);
          if (error) {
            // Do not fall back to any pre-existing session: it may belong to
            // a different account on a shared browser.
            window.location.replace(
              isPkceVerifierMissing(error) ? failBrowserUrl : failExpiredUrl
            );
            return;
          }
        } else if (
          params.kind === "fragment_session" &&
          params.accessToken &&
          params.refreshToken
        ) {
          const { error } = await supabase.auth.setSession({
            access_token: params.accessToken,
            refresh_token: params.refreshToken,
          });
          if (error) {
            window.location.replace(failExpiredUrl);
            return;
          }
        }

        for (let attempt = 0; attempt < 12 && !cancelled; attempt += 1) {
          const { data } = await supabase.auth.getSession();
          if (data.session) {
            window.location.replace(destination);
            return;
          }
          await new Promise((resolve) => setTimeout(resolve, 350));
        }
      } catch {
        if (!cancelled) window.location.replace(failGenericUrl);
        return;
      }

      if (!cancelled) window.location.replace(failExpiredUrl);
    }

    void finish();
    return () => {
      cancelled = true;
    };
  }, [failBrowserUrl, failExpiredUrl, failGenericUrl, isRecovery, next]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#080C0B] px-4 text-zinc-100">
      <p className="text-sm text-zinc-300">{loadingText}</p>
    </main>
  );
}
