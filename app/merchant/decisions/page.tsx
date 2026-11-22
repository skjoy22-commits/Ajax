import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

async function getMerchant() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");

  const { data: merchant } = await supabase
    .from("merchants")
    .select("id")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();
  if (!merchant) redirect("/onboarding");
  return { supabase, merchant };
}

async function answerDecision(formData: FormData) {
  "use server";
  const id = String(formData.get("id") || "");
  const answer = String(formData.get("answer") || "").trim();
  const conversationId = String(formData.get("conversation_id") || "");
  if (!id || !answer) return;

  const { supabase, merchant } = await getMerchant();

  await supabase
    .from("ai_decisions")
    .update({ status: "answered", answer })
    .eq("id", id)
    .eq("merchant_id", merchant.id);

  if (conversationId) {
    await supabase.from("messages").insert({
      conversation_id: conversationId,
      merchant_id: merchant.id,
      sender: "merchant",
      body: answer,
    });
  }

  revalidatePath("/merchant/decisions");
}

async function deferDecision(formData: FormData) {
  "use server";
  const id = String(formData.get("id") || "");
  if (!id) return;

  const { supabase, merchant } = await getMerchant();
  await supabase
    .from("ai_decisions")
    .update({ status: "deferred" })
    .eq("id", id)
    .eq("merchant_id", merchant.id);

  revalidatePath("/merchant/decisions");
}

export default async function DecisionsPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const sp = await searchParams;
  const filter = sp.filter || "waiting";
  const { supabase, merchant } = await getMerchant();

  let query = supabase
    .from("ai_decisions")
    .select("id, conversation_id, question, answer, status, created_at")
    .eq("merchant_id", merchant.id)
    .order("created_at", { ascending: false });

  if (filter !== "all") {
    query = query.eq("status", filter);
  }

  const { data: decisions } = await query;
  const rows = decisions ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-ink-900">
            মিত্র ডিসিশন ডেস্ক
          </h1>
          <p className="text-sm text-ink-800">
            যেখানে চ্যাটবটের সরাসরি উত্তর দেওয়ার অনুমতি নেই, সেই সিদ্ধান্তগুলো আপনার কাছে আসে।
          </p>
        </div>
        <div className="flex items-center gap-2">
          {["waiting", "answered", "deferred", "all"].map((f) => (
            <a
              key={f}
              href={`/merchant/decisions?filter=${f}`}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize ${
                filter === f
                  ? "bg-ink-900 text-paper-50"
                  : "border border-line-200 bg-white text-ink-900 hover:bg-paper-100"
              }`}
            >
              {f === "waiting"
                ? "অপেক্ষমাণ"
                : f === "answered"
                ? "অনুমোদিত/উত্তর"
                : f === "deferred"
                ? "স্থগিত"
                : "সব"}
            </a>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        {rows.length === 0 ? (
          <div className="rounded-2xl border border-line-200 bg-white p-8 text-center text-sm text-ink-800">
            কোনো ডিসিশন কার্ড নেই।
          </div>
        ) : (
          rows.map((d) => (
            <div
              key={d.id}
              className="rounded-2xl border border-line-200 bg-white p-6 shadow-sm"
            >
              <div className="flex items-start justify-between gap-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-brass-700">
                  {d.status === "waiting"
                    ? "অনুমোদন প্রয়োজন"
                    : d.status === "answered"
                    ? "উত্তর সম্পন্ন"
                    : "স্থগিত"}
                </span>
                <span className="nums text-xs text-ink-700">
                  {new Date(d.created_at).toLocaleString("bn-BD")}
                </span>
              </div>

              <p className="mt-3 text-base font-medium text-ink-900">
                {d.question}
              </p>

              {d.answer ? (
                <div className="mt-3 rounded-lg bg-paper-100 p-3 text-sm text-ink-900">
                  <span className="font-semibold text-ink-700">আপনার উত্তর: </span>
                  {d.answer}
                </div>
              ) : null}

              {d.status === "waiting" ? (
                <div className="mt-5 border-t border-line-200 pt-4">
                  <form action={answerDecision} className="space-y-3">
                    <input type="hidden" name="id" value={d.id} />
                    <input
                      type="hidden"
                      name="conversation_id"
                      value={d.conversation_id ?? ""}
                    />
                    <textarea
                      name="answer"
                      rows={2}
                      required
                      placeholder="আপনার উত্তর বা সিদ্ধান্ত লিখুন..."
                      className="w-full rounded-lg border border-line-200 px-3 py-2 text-sm text-ink-900 focus:outline-none"
                    />
                    <div className="flex items-center gap-3">
                      <button
                        type="submit"
                        className="inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-brass-500 px-4 text-sm font-medium text-ink-900 hover:bg-brass-400"
                      >
                        অনুমোদন ও উত্তর পাঠান
                      </button>
                      <button
                        type="submit"
                        formAction={deferDecision}
                        className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-line-200 bg-white px-4 text-sm font-medium text-ink-900 hover:bg-paper-100"
                      >
                        স্থগিত রাখুন
                      </button>
                    </div>
                  </form>
                </div>
              ) : null}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
