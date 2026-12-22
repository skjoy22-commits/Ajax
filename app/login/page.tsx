import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getLocale, getDict, t, type Dict } from "@/lib/i18n";
import { BUSINESS_TEMPLATES } from "@/lib/business-templates";
import { provisionMerchantForUser } from "@/lib/merchant-provision";
import { authOriginFromHeaders, safeNextPath } from "@/lib/auth-redirect";
import {
  classifyAuthError,
  isValidEmailFormat,
  normalizeEmail,
  type AuthErrorCode,
} from "@/lib/auth-errors";
import { headers } from "next/headers";
import { PasswordInput } from "@/components/password-input";
import { industrySelectionValue, isValidIndustrySelection } from "@/lib/vertical";

const ERR_KEYS: Record<AuthErrorCode, string> = {
  invalid_email: "login.errEmail",
  invalid_credentials: "login.errCredentials",
  email_not_confirmed: "login.errConfirm",
  rate_limit: "login.errRateLimit",
  otp_invalid: "login.errOtpInvalid",
  otp_expired: "login.errOtpExpired",
  weak_password: "login.errWeakPassword",
  user_exists: "login.errUserExists",
  password_required: "login.errPasswordRequired",
  reset_expired: "login.errResetExpired",
  reset_browser: "login.errResetBrowser",
  generic: "login.errGeneric",
};

function errText(dict: Dict, err: string): string {
  if (err === "email") return t(dict, "login.errEmail"); // legacy links
  const key = ERR_KEYS[err as AuthErrorCode];
  return key ? t(dict, key) : err; // legacy free-text errors still display
}

function safeNext(value: FormDataEntryValue | null): string {
  return safeNextPath(value);
}

async function requestOtp(formData: FormData) {
  "use server";
  const email = normalizeEmail(formData.get("email"));
  const next = safeNext(formData.get("next"));
  if (!isValidEmailFormat(email)) {
    redirect(
      `/login?err=invalid_email&for=otp&email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`
    );
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({ email });
  if (error) {
    redirect(
      `/login?err=${classifyAuthError(error)}&for=otp&email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`
    );
  }
  redirect(
    `/login?step=verify&email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`
  );
}

async function requestPasswordReset(formData: FormData) {
  "use server";
  const email = normalizeEmail(formData.get("reset-email"));
  const next = safeNext(formData.get("next"));
  if (!isValidEmailFormat(email)) {
    redirect(
      `/login?mode=reset&err=invalid_email&for=reset&email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`
    );
  }

  const origin = authOriginFromHeaders(await headers());
  const redirectTo = `${origin}/auth/callback?type=recovery&next=${encodeURIComponent(next)}`;
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });

  if (error) {
    if (classifyAuthError(error) === "rate_limit") {
      redirect(
        `/login?mode=reset&err=rate_limit&for=reset&email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`
      );
    }
    // Generic response: do not reveal whether the email is registered.
  }

  redirect(
    `/login?mode=reset&msg=reset-sent&email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`
  );
}

async function verifyOtp(formData: FormData) {
  "use server";
  const email = normalizeEmail(formData.get("email"));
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
    redirect(
      `/login?step=verify&email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}&err=${classifyAuthError(verifyRes.error)}&for=verify`
    );
  }
  redirect(next);
}

async function signInWithPw(formData: FormData) {
  "use server";
  const email = normalizeEmail(formData.get("pw-email"));
  const password = String(formData.get("pw-password") || "");
  const next = safeNext(formData.get("next"));
  if (!isValidEmailFormat(email)) {
    redirect(
      `/login?err=invalid_email&for=password&email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`
    );
  }
  if (!password) {
    redirect(
      `/login?err=password_required&for=password&email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`
    );
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    redirect(
      `/login?err=${classifyAuthError(error)}&for=password&email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`
    );
  }
  redirect(next);
}

