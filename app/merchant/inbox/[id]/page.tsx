import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { getLocale, getDict, t } from "@/lib/i18n";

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

async function reply(formData: FormData) {
  "use server";
  const conversationId = String(formData.get("conversation_id") || "");
  const body = String(formData.get("body") || "").trim();
  if (!conversationId || !body) return;
  const { supabase, merchant } = await getMerchant();
  await supabase.from("messages").insert({
    conversation_id: conversationId,
    merchant_id: merchant.id,
    sender: "merchant",
    body,
  });
  revalidatePath(`/merchant/inbox/${conversationId}`);
}

export default async function ThreadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, merchant } = await getMerchant();

  const { data: conv } = await supabase
    .from("conversations")
    .select("id, consent_at, customers(name, phone)")
    .eq("id", id)
    .eq("merchant_id", merchant.id)
    .maybeSingle();
  if (!conv) redirect("/merchant/inbox");

  const { data: msgs } = await supabase
    .from("messages")
    .select("sender, body, created_at")
    .eq("conversation_id", id)
    .order("created_at");

  const cust = (conv.customers as { name: string; phone: string }[] | null)?.[0];
  const rows = (msgs ?? []) as { sender: string; body: string }[];

  const locale = await getLocale();
  const dict = getDict(locale);

  return (
    <div className="space-y-4">
      <Link href="/merchant/inbox" className="text-sm text-ink-800 underline">
        {t(dict, "ib.back")}
      </Link>
      <div className="rounded-2xl border border-line-200 bg-white p-4">
        <p className="font-semibold text-ink-900">{cust?.name ?? t(dict, "common.customer")}</p>
        <p className="nums text-sm text-ink-800">{cust?.phone}</p>
        <p className="mt-1 text-xs text-ink-700">
          {conv.consent_at ? t(dict, "ib.consentYes") : t(dict, "ib.consentNo")}
        </p>
      </div>

      <div className="space-y-3">
        {rows.map((m, i) => (
          <div
            key={i}
            className={`max-w-[85%] rounded-2xl p-3 text-sm ${
              m.sender === "merchant"
                ? "ml-auto bg-ink-900 text-paper-50"
                : m.sender === "chatbot"
                  ? "mr-auto bg-brass-100 text-ink-900"
                  : "mr-auto bg-white text-ink-900 border border-line-200"
            }`}
          >
            <p className="whitespace-pre-wrap">{m.body}</p>
            <p className="mt-1 text-xs opacity-70">
              {m.sender === "merchant"
                ? t(dict, "common.you")
                : m.sender === "chatbot"
                ? t(dict, "common.chatbot")
                : t(dict, "common.customer")}
            </p>
          </div>
        ))}
        {rows.length === 0 ? (
          <p className="text-sm text-ink-800">{t(dict, "ib.emptyMsg")}</p>
        ) : null}
      </div>

      <form action={reply} className="flex gap-2">
        <input type="hidden" name="conversation_id" value={id} />
        <input
          name="body"
          required
          placeholder={t(dict, "ib.replyPh")}
          className="min-h-11 flex-1 rounded-lg border border-line-200 bg-white px-3 text-ink-900"
        />
        <button className="min-h-11 cursor-pointer rounded-lg bg-brass-500 px-4 font-medium text-ink-900 hover:bg-brass-400">
          {t(dict, "ib.send")}
        </button>
      </form>
    </div>
  );
}