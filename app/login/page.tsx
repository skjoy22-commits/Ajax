import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

function humanAuthError(message: string): string {
  const m = (message || "").toLowerCase();
  if (m.includes("rate limit") || m.includes("too many") || m.includes("429"))
    return "অনেকবার চেষ্টা হয়েছে — প্রায় ১ ঘণ্টা পর আবার কোড পাঠান (অথবা নিচের পাসওয়ার্ড পথ ব্যবহার করুন)।";
  if (m.includes("invalid") && m.includes("email")) return "সঠিক ইমেইল দিন।";
  if (m.includes("confirm") && m.includes("email")) return "আগে ইমেইল কনফার্ম করুন — ইনবক্সে লিংক/কোড দেখুন।";
  return message;
}

async function requestOtp(formData: FormData) {
  "use server";
  const email = String(formData.get("email") || "").trim().toLowerCase();
  if (!email || !email.includes("@")) redirect("/login?err=email");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({ email });
  if (error) redirect(`/login?err=${encodeURIComponent(humanAuthError(error.message))}`);
  redirect(`/login?step=verify&email=${encodeURIComponent(email)}`);
}

async function verifyOtp(formData: FormData) {
  "use server";
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const token = String(formData.get("token") || "").trim();
  const next = String(formData.get("next") || "/merchant");
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    email,
    token,
    type: "email",
  });
  if (error) redirect(`/login?step=verify&email=${encodeURIComponent(email)}&err=${encodeURIComponent(humanAuthError(error.message))}`);
  redirect(next);
}
async function signInWithPw(formData: FormData) {
  "use server";
  const email = String(formData.get("pw-email") || "").trim().toLowerCase();
  const password = String(formData.get("pw-password") || "");
  const next = String(formData.get("next") || "/merchant");
  if (!email || !password) redirect("/login?err=" + encodeURIComponent("ইমেইল ও পাসওয়ার্ড দিন।"));
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect(`/login?err=${encodeURIComponent(humanAuthError(error.message))}`);
  redirect(next);
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ step?: string; email?: string; err?: string; next?: string }>;
}) {
  const sp = await searchParams;
  const verifying = sp.step === "verify" && sp.email;
  const err = sp.err
    ? sp.err === "email"
      ? "সঠিক ইমেইল দিন।"
      : sp.err
    : null;

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-line-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brass-500 text-lg font-bold text-ink-900">
            এ
          </span>
          <span className="text-lg font-semibold text-ink-900">এজাক্স</span>
        </div>

        {!verifying ? (
          <form action={requestOtp} className="space-y-4">
            <h1 className="text-xl font-semibold text-ink-900">লগইন</h1>
            <p className="text-sm text-ink-800">
              ইমেইল দিন — ৬-ডিজিটের কোড পাঠাব।
            </p>
            <input
              name="email"
              type="email"
              required
              placeholder="you@example.com"
              className="min-h-11 w-full rounded-lg border border-line-200 px-3 text-ink-900"
            />
            {err ? <p className="text-sm text-err-500">{err}</p> : null}
            <button className="min-h-11 w-full cursor-pointer rounded-xl bg-brass-500 font-medium text-ink-900 hover:bg-brass-400">
              কোড পাঠান
            </button>
          </form>
        ) : (
          <form action={verifyOtp} className="space-y-4">
            <h1 className="text-xl font-semibold text-ink-900">কোড দিন</h1>
            <p className="text-sm text-ink-800">
              {sp.email} — ইনবক্সে ৬-ডিজিটের কোড গেছে। ইমেইলে লিংকও থাকে — লিংকে ক্লিক করলেও ঢোকা যায়।
            </p>
            <input type="hidden" name="email" value={sp.email} />
            <input type="hidden" name="next" value={sp.next || "/merchant"} />
            <input
              name="token"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              required
              placeholder="৬-ডিজিট কোড"
              className="min-h-11 w-full rounded-lg border border-line-200 px-3 text-center text-lg tracking-widest text-ink-900"
            />
            {err ? <p className="text-sm text-err-500">{err}</p> : null}
            <button className="min-h-11 w-full cursor-pointer rounded-xl bg-brass-500 font-medium text-ink-900 hover:bg-brass-400">
              যাচাই করুন
            </button>
          </form>
        )}

        {!verifying ? (
          <>
            <div className="my-5 flex items-center gap-3">
              <span className="h-px flex-1 bg-line-200" />
              <span className="text-xs text-ink-800">অথবা</span>
              <span className="h-px flex-1 bg-line-200" />
            </div>
            <form action={signInWithPw} className="space-y-3">
              <p className="text-sm text-ink-800">পাসওয়ার্ড দিয়ে ঢুকুন</p>
              <input type="hidden" name="next" value={sp.next || "/merchant"} />
              <input
                name="pw-email"
                type="email"
                required
                placeholder="you@example.com"
                className="min-h-11 w-full rounded-lg border border-line-200 px-3 text-ink-900"
              />
              <input
                name="pw-password"
                type="password"
                required
                placeholder="পাসওয়ার্ড"
                className="min-h-11 w-full rounded-lg border border-line-200 px-3 text-ink-900"
              />
              <button className="min-h-11 w-full cursor-pointer rounded-xl border border-line-200 bg-paper-100 font-medium text-ink-900 hover:bg-paper-50">
                পাসওয়ার্ড দিয়ে লগইন
              </button>
            </form>
          </>
        ) : null}
      </div>
    </main>
  );
}
