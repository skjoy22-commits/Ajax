import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getLocale, getDict, t, type Dict } from "@/lib/i18n";
import { BUSINESS_TEMPLATES } from "@/lib/business-templates";
import { provisionMerchantForUser } from "@/lib/merchant-provision";
import { authOriginFromHeaders, safeNextPath } from "@/lib/auth-redirect";
import { headers } from "next/headers";

function humanAuthError(dict: Dict, message: string): string {
  const m = (message || "").toLowerCase();
  if (m.includes("rate limit") || m.includes("too many") || m.includes("429"))
    return t(dict, "login.errRateLimit");
  if (m.includes("invalid") && m.includes("email")) return t(dict, "login.errEmail");
  if (m.includes("confirm") && m.includes("email")) return t(dict, "login.errConfirm");
  return t(dict, "login.errEmail");
}

function safeNext(value: FormDataEntryValue | null): string {
  return safeNextPath(value);
}

async function requestOtp(formData: FormData) {
  "use server";
  const email = String(formData.get("email") || "").trim().toLowerCase().slice(0, 320);
  const next = safeNext(formData.get("next"));
  if (!email || !email.includes("@")) {
    redirect(`/login?err=email&next=${encodeURIComponent(next)}`);
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({ email });
  if (error) {
    const dict = getDict(await getLocale());
    redirect(
      `/login?err=${encodeURIComponent(humanAuthError(dict, error.message))}&next=${encodeURIComponent(next)}`
    );
  }
  redirect(
    `/login?step=verify&email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`
  );
}

async function requestPasswordReset(formData: FormData) {
  "use server";
  const email = String(formData.get("reset-email") || "").trim().toLowerCase().slice(0, 320);
  const next = safeNext(formData.get("next"));
  if (!email || !email.includes("@")) {
    redirect(`/login?mode=reset&err=email&next=${encodeURIComponent(next)}`);
  }

  const origin = authOriginFromHeaders(await headers());
  const redirectTo = `${origin}/auth/callback?type=recovery&next=${encodeURIComponent(next)}`;
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });

  if (error) {
    const message = error.message.toLowerCase();
    if (message.includes("rate limit") || message.includes("too many") || message.includes("429")) {
      const dict = getDict(await getLocale());
      redirect(
        `/login?mode=reset&err=${encodeURIComponent(t(dict, "login.errRateLimit"))}&next=${encodeURIComponent(next)}`
      );
    }
    // Generic response: do not reveal whether the email is registered.
  }

  redirect(`/login?mode=reset&msg=reset-sent&next=${encodeURIComponent(next)}`);
}

async function verifyOtp(formData: FormData) {
  "use server";
  const email = String(formData.get("email") || "").trim().toLowerCase().slice(0, 320);
  const token = String(formData.get("token") || "").replace(/\s+/g, "").trim();
  const next = safeNext(formData.get("next"));
  const supabase = await createClient();
  let verifyRes = await supabase.auth.verifyOtp({
    email,
    token,
    type: "email",
  });
  if (verifyRes.error) {
    verifyRes = await supabase.auth.verifyOtp({
      email,
      token,
      type: "magiclink",
    });
  }
  if (verifyRes.error) {
    const dict = getDict(await getLocale());
    redirect(`/login?step=verify&email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}&err=${encodeURIComponent(humanAuthError(dict, verifyRes.error.message))}`);
  }
  redirect(next);
}

async function signInWithPw(formData: FormData) {
  "use server";
  const email = String(formData.get("pw-email") || "").trim().toLowerCase();
  const password = String(formData.get("pw-password") || "");
  const next = safeNext(formData.get("next"));
  if (!email || !password) {
    const dict = getDict(await getLocale());
    redirect(`/login?err=${encodeURIComponent(t(dict, "login.errEmail"))}&next=${encodeURIComponent(next)}`);
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const dict = getDict(await getLocale());
    redirect(`/login?err=${encodeURIComponent(humanAuthError(dict, error.message))}&next=${encodeURIComponent(next)}`);
  }
  redirect(next);
}

