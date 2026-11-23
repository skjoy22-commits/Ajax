import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getLocale, getDict, t, type Dict } from "@/lib/i18n";

function humanAuthError(dict: Dict, message: string): string {
  const m = (message || "").toLowerCase();
  if (m.includes("rate limit") || m.includes("too many") || m.includes("429"))
    return t(dict, "login.errRateLimit");
  if (m.includes("invalid") && m.includes("email")) return t(dict, "login.errEmail");
  if (m.includes("confirm") && m.includes("email")) return t(dict, "login.errConfirm");
  return message;
}

async function requestOtp(formData: FormData) {
  "use server";
  const email = String(formData.get("email") || "").trim().toLowerCase();
  if (!email || !email.includes("@")) redirect("/login?err=email");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({ email });
  if (error) {
    const dict = getDict(await getLocale());
    redirect(`/login?err=${encodeURIComponent(humanAuthError(dict, error.message))}`);
  }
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
  if (error) {
    const dict = getDict(await getLocale());
    redirect(`/login?step=verify&email=${encodeURIComponent(email)}&err=${encodeURIComponent(humanAuthError(dict, error.message))}`);
  }
  redirect(next);
}
async function signInWithPw(formData: FormData) {
  "use server";
  const email = String(formData.get("pw-email") || "").trim().toLowerCase();
  const password = String(formData.get("pw-password") || "");
  const next = String(formData.get("next") || "/merchant");
  if (!email || !password) {
    const dict = getDict(await getLocale());
    redirect(`/login?err=${encodeURIComponent(t(dict, "login.errEmail"))}`);
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const dict = getDict(await getLocale());
    redirect(`/login?err=${encodeURIComponent(humanAuthError(dict, error.message))}`);
  }
  redirect(next);
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ step?: string; email?: string; err?: string; next?: string }>;
}) {
  const sp = await searchParams;
  const locale = await getLocale();
  const dict = getDict(locale);
  const verifying = sp.step === "verify" && sp.email;
  const err = sp.err
    ? sp.err === "email"
      ? t(dict, "login.errEmail")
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
            <h1 className="text-xl font-semibold text-ink-900">{t(dict, "login.title")}</h1>
            <p className="text-sm text-ink-800">
              {t(dict, "login.otpIntro")}
            </p>
            <input
              name="email"
              type="email"
              required
              placeholder={t(dict, "login.emailPh")}
              className="min-h-11 w-full rounded-lg border border-line-200 px-3 text-ink-900"
            />
            {err ? <p className="text-sm text-err-500">{err}</p> : null}
            <button type="submit" className="min-h-11 w-full cursor-pointer rounded-xl bg-brass-500 font-medium text-ink-900 hover:bg-brass-400">
              {t(dict, "login.sendCode")}
            </button>
          </form>
        ) : (
          <form action={verifyOtp} className="space-y-4">
            <h1 className="text-xl font-semibold text-ink-900">{t(dict, "login.verifyTitle")}</h1>
            <p className="text-sm text-ink-800">
              {sp.email} {t(dict, "login.verifyIntro")}
            </p>
            <input type="hidden" name="email" value={sp.email} />
            <input type="hidden" name="next" value={sp.next || "/merchant"} />
            <input
              name="token"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              required
              placeholder={t(dict, "login.codePh")}
              className="min-h-11 w-full rounded-lg border border-line-200 px-3 text-center text-lg tracking-widest text-ink-900"
            />
            {err ? <p className="text-sm text-err-500">{err}</p> : null}
            <button className="min-h-11 w-full cursor-pointer rounded-xl bg-brass-500 font-medium text-ink-900 hover:bg-brass-400">
              {t(dict, "login.verify")}
            </button>
          </form>
        )}

        {!verifying ? (
          <>
            <div className="my-5 flex items-center gap-3">
              <span className="h-px flex-1 bg-line-200" />
              <span className="text-xs text-ink-800">{t(dict, "login.or")}</span>
              <span className="h-px flex-1 bg-line-200" />
            </div>
            <form action={signInWithPw} className="space-y-3">
              <p className="text-sm text-ink-800">{t(dict, "login.pwTitle")}</p>
              <input type="hidden" name="next" value={sp.next || "/merchant"} />
              <input
                name="pw-email"
                type="email"
                required
                placeholder={t(dict, "login.pwEmailPh")}
                className="min-h-11 w-full rounded-lg border border-line-200 px-3 text-ink-900"
              />
              <input
                name="pw-password"
                type="password"
                required
                placeholder={t(dict, "login.pwPasswordPh")}
                className="min-h-11 w-full rounded-lg border border-line-200 px-3 text-ink-900"
              />
              <button type="submit" className="min-h-11 w-full cursor-pointer rounded-xl border border-line-200 bg-paper-100 font-medium text-ink-900 hover:bg-paper-50">
                {t(dict, "login.pwSubmit")}
              </button>
            </form>
          </>
        ) : null}
      </div>
    </main>
  );
}
