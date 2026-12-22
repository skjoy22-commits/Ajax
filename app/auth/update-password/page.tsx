import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getLocale } from "@/lib/i18n";
import { safeNextPath, validateNewPassword } from "@/lib/auth-redirect";
import { PasswordInput } from "@/components/password-input";

async function updatePassword(formData: FormData) {
  "use server";

  const next = safeNextPath(formData.get("next"));
  const password = String(formData.get("password") || "");
  const confirmation = String(formData.get("confirmation") || "");
  const validation = validateNewPassword(password, confirmation);
  if (!validation.ok) {
    redirect(
      `/auth/update-password?next=${encodeURIComponent(next)}&err=${validation.code}`
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect(`/login?mode=reset&next=${encodeURIComponent(next)}&err=reset_expired&for=reset`);
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    const message = error.message.toLowerCase();
    const code =
      message.includes("rate limit") || message.includes("too many") || message.includes("429")
        ? "rate_limit"
        : message.includes("different from the old")
          ? "same"
          : message.includes("password")
            ? "weak"
            : "failed";
    redirect(`/auth/update-password?next=${encodeURIComponent(next)}&err=${code}`);
  }

  redirect(next);
}

export default async function UpdatePasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const next = safeNextPath(sp.next);
  const locale = await getLocale();
  const bn = locale === "bn";
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const errors: Record<string, string> = {
    too_short: bn
      ? "নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।"
      : "New password must be at least 8 characters.",
    too_long: bn ? "পাসওয়ার্ডটি অনেক লম্বা।" : "Password is too long.",
    mismatch: bn
      ? "দুটি পাসওয়ার্ড মিলছে না। আবার লিখুন।"
      : "Passwords do not match. Try again.",
    same: bn
      ? "নতুন পাসওয়ার্ড আগের পাসওয়ার্ডের থেকে আলাদা হতে হবে।"
      : "The new password must be different from your old password.",
    weak: bn
      ? "এই পাসওয়ার্ড গ্রহণ করা হয়নি। আরও শক্ত পাসওয়ার্ড দিন।"
      : "This password was not accepted. Choose a stronger password.",
    rate_limit: bn
      ? "অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।"
      : "Too many attempts. Please wait and try again.",
    failed: bn
      ? "পাসওয়ার্ড বদলানো যায়নি। লিংকটির মেয়াদ শেষ হতে পারে; নতুন রিসেট লিংক চান।"
      : "Password could not be updated. The link may have expired; request a new reset link.",
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#080C0B] px-4 py-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-zinc-100">
      <div className="w-full max-w-sm rounded-2xl border border-white/[0.12] bg-[#121915]/95 p-5 shadow-2xl sm:p-7">
        <div className="mb-6 flex items-center gap-2.5 border-b border-white/[0.08] pb-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brass-500 text-lg font-black text-ink-950">
            এ
          </span>
          <span className="text-xl font-bold tracking-tight text-white">এজাক্স</span>
        </div>

        {user ? (
          <form action={updatePassword} className="space-y-4">
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">
                {bn ? "নতুন পাসওয়ার্ড বসান" : "Choose a new password"}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                {bn
                  ? "কমপক্ষে ৮ অক্ষরের নতুন পাসওয়ার্ড দিন। সফল হলে সরাসরি আপনার গন্তব্যে নিয়ে যাওয়া হবে।"
                  : "Use at least 8 characters. After saving, you will continue to your destination."}
              </p>
            </div>
            <input type="hidden" name="next" value={next} />
            <PasswordInput
              name="password"
              locale={locale}
              fieldLabel={bn ? "নতুন পাসওয়ার্ড" : "new password"}
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              placeholder={bn ? "নতুন পাসওয়ার্ড" : "New password"}
              className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white placeholder:text-zinc-600 focus:border-brass-500 focus:outline-none"
            />
            <PasswordInput
              name="confirmation"
              locale={locale}
              fieldLabel={bn ? "নিশ্চিতকরণ পাসওয়ার্ড" : "confirmation password"}
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              placeholder={bn ? "নতুন পাসওয়ার্ড আবার লিখুন" : "Confirm new password"}
              className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white placeholder:text-zinc-600 focus:border-brass-500 focus:outline-none"
            />
            {sp.err && errors[sp.err] ? (
              <p className="text-xs text-rose-400">{errors[sp.err]}</p>
            ) : null}
            <button
              type="submit"
              className="min-h-11 w-full cursor-pointer rounded-xl metallic-brass-btn text-xs font-bold text-ink-950 shadow-md transition hover:scale-[1.01]"
            >
              {bn ? "পাসওয়ার্ড বদলে প্রবেশ করুন →" : "Update password & continue →"}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <h1 className="text-lg font-bold tracking-tight text-white">
              {bn ? "রিসেট লিংকের মেয়াদ শেষ" : "Reset link expired"}
            </h1>
            <p className="text-xs leading-relaxed text-zinc-400">
              {bn
                ? "এই লিংক দিয়ে এখন পাসওয়ার্ড বদলানো যাচ্ছে না। নতুন রিসেট লিংক চান।"
                : "This link can no longer update your password. Request a new reset link."}
            </p>
            <a
              href={`/login?mode=reset&next=${encodeURIComponent(next)}`}
              className="flex min-h-11 items-center justify-center rounded-xl metallic-brass-btn text-xs font-bold text-ink-950"
            >
              {bn ? "নতুন রিসেট লিংক চান" : "Request a new reset link"}
            </a>
          </div>
        )}
      </div>
    </main>
  );
}