async function signUpWithPw(formData: FormData) {
  "use server";
  const businessName = String(formData.get("signup-name") || "").trim().slice(0, 160);
  const businessType = industrySelectionValue(String(formData.get("signup-business-type") || ""), String(formData.get("signup-custom-industry") || ""));
  const email = normalizeEmail(formData.get("signup-email"));
  const password = String(formData.get("signup-password") || "");
  const next = safeNext(formData.get("next"));

  const keep = `mode=signup&for=signup&email=${encodeURIComponent(email)}&name=${encodeURIComponent(businessName)}&btype=${encodeURIComponent(businessType)}&next=${encodeURIComponent(next)}`;
  if (!businessName || !isValidIndustrySelection(businessType)) redirect(`/login?${keep}&err=generic`);
  if (!isValidEmailFormat(email)) redirect(`/login?${keep}&err=invalid_email`);
  if (password.length < 6) redirect(`/login?${keep}&err=weak_password`);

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
    redirect(`/login?${keep}&err=${classifyAuthError(error)}`);
  }

  // Supabase returns identities: [] when the email is already registered (and sends no email)
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    redirect(
      `/login?err=user_exists&for=password&email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`
    );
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
  const email = normalizeEmail(formData.get("email"));
  const token = String(formData.get("token") || "").replace(/\s+/g, "").trim();
  const businessName = String(formData.get("name") || "").trim().slice(0, 160);
  const businessType = String(formData.get("btype") || "").trim().slice(0, 80);
  const next = safeNext(formData.get("next"));

  if (!email || !token) {
    redirect(`/login?mode=signup&step=verify&email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}&err=otp_invalid&for=signup-verify`);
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
    const code = verifyRes.error ? classifyAuthError(verifyRes.error) : "otp_invalid";
    redirect(
      `/login?mode=signup&step=verify&email=${encodeURIComponent(email)}&name=${encodeURIComponent(
        businessName
      )}&btype=${encodeURIComponent(businessType)}&next=${encodeURIComponent(next)}&err=${code}&for=signup-verify`
    );
  }

  const metaName = verifyRes.data.user.user_metadata?.business_name;
  const metaType = verifyRes.data.user.user_metadata?.business_type;

  const signupIndustry = isValidIndustrySelection(businessType)
    ? businessType
    : typeof metaType === "string" && isValidIndustrySelection(metaType)
      ? metaType
      : "";
  if (!signupIndustry) redirect("/onboarding");
  await provisionMerchantForUser(supabase, {
    ownerEmail: verifyRes.data.user.email,
    businessName: businessName || (typeof metaName === "string" ? metaName : "My Business"),
    businessType: signupIndustry,
  });

  redirect(next);
}

