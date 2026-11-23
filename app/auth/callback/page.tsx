import { getLocale, getDict, t } from "@/lib/i18n";
import CallbackClient from "./callback-client";

// ম্যাজিক-লিংক কলব্যাক পেজ (server) — লোকেল-অনুযায়ী স্ট্রিং ক্লায়েন্টে পাঠায়।
export default async function AuthCallbackPage() {
  const locale = await getLocale();
  const dict = getDict(locale);
  const failUrl = `/login?err=${encodeURIComponent(t(dict, "login.callbackFail"))}`;
  return <CallbackClient loadingText={t(dict, "login.callbackLoading")} failUrl={failUrl} />;
}