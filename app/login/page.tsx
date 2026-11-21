import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

async function requestOtp(formData: FormData) {
  "use server";
  const email = String(formData.get("email") || "").trim().toLowerCase();
  if (!email || !email.includes("@")) redirect("/login?err=email");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({ email });
  if (error) redirect(`/login?err=${encodeURIComponent(error.message)}`);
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
  if (error) redirect(`/login?step=verify&email=${encodeURIComponent(email)}&err=${encodeURIComponent(error.message)}`);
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
              {sp.email} — ইনবক্সে ৬-ডিজিটের কোড গেছে।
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
      </div>
    </main>
  );
}
