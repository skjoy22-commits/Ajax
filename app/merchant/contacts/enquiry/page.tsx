import { createClient } from "@/lib/supabase/server";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { getLocale, getDict, t } from "@/lib/i18n";
import { getBaseUrl } from "@/lib/site-url";

async function getMerchant() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");
  const { data: merchant } = await supabase
    .from("merchants")
    .select("id, name, slug")
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();
  if (!merchant) redirect("/onboarding");
  return { supabase, merchant };
}

async function saveEnquirySettings(formData: FormData) {
  "use server";
  const is_open = formData.get("is_open") === "on";
  const heading = String(formData.get("heading") || "").trim();
  const subtitle = String(formData.get("subtitle") || "").trim();
  const ask_service = formData.get("ask_service") === "on";
  const thank_you_message = String(formData.get("thank_you_message") || "").trim();

  const { supabase, merchant } = await getMerchant();

  await supabase.from("merchant_enquiry_settings").upsert({
    merchant_id: merchant.id,
    is_open,
    heading: heading || "Send an Enquiry",
    subtitle: subtitle || "Tell us a little and we will get back to you shortly.",
    ask_service,
    thank_you_message: thank_you_message || "Thank you! We will reach out soon.",
    updated_at: new Date().toISOString(),
  });

  revalidatePath("/merchant/contacts/enquiry");
}

export default async function EnquiryBuilderPage() {
  await connection();
  const { supabase, merchant } = await getMerchant();

  const { data: settings } = await supabase
    .from("merchant_enquiry_settings")
    .select("*")
    .eq("merchant_id", merchant.id)
    .maybeSingle();

  const isOpen = settings?.is_open ?? true;
  const heading = settings?.heading ?? "Send an Enquiry";
  const subtitle = settings?.subtitle ?? "Tell us a little and we will get back to you shortly.";
  const askService = settings?.ask_service ?? true;
  const thankYou = settings?.thank_you_message ?? "Thank you! We will reach out soon.";

  const locale = await getLocale();
  const dict = getDict(locale);

  const publicUrl = `${await getBaseUrl()}/e/${merchant.slug}`;
  const embedCode = `<iframe src="${publicUrl}" style="width:100%;max-width:540px;height:650px;border:none;border-radius:16px;" loading="lazy" title="Enquiry form"></iframe>`;

  return (
    <div className="space-y-6">
      {/* Subnav matching Dakio Screenshots 47-51 */}
      <div className="flex items-center gap-2 border-b border-line-200 pb-3">
        <Link
          href="/merchant/contacts"
          className="rounded-lg px-3 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-100"
        >
          {t(dict, "contacts.all")}
        </Link>
        <Link
          href="/merchant/contacts/fields"
          className="rounded-lg px-3 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-100"
        >
          {t(dict, "contacts.fields")}
        </Link>
        <Link
          href="/merchant/contacts/enquiry"
          className="rounded-lg bg-ink-900 px-3 py-1.5 text-xs font-semibold text-paper-50"
        >
          {t(dict, "contacts.enquiryForm")}
        </Link>
      </div>

      <div>
        <h1 className="text-xl font-semibold text-ink-900">
          {t(dict, "enquiry.builderTitle")}
        </h1>
        <p className="text-sm text-ink-800">
          {t(dict, "enquiry.builderDesc")}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {/* Settings Form (Screenshot 50/51) */}
        <div className="rounded-2xl border border-line-200 bg-white p-6 shadow-sm">
          <form action={saveEnquirySettings} className="space-y-4">
            <div className="rounded-xl bg-paper-100 p-4">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  name="is_open"
                  defaultChecked={isOpen}
                  className="mt-0.5 rounded border-line-200 text-brass-500 focus:ring-brass-500"
                />
                <div>
                  <span className="text-sm font-semibold text-ink-900 block">
                    {t(dict, "enquiry.isOpen")}
                  </span>
                  <span className="text-xs text-ink-700">
                    {t(dict, "enquiry.isOpenHint")}
                  </span>
                </div>
              </label>
            </div>

            <div>
              <label htmlFor="heading" className="block text-xs font-medium text-ink-800">
                {t(dict, "enquiry.heading")}
              </label>
              <input
                id="heading"
                name="heading"
                type="text"
                defaultValue={heading}
                required
                className="mt-1 w-full rounded-xl border border-line-200 px-3 py-2 text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-brass-500"
              />
            </div>

            <div>
              <label htmlFor="subtitle" className="block text-xs font-medium text-ink-800">
                {t(dict, "enquiry.subtitle")}
              </label>
              <textarea
                id="subtitle"
                name="subtitle"
                rows={2}
                defaultValue={subtitle}
                className="mt-1 w-full rounded-xl border border-line-200 px-3 py-2 text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-brass-500"
              />
            </div>

            <div className="pt-1">
              <label className="flex items-center gap-2 cursor-pointer text-xs text-ink-900">
                <input
                  type="checkbox"
                  name="ask_service"
                  defaultChecked={askService}
                  className="rounded border-line-200 text-brass-500 focus:ring-brass-500"
                />
                {t(dict, "enquiry.askService")}
              </label>
            </div>

            <div>
              <label htmlFor="thank_you_message" className="block text-xs font-medium text-ink-800">
                {t(dict, "enquiry.thankYou")}
              </label>
              <input
                id="thank_you_message"
                name="thank_you_message"
                type="text"
                defaultValue={thankYou}
                className="mt-1 w-full rounded-xl border border-line-200 px-3 py-2 text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-brass-500"
              />
            </div>

            <button
              type="submit"
              className="inline-flex min-h-10 cursor-pointer items-center rounded-xl bg-brass-500 px-5 text-xs font-semibold text-ink-900 hover:bg-brass-400"
            >
              {t(dict, "enquiry.saveSettings")}
            </button>
          </form>
        </div>

        {/* Share & Embed Details (Screenshot 51) */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-line-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-semibold text-ink-900">
              {t(dict, "enquiry.shareTitle")}
            </h2>
            <div className="mt-3 rounded-xl bg-paper-100 p-3 text-xs font-mono text-ink-900 break-all select-all">
              {publicUrl}
            </div>
            <div className="mt-3 flex items-center gap-3">
              <a
                href={`/e/${merchant.slug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-9 items-center rounded-xl border border-line-200 bg-white px-3 text-xs font-medium text-ink-900 hover:bg-paper-100"
              >
                ↗ {t(dict, "enquiry.openForm")}
              </a>
              <Link
                href="/merchant/qr?type=enquiry"
                className="inline-flex min-h-9 items-center rounded-xl bg-ink-900 px-3 text-xs font-medium text-paper-50 hover:bg-ink-800"
              >
                QR Code
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-line-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-semibold text-ink-900">
              {t(dict, "enquiry.embedCode")}
            </h2>
            <p className="mt-1 text-xs text-ink-700">
              Paste this HTML into your website or WordPress page:
            </p>
            <textarea
              readOnly
              rows={4}
              value={embedCode}
              className="mt-3 w-full rounded-xl border border-line-200 bg-paper-100 p-3 text-xs font-mono text-ink-900 select-all focus:outline-none"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
