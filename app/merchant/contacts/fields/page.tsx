import { createClient } from "@/lib/supabase/server";
import { connection } from "next/server";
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

async function addField(formData: FormData) {
  "use server";
  const name = String(formData.get("name") || "").trim();
  const name_bn = String(formData.get("name_bn") || "").trim();
  const type = String(formData.get("type") || "text");
  const show_in_list = formData.get("show_in_list") === "on";
  const nova_asks = formData.get("nova_asks") === "on";
  if (!name) return;

  const { supabase, merchant } = await getMerchant();

  await supabase.from("contact_fields").insert({
    merchant_id: merchant.id,
    name,
    name_bn: name_bn || null,
    type,
    show_in_list,
    nova_asks,
  });

  revalidatePath("/merchant/contacts/fields");
}

async function deleteField(formData: FormData) {
  "use server";
  const id = String(formData.get("id") || "");
  if (!id) return;

  const { supabase, merchant } = await getMerchant();

  await supabase
    .from("contact_fields")
    .delete()
    .eq("id", id)
    .eq("merchant_id", merchant.id);

  revalidatePath("/merchant/contacts/fields");
}

export default async function ContactFieldsPage() {
  await connection();
  const { supabase, merchant } = await getMerchant();

  const { data: fields } = await supabase
    .from("contact_fields")
    .select("*")
    .eq("merchant_id", merchant.id)
    .order("created_at", { ascending: true });

  const rows = fields ?? [];
  const locale = await getLocale();
  const dict = getDict(locale);

  return (
    <div className="space-y-6">
      {/* Subnav matching Dakio Screenshots 47-50 */}
      <div className="flex items-center gap-2 border-b border-line-200 pb-3">
        <Link
          href="/merchant/contacts"
          className="rounded-lg px-3 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-100"
        >
          {t(dict, "contacts.all")}
        </Link>
        <Link
          href="/merchant/contacts/fields"
          className="rounded-lg bg-ink-900 px-3 py-1.5 text-xs font-semibold text-paper-50"
        >
          {t(dict, "contacts.fields")}
        </Link>
        <Link
          href="/merchant/contacts/enquiry"
          className="rounded-lg px-3 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-100"
        >
          {t(dict, "contacts.enquiryForm")}
        </Link>
      </div>

      <div>
        <h1 className="text-xl font-semibold text-ink-900">
          {t(dict, "fields.title")}
        </h1>
        <p className="text-sm text-ink-800">
          {t(dict, "fields.desc")}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {/* Fields list */}
        <div className="md:col-span-2 space-y-3">
          {rows.length === 0 ? (
            <div className="rounded-2xl border border-line-200 bg-white p-8 text-center text-sm text-ink-800">
              {t(dict, "fields.empty")}
            </div>
          ) : (
            rows.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between rounded-2xl border border-line-200 bg-white p-4 shadow-sm"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-ink-900">
                      {locale === "bn" && f.name_bn ? f.name_bn : f.name}
                    </span>
                    <span className="rounded-md bg-paper-100 px-2 py-0.5 text-[11px] font-medium text-ink-700 uppercase">
                      {f.type}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-2 text-xs text-ink-700">
                    {f.show_in_list && (
                      <span className="inline-flex items-center gap-1 text-ok-600">
                        ✓ {t(dict, "fields.showInList")}
                      </span>
                    )}
                    {f.nova_asks && (
                      <span className="inline-flex items-center gap-1 text-brass-700">
                        ⚡ {t(dict, "fields.mitraAsks")}
                      </span>
                    )}
                  </div>
                </div>

                <form action={deleteField}>
                  <input type="hidden" name="id" value={f.id} />
                  <button
                    type="submit"
                    className="cursor-pointer text-xs font-medium text-err-500 hover:underline"
                  >
                    {t(dict, "fields.delete")}
                  </button>
                </form>
              </div>
            ))
          )}
        </div>

        {/* Add field form (Screenshot 49) */}
        <div className="rounded-2xl border border-line-200 bg-white p-5 shadow-sm h-fit">
          <h2 className="text-base font-semibold text-ink-900">
            {t(dict, "fields.addField")}
          </h2>
          <form action={addField} className="mt-4 space-y-4">
            <div>
              <label htmlFor="name" className="block text-xs font-medium text-ink-800">
                {t(dict, "fields.name")}
              </label>
              <input
                id="name"
                name="name"
                type="text"
                required
                placeholder="e.g. Budget / Area"
                className="mt-1 w-full rounded-xl border border-line-200 px-3 py-2 text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-brass-500"
              />
            </div>

            <div>
              <label htmlFor="name_bn" className="block text-xs font-medium text-ink-800">
                {t(dict, "fields.nameBn")}
              </label>
              <input
                id="name_bn"
                name="name_bn"
                type="text"
                placeholder="যেমন: বাজেট / এলাকা"
                className="mt-1 w-full rounded-xl border border-line-200 px-3 py-2 text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-brass-500"
              />
            </div>

            <div>
              <label htmlFor="type" className="block text-xs font-medium text-ink-800">
                {t(dict, "fields.type")}
              </label>
              <select
                id="type"
                name="type"
                className="mt-1 w-full rounded-xl border border-line-200 bg-white px-3 py-2 text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-brass-500"
              >
                <option value="text">{t(dict, "fields.typeText")}</option>
                <option value="number">{t(dict, "fields.typeNumber")}</option>
                <option value="date">{t(dict, "fields.typeDate")}</option>
              </select>
            </div>

            <div className="space-y-2 pt-2">
              <label className="flex items-center gap-2 cursor-pointer text-xs text-ink-900">
                <input
                  type="checkbox"
                  name="show_in_list"
                  defaultChecked
                  className="rounded border-line-200 text-brass-500 focus:ring-brass-500"
                />
                {t(dict, "fields.showInList")}
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-xs text-ink-900">
                <input
                  type="checkbox"
                  name="nova_asks"
                  className="rounded border-line-200 text-brass-500 focus:ring-brass-500"
                />
                {t(dict, "fields.mitraAsks")}
              </label>
            </div>

            <button
              type="submit"
              className="w-full inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl bg-brass-500 px-4 text-xs font-semibold text-ink-900 hover:bg-brass-400"
            >
              + {t(dict, "fields.addField")}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
