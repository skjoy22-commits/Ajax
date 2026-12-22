import { getLocale, getDict, t } from "@/lib/i18n";
import { safeNextPath } from "@/lib/auth-redirect";
import CallbackClient from "./callback-client";

export default async function AuthCallbackPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; type?: string }>;
}) {
  const sp = await searchParams;
  const locale = await getLocale();
  const dict = getDict(locale);
  const next = safeNextPath(sp.next);
  const isRecovery = sp.type === "recovery";
  const failPath = isRecovery
    ? `/login?mode=reset&next=${encodeURIComponent(next)}&err=${encodeURIComponent(
        locale === "bn"
          ? "রিসেট লিংকটি মেয়াদোত্তীর্ণ বা অবৈধ। নতুন লিংক চান।"
          : "This reset link is expired or invalid. Request a new link."
      )}`
    : `/login?next=${encodeURIComponent(next)}&err=${encodeURIComponent(
        t(dict, "login.callbackFail")
      )}`;

  return (
    <CallbackClient
      loadingText={t(dict, "login.callbackLoading")}
      failUrl={failPath}
      next={next}
      isRecovery={isRecovery}
    />
  );
}
