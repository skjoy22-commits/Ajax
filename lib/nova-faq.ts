import { createClient } from "@/lib/supabase/server";
import type { Locale } from "./i18n";
import { VERTICAL_PROFILES } from "./vertical";

export type NovaFaqRow = {
  id: string;
  merchant_id: string;
  question: string;
  answer: string;
  enabled: boolean;
  created_at: string;
  updated_at: string;
};

export type PublicFaq = { question: string; answer: string };

export interface FaqDefault {
  en: string;
  bn: string;
}

// ডাকিওর ৭ ক্যানোনিক্যাল প্রশ্ন (Screenshot_100/101 হুবহু)
export const DEFAULT_QUESTIONS: FaqDefault[] = [
  { en: "How do I reschedule my booking?", bn: "আমি কীভাবে আমার বুকিং পুনঃনির্ধারণ করব?" },
  { en: "What is your refund policy?", bn: "আপনার রিফান্ড নীতি কী?" },
  { en: "Can I change the time of my appointment?", bn: "আমি কি আমার অ্যাপয়েন্টমেন্টের সময় পরিবর্তন করতে পারি?" },
  { en: "What are your operating hours?", bn: "আপনার কার্যক্ষেত্রের সময় কী?" },
  { en: "How do I pay for my booking?", bn: "আমি কীভাবে আমার বুকিংয়ের অর্থ প্রদান করব?" },
  { en: "How many people can attend?", bn: "কতজন উপস্থিত থাকতে পারবে?" },
  { en: "Where is your location?", bn: "আপনার অবস্থান কোথায়?" },
];

/** মার্চেন্টের ইন্ডাস্ট্রি অনুযায়ী মোট ডিফল্ট প্রশ্ন (generic + vertical seeds) */
export function allDefaultQuestions(businessType?: string | null): FaqDefault[] {
  const key = (businessType || "general_service").trim();
  const profile = VERTICAL_PROFILES[key] ?? VERTICAL_PROFILES.general_service;
  return [...DEFAULT_QUESTIONS, ...profile.faqSeeds.map((f) => ({ en: f.en, bn: f.bn }))];
}

/** ডিফল্ট প্রশ্নের বর্তমান-ভাষার টেক্সট */
export function defaultQuestions(locale: Locale, businessType?: string | null): string[] {
  return allDefaultQuestions(businessType).map((q) => (locale === "bn" ? q.bn : q.en));
}

/** প্রস্তাব: যে ডিফল্টগুলো এখনো কোনো ভাষায় সারি হয়ে যোগ হয়নি */
export function pendingSuggestions(
  locale: Locale,
  existing: { question: string }[],
  businessType?: string | null
): string[] {
  const have = new Set(existing.map((r) => r.question.trim().toLowerCase()));
  return allDefaultQuestions(businessType)
    .filter((q) => !have.has(q.en.toLowerCase()) && !have.has(q.bn.toLowerCase()))
    .map((q) => (locale === "bn" ? q.bn : q.en));
}

/** মার্চেন্টের জন্য ডিফল্ট + ইন্ডাস্ট্রি-ভিত্তিক প্রশ্ন ঢোকায় (idempotent; কোনো ভাষায় থাকলে skipping) */
export async function seedDefaultFaqs(
  merchantId: string,
  businessType?: string | null
): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("nova_faq")
    .select("question")
    .eq("merchant_id", merchantId);
  const have = new Set((data ?? []).map((r) => r.question.trim().toLowerCase()));
  const toInsert = allDefaultQuestions(businessType)
    .filter((q) => !have.has(q.en.toLowerCase()) && !have.has(q.bn.toLowerCase()))
    .map((q) => ({
      merchant_id: merchantId,
      question: q.en,
      answer: "",
      enabled: false,
    }));
  if (toInsert.length > 0) {
    const { error } = await supabase.from("nova_faq").insert(toInsert);
    if (error) console.error("Failed to seed default FAQs:", error);
  }
}

/** চালু + অ-খালি উত্তর = নোভা উত্তর দিতে পারবে */
export function isAnswered(row: Pick<NovaFaqRow, "answer" | "enabled">): boolean {
  return row.enabled && row.answer.trim().length > 0;
}

export function answeredCount(rows: Pick<NovaFaqRow, "answer" | "enabled">[]): number {
  return rows.filter(isAnswered).length;
}

/** ইন্টিগ্রেশন-API শেপ: শুধু চালু + উত্তরণ করা FAQ */
export function publicFaqPayload(rows: NovaFaqRow[]): PublicFaq[] {
  return rows
    .filter((r) => r.enabled && r.answer.trim().length > 0)
    .map((r) => ({ question: r.question.trim(), answer: r.answer.trim() }));
}

export function validateQuestion(question: string): "empty" | "too_long" | null {
  const q = question.trim();
  if (!q) return "empty";
  if (q.length > 200) return "too_long";
  return null;
}

export function validateAnswer(answer: string): "too_long" | null {
  if (answer.trim().length > 5000) return "too_long";
  return null;
}

/** মার্চেন্টের সব FAQ (সম্পাদনা পেজ) */
export async function listMerchantFaqs(merchantId: string): Promise<NovaFaqRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("nova_faq")
    .select("*")
    .eq("merchant_id", merchantId)
    .order("question");
  return data ?? [];
}

export async function getFaqStats(merchantId: string): Promise<{ total: number; answered: number }> {
  const supabase = await createClient();
  const { count: total } = await supabase
    .from("nova_faq")
    .select("*", { count: "exact", head: true })
    .eq("merchant_id", merchantId);
  const { count: answered } = await supabase
    .from("nova_faq")
    .select("*", { count: "exact", head: true })
    .eq("merchant_id", merchantId)
    .eq("enabled", true)
    .neq("answer", "");
  return { total: total ?? 0, answered: answered ?? 0 };
}

export async function upsertFaqRow(
  merchantId: string,
  row: { id?: string; question: string; answer: string; enabled: boolean }
): Promise<NovaFaqRow | null> {
  const supabase = await createClient();
  const base = {
    merchant_id: merchantId,
    question: row.question.trim(),
    answer: row.answer.trim(),
    enabled: row.enabled,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = row.id
    ? await supabase
        .from("nova_faq")
        .update(base)
        .eq("id", row.id)
        .eq("merchant_id", merchantId)
        .select()
        .single()
    : await supabase
        .from("nova_faq")
        .insert(base)
        .select()
        .single();
  if (error) {
    console.error("upsertFaqRow error:", error);
    return null;
  }
  return data;
}

export async function deleteFaqRow(merchantId: string, id: string): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("nova_faq")
    .delete()
    .eq("id", id)
    .eq("merchant_id", merchantId);
  return !error;
}