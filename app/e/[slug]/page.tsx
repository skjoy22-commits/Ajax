import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

async function submitEnquiry(formData: FormData) {
  "use server";
  const slug = String(formData.get("slug") || "");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_enquiry", {
    p_slug: slug,
    p_name: String(formData.get("name") || ""),
    p_phone: String(formData.get("phone") || ""),
    p_service: (formData.get("service") as string) || null,
    p_body: String(formData.get("body") || ""),
  });
  if (error || data?.error)
    redirect(`/e/${slug}?err=${data?.error ?? error?.message ?? "failed"}`);
  redirect(`/e/${slug}?sent=1`);
}

export default async function EnquiryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ err?: string; sent?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: merchant } = await supabase
    .from("public_merchants")
    .select("name")
    .eq("slug", slug)
    .maybeSingle();

  const { data: services } = await supabase
    .from("public_services")
    .select("id, name")
    .eq("merchant_id", (await supabase.from("public_merchants").select("id").eq("slug", slug).maybeSingle()).data?.id ?? "");

  if (!merchant) redirect("/404");

  return (
    <main className="mx-auto max-w-md px-4 py-10">
      {sp.sent ? (
        <div role="alert" className="rounded-2xl border border-ok-500/40 bg-ok-500/10 p-6">
          <p className="font-semibold text-ok-500">পাঠানো হয়েছে ✓</p>
          <p className="mt-1 text-sm text-ink-900">
            ধন্যবাদ! আমরা দ্রুত যোগাযোগ করব।
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-line-200 bg-white p-6">
          <h1 className="text-xl font-semibold text-ink-900">
            {merchant.name} — যোগাযোগ
          </h1>
          <form action={submitEnquiry} className="mt-5 space-y-4">
            <input type="hidden" name="slug" value={slug} />
            <div>
              <label htmlFor="name" className="text-sm font-medium text-ink-900">
                নাম
              </label>
              <input id="name" name="name" required className="min-h-11 mt-1 w-full rounded-lg border border-line-200 px-3 text-ink-900" />
            </div>
            <div>
              <label htmlFor="phone" className="text-sm font-medium text-ink-900">
                মোবাইল
              </label>
              <input id="phone" name="phone" inputMode="tel" required placeholder="01XXXXXXXXX" className="min-h-11 nums mt-1 w-full rounded-lg border border-line-200 px-3 text-ink-900" />
            </div>
            <div>
              <label htmlFor="service" className="text-sm font-medium text-ink-900">
                সার্ভিস (ঐচ্ছিক)
              </label>
              <select id="service" name="service" className="min-h-11 mt-1 w-full rounded-lg border border-line-200 bg-white px-3 text-ink-900">
                <option value="">— নির্বাচন করুন —</option>
                {(services ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="body" className="text-sm font-medium text-ink-900">
                বার্তা
              </label>
              <textarea id="body" name="body" required rows={4} className="mt-1 w-full rounded-lg border border-line-200 px-3 py-2 text-ink-900" />
            </div>
            {sp.err ? <p className="text-sm text-err-500">পাঠানো যায়নি — আবার চেষ্টা করুন।</p> : null}
            <button className="min-h-11 w-full cursor-pointer rounded-xl bg-brass-500 font-medium text-ink-900 hover:bg-brass-400">
              পাঠান
            </button>
          </form>
        </div>
      )}
    </main>
  );
}