async function resendSignupOtp(formData: FormData) {
  "use server";
  const email = normalizeEmail(formData.get("email"));
  const businessName = String(formData.get("name") || "").trim().slice(0, 160);
  const businessType = String(formData.get("btype") || "").trim().slice(0, 80);
  const next = safeNext(formData.get("next"));
  if (!email) redirect(`/login?mode=signup&next=${encodeURIComponent(next)}`);

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
  });

  if (error) {
    redirect(
      `/login?mode=signup&step=verify&email=${encodeURIComponent(email)}&name=${encodeURIComponent(
        businessName
      )}&btype=${encodeURIComponent(businessType)}&next=${encodeURIComponent(next)}&err=${classifyAuthError(error)}&for=signup-verify`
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
    for?: string;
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
  const err = sp.err ? errText(dict, sp.err) : null;
  const errFor =
    sp.for ||
    (isReset ? "reset" : verifyingSignup ? "signup-verify" : isSignup ? "signup" : verifying ? "verify" : "otp");
  const showErr = (section: string) =>
    err && errFor === section ? (
      <p role="alert" className="text-xs text-rose-400">
        {err}
      </p>
    ) : null;
  const keptEmail = normalizeEmail(sp.email);
  const keptBtype = BUSINESS_TEMPLATES.some((tpl) => tpl.id === sp.btype) || sp.btype === "general_service"
    ? sp.btype
    : "";
  const keptCustomIndustry = sp.btype?.startsWith("custom:") ? sp.btype.slice(7) : "";

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#080C0B] px-4 py-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-zinc-100 selection:bg-brass-500/30 selection:text-brass-300">
      <div className="w-full max-w-sm rounded-2xl border border-white/[0.12] bg-[#121915]/95 p-5 sm:p-7 shadow-2xl backdrop-blur-2xl">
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
              href={`/login?next=${encodeURIComponent(nextPath)}${keptEmail ? `&email=${encodeURIComponent(keptEmail)}` : ""}`}
              className={`rounded-lg py-2 text-center transition ${
                !isSignup ? "bg-brass-500 text-ink-950 font-bold shadow-xs" : "text-zinc-400 hover:text-white"
              }`}
            >
              {locale === "bn" ? "লগইন" : "Log in"}
            </a>
            <a
              href={`/login?mode=signup&next=${encodeURIComponent(nextPath)}${keptEmail ? `&email=${encodeURIComponent(keptEmail)}` : ""}`}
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
              <input type="hidden" name="btype" value={sp.btype || ""} />
              <input type="hidden" name="next" value={nextPath} />
              <input
                name="token"
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9\s]*"
                maxLength={12}
                required
                placeholder="Verification code"
                className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-center text-lg font-mono tracking-widest text-white focus:outline-none focus:border-brass-500"
              />
              {showErr("signup-verify")}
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
              <input type="hidden" name="btype" value={sp.btype || ""} />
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
              defaultValue={keptEmail}
              placeholder={t(dict, "login.emailPh")}
              className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-brass-500"
            />
            {sp.msg === "reset-sent" ? (
              <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-300">
                {locale === "bn"
                  ? "যদি এই ইমেইলে অ্যাকাউন্ট থাকে, পাসওয়ার্ড রিসেটের লিংক পাঠানো হয়েছে। ইনবক্স ও স্প্যাম ফোল্ডার দেখুন, সবশেষ ইমেইলের লিংকটিই খুলুন (১ ঘণ্টা পর্যন্ত কার্যকর, যেকোনো ব্রাউজারে খোলা যায়)।"
                  : "If an account exists for this email, a password reset link has been sent. Check your inbox and spam folder, and open the link from the latest email (valid for 1 hour, works in any browser)."}
              </p>
            ) : null}
            {showErr("reset")}
            <button type="submit" className="min-h-11 w-full cursor-pointer rounded-xl metallic-brass-btn text-xs font-bold text-ink-950 shadow-md transition hover:scale-[1.01]">
              {sp.msg === "reset-sent"
                ? locale === "bn"
                  ? "নতুন রিসেট লিংক পাঠান"
                  : "Send a new reset link"
                : locale === "bn"
                  ? "রিসেট লিংক পাঠান"
                  : "Send reset link"}
            </button>
            <a
              href={`/login?next=${encodeURIComponent(nextPath)}${keptEmail ? `&email=${encodeURIComponent(keptEmail)}` : ""}`}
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
                autoComplete="organization"
                defaultValue={sp.name || ""}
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
                defaultValue={keptBtype}
                className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white focus:outline-none focus:border-brass-500"
              >
                <option value="" disabled>{locale === "bn" ? "ইন্ডাস্ট্রি নির্বাচন করুন" : "Select industry"}</option>
                {BUSINESS_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {locale === "bn" ? `${tpl.name.bn} (${tpl.name.en})` : tpl.name.en}
                  </option>
                ))}
                <option value="general_service">
                  {locale === "bn" ? "অন্যান্য (নিচে প্রকৃত নাম লিখুন)" : "Other (write the actual name below)"}
                </option>
              </select>
              <label htmlFor="signup-custom-industry" className="mt-2 block text-[11px] font-semibold text-zinc-300">
                {locale === "bn" ? "অন্যান্য হলে প্রকৃত ইন্ডাস্ট্রির নাম" : "If Other, write the actual industry name"}
              </label>
              <input
                id="signup-custom-industry"
                name="signup-custom-industry"
                defaultValue={keptCustomIndustry}
                maxLength={72}
                placeholder={locale === "bn" ? "যেমন: হোম টিউশন সার্ভিস" : "e.g. Home Tuition Service"}
                className="mt-1 min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-brass-500"
              />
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
                autoComplete="email"
                defaultValue={keptEmail}
                placeholder="you@business.com"
                className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-brass-500"
              />
            </div>

            <div>
              <label htmlFor="signup-password" className="text-[11px] font-semibold text-zinc-300 block mb-1">
                {locale === "bn" ? "পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)" : "Password (min 6 characters)"}
              </label>
              <PasswordInput
                id="signup-password"
                name="signup-password"
                locale={locale}
                minLength={6}
                required
                autoComplete="new-password"
                placeholder="••••••••"
                className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-brass-500"
              />
            </div>

            {showErr("signup")}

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
              autoComplete="email"
              defaultValue={keptEmail}
              placeholder={t(dict, "login.emailPh")}
              className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-brass-500"
            />
            {showErr("otp")}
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
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9\s]*"
              maxLength={12}
              required
              placeholder={t(dict, "login.codePh")}
              className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-center text-lg font-mono tracking-widest text-white focus:outline-none focus:border-brass-500"
            />
            {showErr("verify")}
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
                autoComplete="email"
                defaultValue={keptEmail}
                placeholder={t(dict, "login.pwEmailPh")}
                className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-brass-500"
              />
              <PasswordInput
                name="pw-password"
                locale={locale}
                required
                autoComplete="current-password"
                placeholder={t(dict, "login.pwPasswordPh")}
                className="min-h-11 w-full rounded-xl border border-white/[0.12] bg-[#080C0B] px-3.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-brass-500"
              />
              {showErr("password")}
              <div className="text-right">
                <a
                  href={`/login?mode=reset&next=${encodeURIComponent(nextPath)}${keptEmail ? `&email=${encodeURIComponent(keptEmail)}` : ""}`}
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
