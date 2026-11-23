import { cookies } from "next/headers";
import en from "@/messages/en.json";
import bn from "@/messages/bn.json";

export type Locale = "en" | "bn";
export const LOCALES: Locale[] = ["en", "bn"];
export type Dict = Record<string, string>;

const dicts: Record<Locale, Dict> = {
  en: en as Dict,
  bn: bn as Dict,
};

/** UI ভাষা: cookie "ajax-locale"; ডিফল্ট en (ইংরেজি-প্রথম নীতি) */
export async function getLocale(): Promise<Locale> {
  const store = await cookies();
  return store.get("ajax-locale")?.value === "bn" ? "bn" : "en";
}

export function getDict(locale: Locale): Dict {
  return dicts[locale];
}

export function t(dict: Dict, key: string): string {
  return dict[key] ?? key;
}

/** toLocaleString/toLocaleTimeString-এর জন্য লোকেল-সচেতন ট্যাগ */
export function intlLocale(locale: Locale): string {
  return locale === "bn" ? "bn-BD" : "en-GB";
}