async function signUpWithPw(formData: FormData) {
  "use server";
  const businessName = String(formData.get("signup-name") || "").trim().slice(0, 160);
  const businessType = String(formData.get("signup-business-type") || "general_service").trim().slice(0, 80);
  const email = String(formData.get("signup-email") || "").trim().toLowerCase();
  const password = String(formData.get("signup-password") || "");
  const next = safeNext(formData.get("next"));

  if (!businessName || !email || !email.includes("@") || password.length < 6) {
    redirect(
      `/login?mode=signup&next=${encodeURIComponent(next)}&err=${encodeURIComponent(
        "Please enter your business name, valid email, and password (min 6 chars)."
      )}`
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        business_name: businessName,
        business_type: businessType,
      },
    },
  });

  if (error) {
    const dict = getDict(await getLocale());
    redirect(
      `/login?mode=signup&next=${encodeURIComponent(next)}&err=${encodeURIComponent(humanAuthError(dict, error.message))}`
    );
  }

  // Supabase returns identities: [] when the email is already registered (and sends no email)
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    const locale = await getLocale();
    const msg =
      locale === "bn"
        ? "এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট খোলা আছে। অনুগ্রহ করে লগইন করুন।"
        : "This email is already registered. Please log in instead.";
    redirect(`/login?next=${encodeURIComponent(next)}&err=${encodeURIComponent(msg)}`);
  }

  if (data.session) {
    // Enforce email verification: do not allow instant entry without verifying code
    await supabase.auth.signOut();
  }

  redirect(
    `/login?mode=signup&step=verify&email=${encodeURIComponent(email)}&name=${encodeURIComponent(
      businessName
    )}&btype=${encodeURIComponent(businessType)}&next=${encodeURIComponent(next)}`
  );
}

async function verifySignupOtp(formData: FormData) {
  "use server";
  const email = String(formData.get("email") || "").trim().toLowerCase().slice(0, 320);
  const token = String(formData.get("token") || "").replace(/\s+/g, "").trim();
  const businessName = String(formData.get("name") || "").trim().slice(0, 160);
  const businessType = String(formData.get("btype") || "general_service").trim().slice(0, 80);
  const next = safeNext(formData.get("next"));

  if (!email || !token) {
    redirect(`/login?mode=signup&step=verify&email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}&err=Invalid+code`);
  }

  const supabase = await createClient();
  let verifyRes = await supabase.auth.verifyOtp({
    email,
    token,
    type: "signup",
  });

  if (verifyRes.error) {
    verifyRes = await supabase.auth.verifyOtp({
      email,
      token,
      type: "email",
    });
  }

  if (verifyRes.error || !verifyRes.data.user?.email) {
    const dict = getDict(await getLocale());
    const msg = humanAuthError(dict, verifyRes.error?.message || "Invalid verification code");
    redirect(
      `/login?mode=signup&step=verify&email=${encodeURIComponent(email)}&name=${encodeURIComponent(
        businessName
      )}&btype=${encodeURIComponent(businessType)}&next=${encodeURIComponent(next)}&err=${encodeURIComponent(msg)}`
    );
  }

  const metaName = verifyRes.data.user.user_metadata?.business_name;
  const metaType = verifyRes.data.user.user_metadata?.business_type;

  await provisionMerchantForUser(supabase, {
    ownerEmail: verifyRes.data.user.email,
    businessName: businessName || (typeof metaName === "string" ? metaName : "My Business"),
    businessType: businessType || (typeof metaType === "string" ? metaType : "general_service"),
  });

  redirect(next);
}

