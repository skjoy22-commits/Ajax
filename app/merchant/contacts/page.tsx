import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getLocale, getDict, t } from "@/lib/i18n";
import { getVerticalLabels } from "@/lib/vertical";

export default async function ContactsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");
  const { data: merchant } = await supabase
    .from("merchants")
    .select("id, business_type")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();
  if (!merchant) redirect("/onboarding");

  const { data: customers } = await supabase
    .from("customers")
    .select("name, phone, created_at")
    .eq("merchant_id", merchant.id)
    .order("created_at", { ascending: false });

  const locale = await getLocale();
  const dict = getDict(locale);
  const vl = getVerticalLabels(merchant.business_type, locale);

  return (
    <div className="space-y-6">
      {/* Dakio Contacts tab bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-line-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-ink-900">{vl.customerPlural}</h1>
          <p className="text-xs text-ink-700/80 mt-0.5">
            {vl.isBn
              ? `আপনার ${vl.customerPlural} তালিকা, মিত্রের প্রশ্নের জন্য কাস্টম ফিল্ড ও শেয়ারযোগ্য এনকোয়ারি ফর্ম।`
              : `Your ${vl.customerPlural.toLowerCase()} directory, custom fields for Mitra questions, and shareable enquiry forms.`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/merchant/contacts"
            className="rounded-xl bg-ink-900 px-3.5 py-2 text-xs font-semibold text-paper-50 shadow-xs"
          >
            {vl.allCustomers} ({customers?.length ?? 0})
          </Link>
          <Link
            href="/merchant/contacts/fields"
            className="rounded-xl border border-line-200 bg-white px-3.5 py-2 text-xs font-medium text-ink-800 hover:bg-paper-100 transition-colors"
          >
            {t(dict, "contacts.fields")}
          </Link>
          <Link
            href="/merchant/contacts/enquiry"
            className="inline-flex items-center gap-1.5 rounded-xl border border-brass-500/50 bg-brass-100/60 px-3.5 py-2 text-xs font-bold text-brass-700 hover:bg-brass-100 transition-colors"
          >
            <span>⚡ {t(dict, "contacts.enquiryForm")}</span>
          </Link>
        </div>
      </div>

      {customers && customers.length > 0 ? (
        <div className="rounded-2xl border border-line-200 bg-white overflow-hidden shadow-xs">
          <div className="px-6 py-4 border-b border-line-200 flex items-center justify-between bg-paper-50/50">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-700/70">{vl.customer}</span>
            <span className="text-xs font-bold uppercase tracking-wider text-ink-700/70">Contact Info</span>
          </div>
          <div className="divide-y divide-line-200/80">
            {customers.map((c) => (
              <div
                key={c.phone}
                className="flex items-center justify-between px-6 py-4 hover:bg-paper-50/40 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brass-100 text-sm font-bold text-brass-700">
                    {c.name.charAt(0).toUpperCase()}
                  </span>
                  <div>
                    <span className="font-bold text-ink-900 text-sm block">{c.name}</span>
                    <span className="text-[11px] text-ink-700/60">{vl.customer}</span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="nums font-bold text-ink-900 text-sm block">{c.phone}</span>
                  <a
                    href={`https://wa.me/88${c.phone.replace(/^0/, "")}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-brass-700 hover:underline font-semibold"
                  >
                    WhatsApp Chat ↗
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-line-200 bg-white p-12 text-center text-ink-700/80 shadow-xs">
          <p className="text-sm">{t(dict, "ct.empty")}</p>
          <Link
            href="/merchant/contacts/enquiry"
            className="mt-3 inline-block text-xs font-bold text-brass-700 hover:underline"
          >
            Share your enquiry link to get contacts →
          </Link>
        </div>
      )}
    </div>
  );
}