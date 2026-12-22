import { createClient } from "@/lib/supabase/server";
import { getActiveMerchant } from "@/lib/merchant-auth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getLocale } from "@/lib/i18n";
import { listMerchantFaqs, getFaqStats, seedDefaultFaqs, upsertFaqRow, deleteFaqRow, pendingSuggestions, isAnswered } from "@/lib/nova-faq";

async function getMerchant() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");

  const merchant = await getActiveMerchant(supabase, user.email.toLowerCase());
  if (!merchant) redirect("/onboarding");
  return { merchant };
}

async function saveFaq(formData: FormData) {
  "use server";
  const { merchant } = await getMerchant();
  const id = formData.get("id") as string | undefined;
  const question = String(formData.get("question") ?? "");
  const answer = String(formData.get("answer") ?? "");
  const enabled = formData.get("enabled") === "on";

  await upsertFaqRow(merchant.id, { id, question, answer, enabled });
  revalidatePath("/merchant/mitra");
}

async function removeFaq(formData: FormData) {
  "use server";
  const { merchant } = await getMerchant();
  const id = String(formData.get("id") ?? "");
  await deleteFaqRow(merchant.id, id);
  revalidatePath("/merchant/mitra");
}

export default async function MitraPage() {
  const { merchant } = await getMerchant();
  const locale = await getLocale();
  const isBn = locale === "bn";

  await seedDefaultFaqs(merchant.id, merchant.business_type);
  const stats = await getFaqStats(merchant.id);
  const faqs = await listMerchantFaqs(merchant.id);

  return (
    <div className="max-w-4xl space-y-6 text-zinc-100">
      {/* Header */}
      <div className="flex flex-col gap-1 border-b border-white/[0.08] pb-4">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brass-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-brass-500" />
          </span>
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            {isBn ? "জ্ঞানভাণ্ডার ও প্রশিক্ষণ" : "Knowledge Base & Training"}
          </span>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black tracking-tight text-white">
              {isBn ? "মিত্র এআই নলেজ বেস ও প্রশ্নোত্তর" : "Mitra AI Knowledge Base & FAQ"}
            </h1>
            <p className="text-xs text-zinc-400">
              {isBn
                ? "হোয়াটসঅ্যাপ ও অনলাইন বুকিং পেজে গ্রাহকের সাধারণ প্রশ্নের স্বয়ংক্রিয় উত্তরের জন্য মিত্র এআই-কে প্রস্তুত করুন।"
                : "Train Mitra AI to answer customer inquiries on WhatsApp and your booking storefront automatically."}
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-white/[0.04] px-3.5 py-1.5 border border-white/[0.08] self-start sm:self-auto">
            <span className="text-xs font-medium text-zinc-400">{isBn ? "কনফিগার করা:" : "Configured:"}</span>
            <span className="nums text-xs font-mono font-bold text-brass-400">
              {stats.answered}/{stats.total}
            </span>
          </div>
        </div>
      </div>

      {/* Suggested Questions Strip */}
      {pendingSuggestions(locale, faqs, merchant.business_type).length > 0 && (
        <div className="rounded-2xl obsidian-card p-5">
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-3">
            {isBn ? "মিত্র এআই প্রশিক্ষণের জন্য প্রস্তাবিত প্রশ্নোত্তর" : "Suggested Business FAQs to train Mitra AI"}
          </h2>
          <div className="flex flex-wrap gap-2">
            {pendingSuggestions(locale, faqs, merchant.business_type).map((q, idx) => {
              const existing = faqs.find((f) => f.question === q);
              if (existing) return null;
              return (
                <form key={`suggestion-${idx}`} action={saveFaq} className="inline-flex">
                  <input type="hidden" name="question" value={q} />
                  <input type="hidden" name="answer" value="" />
                  <input type="hidden" name="enabled" value="false" />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-300 hover:border-brass-500/50 hover:bg-brass-500/10 hover:text-brass-300 transition shadow-xs cursor-pointer"
                  >
                    <span className="text-brass-400">+</span>
                    <span>{q}</span>
                  </button>
                </form>
              );
            })}
          </div>
        </div>
      )}

      {/* FAQs List */}
      <div className="space-y-3.5">
        {faqs.map((faq) => (
          <div
            key={faq.id}
            className="rounded-2xl obsidian-card p-5 transition hover:border-brass-500/30"
          >
            <form action={saveFaq} className="space-y-4">
              <input type="hidden" name="id" value={faq.id} />

              <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] pb-3">
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    name="enabled"
                    id={`enabled-${faq.id}`}
                    defaultChecked={faq.enabled}
                    className="h-4 w-4 rounded border-white/[0.2] bg-[#080C0B] text-brass-500 focus:ring-brass-500 cursor-pointer"
                  />
                  <label htmlFor={`enabled-${faq.id}`} className="text-xs font-semibold text-white cursor-pointer">
                    {isBn ? "প্রশ্নোত্তরটি সক্রিয় রাখুন" : "Enable in Mitra AI responses"}
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                      isAnswered(faq)
                        ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/25"
                        : "bg-white/[0.05] text-zinc-400 border border-white/[0.08]"
                    }`}
                  >
                    {isAnswered(faq)
                      ? isBn
                        ? "প্রম্পটে সক্রিয় ✓"
                        : "Active in AI Prompt"
                      : faq.enabled
                        ? isBn
                          ? "উত্তর দিলে সক্রিয় হবে"
                          : "Needs an answer"
                        : isBn
                          ? "নিষ্ক্রিয়"
                          : "Disabled"}
                  </span>
                </div>
              </div>

              <div>
                <label htmlFor={`q-${faq.id}`} className="text-xs font-semibold text-zinc-300 block">
                  {isBn ? "গ্রাহকের সম্ভাব্য প্রশ্ন" : "Customer Question"}
                </label>
                <input
                  id={`q-${faq.id}`}
                  name="question"
                  defaultValue={faq.question}
                  required
                  placeholder={isBn ? "যেমন: আপনাদের সেবার সময় কখন?" : "e.g. What are your operating hours?"}
                  className="mt-1.5 w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2 text-xs font-medium text-white focus:outline-none focus:border-brass-500"
                />
              </div>

              <div>
                <label htmlFor={`a-${faq.id}`} className="text-xs font-semibold text-zinc-300 block">
                  {isBn ? "মিত্র এআই যেভাবে উত্তর দেবে" : "How Mitra AI Should Reply"}
                </label>
                <textarea
                  id={`a-${faq.id}`}
                  name="answer"
                  defaultValue={faq.answer}
                  rows={2}
                  placeholder={
                    isBn
                      ? "গ্রাহক এই প্রশ্ন জিজ্ঞাসা করলে মিত্র এআই কীভাবে উত্তর দেবে তা লিখুন..."
                      : "Type how Mitra AI should answer when customers ask this question..."
                  }
                  className="mt-1.5 w-full rounded-xl border border-white/[0.1] bg-[#080C0B] px-3.5 py-2 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-brass-500"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  formAction={removeFaq}
                  className="inline-flex min-h-8 cursor-pointer items-center rounded-xl px-3 text-xs font-medium text-rose-400 hover:bg-rose-500/10 transition"
                >
                  {isBn ? "মুছে ফেলুন" : "Delete FAQ"}
                </button>
                <button
                  type="submit"
                  className="inline-flex min-h-8 cursor-pointer items-center rounded-xl metallic-brass-btn px-4 text-xs font-bold text-ink-950 transition shadow-sm"
                >
                  {isBn ? "সংরক্ষণ করুন" : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        ))}
      </div>

      {/* Master Supervision Card */}
      <div className="rounded-2xl obsidian-card p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-white tracking-tight">
            {isBn ? "মিত্র এআই নিয়ন্ত্রণ ও তত্ত্বাবধান" : "Mitra AI Control & Supervision"}
          </h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            {isBn
              ? "জরুরী পরিস্থিতিতে এআই স্বয়ংক্রিয় উত্তর সাময়িক বন্ধ রাখতে অথবা অনুমোদন পর্যালোচনা করতে সিদ্ধান্ত প্যানেলে যান।"
              : "Pause automated replies anytime or review pending supervisor decisions."}
          </p>
        </div>
        <a
          href="/merchant/decisions"
          className="inline-flex min-h-9 cursor-pointer items-center rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 text-xs font-semibold text-zinc-200 hover:text-white hover:bg-white/[0.08] hover:border-brass-500/40 transition self-start sm:self-auto"
        >
          {isBn ? "তত্ত্বাবধান প্যানেল" : "Supervision & Decisions"} &rarr;
        </a>
      </div>
    </div>
  );
}