async function resendSignupOtp(formData: FormData) {
  "use server";
  const email = String(formData.get("email") || "").trim().toLowerCase().slice(0, 320);
  const businessName = String(formData.get("name") || "").trim().slice(0, 160);
  const businessType = String(formData.get("btype") || "general_service").trim().slice(0, 80);
  const next = safeNext(formData.get("next"));
  if (!email) redirect(`/login?mode=signup&next=${encodeURIComponent(next)}`);

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
  });

  if (error) {
    const dict = getDict(await getLocale());
    redirect(
      `/login?mode=signup&step=verify&email=${encodeURIComponent(email)}&name=${encodeURIComponent(
        businessName
      )}&btype=${encodeURIComponent(businessType)}&next=${encodeURIComponent(next)}&err=${encodeURIComponent(
        humanAuthError(dict, error.message)
      )}`
    );
  }

  redirect(
    `/login?mode=signup&step=verify&email=${encodeURIComponent(email)}&name=${encodeURIComponent(
      businessName
    )}&btype=${encodeURIComponent(businessType)}&next=${encodeURIComponent(next)}&msg=resent`
  );
}

export const instant = false;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    step?: string;
    email?: string;
    err?: string;
    next?: string;
    mode?: string;
    msg?: string;
    name?: string;
    btype?: string;
  }>;
}) {
  const sp = await searchParams;
  const locale = await getLocale();
  const dict = getDict(locale);
  const isSignup = sp.mode === "signup";
  const isReset = sp.mode === "reset";
  const nextPath = safeNextPath(sp.next);
  const verifyingSignup = isSignup && sp.step === "verify" && sp.email;
  const verifying = !isSignup && !isReset && sp.step === "verify" && sp.email;
  const err = sp.err
    ? sp.err === "email"
      ? t(dict, "login.errEmail")
      : sp.err
    : null;

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#080C0B] px-4 text-zinc-100 selection:bg-brass-500/30 selection:text-brass-300">
      <div className="w-full max-w-sm rounded-2xl border border-white/[0.12] bg-[#121915]/95 p-7 shadow-2xl backdrop-blur-2xl">
        <div className="mb-6 flex items-center justify-between border-b border-white/[0.08] pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brass-500 text-lg font-black text-ink-950 shadow-sm shadow-brass-500/20">
              এ
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-bold tracking-tight text-white">এজাক্স</span>
              <span className="text-[10px] font-bold text-brass-400 uppercase tracking-widest">PRO</span>
            </div>
          </div>
          <span className="text-[11px] font-medium text-zinc-500">Secure Access</span>
        </div>

        {/* Mode Switcher: Log in | Sign up */}
        {!verifying && !verifyingSignup && !isReset && (
          <div className="mb-5 grid grid-cols-2 rounded-xl bg-[#080C0B] p-1 border border-white/[0.08] text-xs font-semibold">
            <a
              href={`/login?next=${encodeURIComponent(nextPath)}`}
              className={`rounded-lg py-2 text-center transition ${
                !isSignup ? "bg-brass-500 text-ink-950 font-bold shadow-xs" : "text-zinc-400 hover:text-white"
              }`}
            >
              {locale === "bn" ? "লগইন" : "Log in"}
            </a>
            <a
              href={`/login?mode=signup&next=${encodeURIComponent(nextPath)}`}
              className={`rounded-lg py-2 text-center transition ${
                isSignup ? "bg-brass-500 text-ink-950 font-bold shadow-xs" : "text-zinc-400 hover:text-white"
              }`}
            >
              {locale === "bn" ? "সাইন আপ" : "Sign up"}
            </a>
          </div>
        )}

        {verifyingSignup ? (
          <div className="space-y-4">
            <form action={verifySignupOtp} className="space-y-4">
              <h1 className="text-lg font-bold text-white tracking-tight">
                {locale === "bn" ? "ইমেইল ভেরিফিকেশন কোড দিন" : "Enter Email Verification Code"}
              </h1>
              <p className="text-xs text-zinc-400 leading-relaxed">
                <span className="text-white font-semibold">{sp.email}</span>{" "}
                {locale === "bn"
                  ? "ঠিকানায় একটি ভেরিফিকেশন কোড পাঠানো হয়েছে। কোডটি ছাড়া সাইন আপ সম্পন্ন হবে না।"
                  : "has been sent a verification code. Enter it below to complete sign up."}
              </p>
              {sp.msg === "resent" && (
                <p className="text-xs text-emerald-400">
                  {locale === "bn" ? "নতুন কোড পাঠানো হয়েছে।" : "New verification code sent."}
                </p>
              )}
              <input type="hidden" name="email" value={sp.email} />
              <input type="hidden" name="name" value={sp.name || ""} />
              <input type="hidden" name="btype" value={sp.btype || "general_service"} />
              <input type="hidden" name="next" value={nextPath} />
              <input
                name="token"
                inputMode="numeric"
                pattern="[0-9\s]*"
                maxLength={12}
                required
                placeholder="Verification code"
                className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-center text-lg font-mono tracking-widest text-white focus:outline-none focus:border-brass-500"
              />
              {err ? <p className="text-xs text-rose-400">{err}</p> : null}
              <button
                type="submit"
                className="min-h-11 w-full cursor-pointer rounded-xl metallic-brass-btn text-xs font-bold text-ink-950 shadow-md transition hover:scale-[1.01]"
              >
                {locale === "bn" ? "কোড যাচাই করে সাইন আপ সম্পন্ন করুন →" : "Verify Code & Complete Sign Up →"}
              </button>
            </form>
            <form action={resendSignupOtp}>
              <input type="hidden" name="email" value={sp.email} />
              <input type="hidden" name="name" value={sp.name || ""} />
              <input type="hidden" name="btype" value={sp.btype || "general_service"} />
              <input type="hidden" name="next" value={nextPath} />
              <button
                type="submit"
                className="w-full cursor-pointer text-center text-[11px] font-medium text-zinc-400 hover:text-brass-400 transition"
              >
                {locale === "bn" ? "কোড পাননি? আবার পাঠান" : "Didn't receive code? Resend"}
              </button>
            </form>
          </div>
        ) : isReset ? (
          <form action={requestPasswordReset} className="space-y-4">
            <div>
              <h1 className="text-lg font-bold text-white tracking-tight">
                {locale === "bn" ? "পাসওয়ার্ড রিসেট করুন" : "Reset your password"}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                {locale === "bn"
                  ? "আপনার অ্যাকাউন্টের ইমেইল দিন। ওই ইমেইলে অ্যাকাউন্ট থাকলে নতুন পাসওয়ার্ড বসানোর লিংক পাঠানো হবে।"
                  : "Enter your account email. If an account exists, we will send a link to choose a new password."}
              </p>
            </div>
            <input type="hidden" name="next" value={nextPath} />
            <input
              name="reset-email"
              type="email"
              required
              autoComplete="email"
              placeholder={t(dict, "login.emailPh")}
              className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-brass-500"
            />
            {sp.msg === "reset-sent" ? (
              <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-300">
                {locale === "bn"
                  ? "যদি এই ইমেইলে অ্যাকাউন্ট থাকে, পাসওয়ার্ড রিসেটের লিংক পাঠানো হয়েছে। ইনবক্স ও স্প্যাম ফোল্ডার দেখুন।"
                  : "If an account exists for this email, a password reset link has been sent. Check your inbox and spam folder."}
              </p>
            ) : null}
            {err ? <p className="text-xs text-rose-400">{err}</p> : null}
            <button type="submit" className="min-h-11 w-full cursor-pointer rounded-xl metallic-brass-btn text-xs font-bold text-ink-950 shadow-md transition hover:scale-[1.01]">
              {locale === "bn" ? "রিসেট লিংক পাঠান" : "Send reset link"}
            </button>
            <a
              href={`/login?next=${encodeURIComponent(nextPath)}`}
              className="block text-center text-[11px] font-medium text-zinc-400 transition hover:text-brass-400"
            >
              {locale === "bn" ? "← লগইনে ফিরুন" : "← Back to log in"}
            </a>
          </form>
        ) : isSignup ? (
          <form action={signUpWithPw} className="space-y-3.5">
            <div>
              <h1 className="text-lg font-bold text-white tracking-tight">
                {locale === "bn" ? "নতুন অ্যাকাউন্ট খুলুন" : "Create your business account"}
              </h1>
              <p className="mt-1 text-xs text-zinc-400">
                {locale === "bn"
                  ? "আপনার ব্যবসার সার্ভিসের ধরন বাছুন — সবকিছু ওই সার্ভিস অনুযায়ী সেট হয়ে যাবে।"
                  : "Pick your service category — your entire workspace will be tailored to it."}
              </p>
            </div>

            {sp.msg === "confirm" && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
                {locale === "bn"
                  ? "অ্যাকাউন্ট তৈরি হয়েছে! ইমেইল কনফার্ম করে লগইন করুন।"
                  : "Account created! Please check your email to confirm, then log in."}
              </div>
            )}

            <input type="hidden" name="next" value={nextPath} />

            <div>
              <label htmlFor="signup-name" className="text-[11px] font-semibold text-zinc-300 block mb-1">
                {locale === "bn" ? "ব্যবসা / প্রতিষ্ঠানের নাম" : "Business / Store Name"}
              </label>
              <input
                id="signup-name"
                name="signup-name"
                required
                placeholder={locale === "bn" ? "যেমন: ঢাকা ডেন্টাল কেয়ার" : "e.g. Dhaka Dental Care"}
                className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-brass-500"
              />
            </div>

            <div>
              <label htmlFor="signup-business-type" className="text-[11px] font-semibold text-zinc-300 block mb-1">
                {locale === "bn" ? "আপনার সার্ভিসের ক্যাটাগরি" : "Select Your Service Category"}
              </label>
              <select
                id="signup-business-type"
                name="signup-business-type"
                required
                defaultValue="beauty_parlour"
                className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white focus:outline-none focus:border-brass-500"
              >
                {BUSINESS_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {locale === "bn" ? `${tpl.name.bn} (${tpl.name.en})` : tpl.name.en}
                  </option>
                ))}
                <option value="general_service">
                  {locale === "bn" ? "অন্যান্য সার্ভিস ব্যবসা" : "Other Service Business"}
                </option>
              </select>
            </div>

            <div>
              <label htmlFor="signup-email" className="text-[11px] font-semibold text-zinc-300 block mb-1">
                {locale === "bn" ? "ইমেইল" : "Email"}
              </label>
              <input
                id="signup-email"
                name="signup-email"
                type="email"
                required
                placeholder="you@business.com"
                className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-brass-500"
              />
            </div>

            <div>
              <label htmlFor="signup-password" className="text-[11px] font-semibold text-zinc-300 block mb-1">
                {locale === "bn" ? "পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)" : "Password (min 6 characters)"}
              </label>
              <input
                id="signup-password"
                name="signup-password"
                type="password"
                minLength={6}
                required
                placeholder="••••••••"
                className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-brass-500"
              />
            </div>

            {err ? <p className="text-xs text-rose-400">{err}</p> : null}

            <button
              type="submit"
              className="min-h-11 w-full cursor-pointer rounded-xl metallic-brass-btn text-xs font-bold text-ink-950 shadow-md transition hover:scale-[1.01]"
            >
              {locale === "bn" ? "সাইন আপ করে প্রবেশ করুন →" : "Create Account & Enter →"}
            </button>
          </form>
        ) : !verifying ? (
          <form action={requestOtp} className="space-y-4">
            <h1 className="text-lg font-bold text-white tracking-tight">{t(dict, "login.title")}</h1>
            <p className="text-xs text-zinc-400 leading-relaxed">
              {t(dict, "login.otpIntro")}
            </p>
            {sp.msg === "password-reset" ? (
              <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
                {locale === "bn" ? "পাসওয়ার্ড বদলানো হয়েছে। এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।" : "Password updated. Log in with your new password."}
              </p>
            ) : null}
            <input type="hidden" name="next" value={nextPath} />
            <input
              name="email"
              type="email"
              required
              placeholder={t(dict, "login.emailPh")}
              className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-brass-500"
            />
            {err ? <p className="text-xs text-rose-400">{err}</p> : null}
            <button type="submit" className="min-h-11 w-full cursor-pointer rounded-xl metallic-brass-btn text-xs font-bold text-ink-950 shadow-md transition hover:scale-[1.01]">
              {t(dict, "login.sendCode")}
            </button>
          </form>
        ) : (
          <form action={verifyOtp} className="space-y-4">
            <h1 className="text-lg font-bold text-white tracking-tight">{t(dict, "login.verifyTitle")}</h1>
            <p className="text-xs text-zinc-400 leading-relaxed">
              <span className="text-white font-semibold">{sp.email}</span> {t(dict, "login.verifyIntro")}
            </p>
            <input type="hidden" name="email" value={sp.email} />
            <input type="hidden" name="next" value={nextPath} />
            <input
              name="token"
              inputMode="numeric"
              pattern="[0-9\s]*"
              maxLength={12}
              required
              placeholder={t(dict, "login.codePh")}
              className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-center text-lg font-mono tracking-widest text-white focus:outline-none focus:border-brass-500"
            />
            {err ? <p className="text-xs text-rose-400">{err}</p> : null}
            <button className="min-h-11 w-full cursor-pointer rounded-xl metallic-brass-btn text-xs font-bold text-ink-950 shadow-md transition hover:scale-[1.01]">
              {t(dict, "login.verify")}
            </button>
          </form>
        )}
        {verifying ? (
          <form action={requestOtp} className="mt-4">
            <input type="hidden" name="email" value={sp.email} />
            <input type="hidden" name="next" value={nextPath} />
            <button type="submit" className="w-full cursor-pointer text-center text-[11px] font-medium text-zinc-400 transition hover:text-brass-400">
              {locale === "bn" ? "কোড পাননি? আবার পাঠান" : "Didn't receive code? Resend"}
            </button>
          </form>
        ) : null}

        {!verifying && !isReset ? (
          <>
            <div className="my-5 flex items-center gap-3">
              <span className="h-px flex-1 bg-white/[0.08]" />
              <span className="text-[11px] font-medium text-zinc-500">{t(dict, "login.or")}</span>
              <span className="h-px flex-1 bg-white/[0.08]" />
            </div>
            <form action={signInWithPw} className="space-y-3">
              <p className="text-xs font-semibold text-zinc-300">{t(dict, "login.pwTitle")}</p>
              <input type="hidden" name="next" value={nextPath} />
              <input
                name="pw-email"
                type="email"
                required
                placeholder={t(dict, "login.pwEmailPh")}
                className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-brass-500"
              />
              <input
                name="pw-password"
                type="password"
                required
                placeholder={t(dict, "login.pwPasswordPh")}
                className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-brass-500"
              />
              <div className="text-right">
                <a
                  href={`/login?mode=reset&next=${encodeURIComponent(nextPath)}`}
                  className="text-[11px] font-semibold text-brass-400 transition hover:text-brass-300"
                >
                  {locale === "bn" ? "পাসওয়ার্ড ভুলে গেছেন?" : "Forgot password?"}
                </a>
              </div>
              <button type="submit" className="min-h-11 w-full cursor-pointer rounded-xl border border-white/[0.1] bg-white/[0.05] text-xs font-semibold text-zinc-200 hover:text-white hover:bg-white/[0.08] hover:border-brass-500/40 transition">
                {t(dict, "login.pwSubmit")}
              </button>
            </form>
          </>
        ) : null}
      </div>
    </main>
  );
}
