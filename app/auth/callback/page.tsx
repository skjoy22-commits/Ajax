import { redirect } from "next/navigation";
import { getLocale } from "@/lib/i18n";
import { safeNextPath } from "@/lib/auth-redirect";
import { classifyAuthError, isSupportedOtpType } from "@/lib/auth-errors";
import { createClient } from "@/lib/supabase/server";
import CallbackClient from "./callback-client";

export const metadata = { robots: { index: false, follow: false } };

type EmailOtpType = "recovery" | "email" | "signup" | "magiclink" | "invite" | "email_change";

function failUrl(next: string, isRecovery: boolean, err: string): string {
  return isRecovery
    ? `/login?mode=reset&next=${encodeURIComponent(next)}&err=${err}&for=reset`
    : `/login?next=${encodeURIComponent(next)}&err=${err}&for=otp`;
}

/**
 * Token-hash links (current recovery email template) are only verified when
 * the user presses the button below. A plain GET therefore cannot consume
 * the one-time token (email scanners/prefetch), and no PKCE code-verifier
 * cookie is needed, so the link works in any browser.
 */
async function verifyTokenHash(formData: FormData) {
  "use server";
  const next = safeNextPath(formData.get("next"));
  const tokenHash = String(formData.get("token_hash") || "");
  const rawType = String(formData.get("type") || "");
  const type = (isSupportedOtpType(rawType) ? rawType : "recovery") as EmailOtpType;
  const isRecovery = type === "recovery";
  if (!tokenHash) redirect(failUrl(next, isRecovery, "reset_expired"));

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
  if (error) {
    const code = classifyAuthError(error);
    redirect(
      failUrl(next, isRecovery, code === "rate_limit" ? "rate_limit" : "reset_expired")
    );
  }
  redirect(
    isRecovery ? `/auth/update-password?next=${encodeURIComponent(next)}` : next
  );
}

export default async function AuthCallbackPage({
  searchParams,
}: {
  searchParams: Promise<{
    next?: string;
    type?: string;
    token_hash?: string;
    code?: string;
    error?: string;
    error_code?: string;
  }>;
}) {
  const sp = await searchParams;
  const locale = await getLocale();
  const bn = locale === "bn";
  const next = safeNextPath(sp.next);
  const isRecovery = sp.type === "recovery";

  // Supabase itself rejected the link (expired / already used / scanner-consumed).
  if (sp.error || sp.error_code) {
    redirect(failUrl(next, isRecovery, "reset_expired"));
  }

  if (sp.token_hash) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#080C0B] px-4 py-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-zinc-100">
        <div className="w-full max-w-sm rounded-2xl border border-white/[0.12] bg-[#121915]/95 p-5 shadow-2xl sm:p-7">
          <h1 className="text-lg font-bold tracking-tight text-white">
            {isRecovery
              ? bn
                ? "পাসওয়ার্ড রিসেট নিশ্চিত করুন"
                : "Confirm password reset"
              : bn
                ? "লগইন নিশ্চিত করুন"
                : "Confirm sign-in"}
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            {isRecovery
              ? bn
                ? "নিচের বোতামে চাপ দিলে নতুন পাসওয়ার্ড বসানোর পেজ খুলবে। লিংকটি একবারই ব্যবহার করা যায় এবং ১ ঘণ্টা পর্যন্ত কার্যকর থাকে।"
                : "Press the button below to choose a new password. This link can be used once and stays valid for 1 hour."
              : bn
                ? "নিচের বোতামে চাপ দিলে লগইন সম্পন্ন হবে।"
                : "Press the button below to finish signing in."}
          </p>
          <form action={verifyTokenHash} className="mt-5">
            <input type="hidden" name="token_hash" value={sp.token_hash} />
            <input type="hidden" name="type" value={sp.type || "recovery"} />
            <input type="hidden" name="next" value={next} />
            <button
              type="submit"
              className="min-h-11 w-full cursor-pointer rounded-xl metallic-brass-btn text-xs font-bold text-ink-950 shadow-md transition hover:scale-[1.01]"
            >
              {isRecovery
                ? bn
                  ? "নতুন পাসওয়ার্ড বসান →"
                  : "Choose a new password →"
                : bn
                  ? "লগইন করুন →"
                  : "Sign in →"}
            </button>
          </form>
        </div>
      </main>
    );
  }

  // Legacy links already in inboxes: PKCE ?code= or fragment tokens.
  return (
    <CallbackClient
      loadingText={bn ? "লগইন হচ্ছে…" : "Logging in…"}
      failExpiredUrl={failUrl(next, isRecovery, "reset_expired")}
      failBrowserUrl={failUrl(next, isRecovery, "reset_browser")}
      failGenericUrl={failUrl(next, isRecovery, "generic")}
      next={next}
      isRecovery={isRecovery}
    />
  );
}
