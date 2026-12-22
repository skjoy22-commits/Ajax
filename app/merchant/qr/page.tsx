import { createClient } from "@/lib/supabase/server";
import { getActiveMerchant } from "@/lib/merchant-auth";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { getLocale, getDict, t } from "@/lib/i18n";
import { getBaseUrl } from "@/lib/site-url";
import { getVerticalLabels } from "@/lib/vertical";

async function getMerchant() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");
  const merchant = await getActiveMerchant(supabase, user.email.toLowerCase());
  if (!merchant) redirect("/onboarding");
  return { supabase, merchant };
}

export default async function QRPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const { merchant } = await getMerchant();
  const requestedType = ((await searchParams).type || '').toLowerCase();

  const base = await getBaseUrl();
  const bookingPath = `/b/${merchant.slug}`;
  const enquiryPath = `/e/${merchant.slug}`;
  const bookingUrl = `${base}${bookingPath}`;
  const enquiryUrl = `${base}${enquiryPath}`;

  const qrStyle = {
    width: 480,
    margin: 2,
    color: {
      dark: "#0B1F1A", // ink-900
      light: "#FFFFFF",
    },
  } as const;
  const bookingQr = await QRCode.toDataURL(bookingUrl, qrStyle);
  const enquiryQr = await QRCode.toDataURL(enquiryUrl, qrStyle);

  const locale = await getLocale();
  const dict = getDict(locale);
  const vl = getVerticalLabels(merchant.business_type, locale);

  let cards = [
    { key: "booking", url: bookingUrl, qr: bookingQr, path: bookingPath, scan: locale === "bn" ? `স্ক্যান করে ${vl.booking.toLowerCase()} করুন` : `Scan to Book ${vl.booking}` },
    { key: "enquiry", url: enquiryUrl, qr: enquiryQr, path: enquiryPath, scan: locale === "bn" ? `স্ক্যান করে ${vl.customer.toLowerCase()} যোগাযোগ করুন` : `Scan to Send ${vl.customer} Enquiry` },
  ].sort((a, b) => (b.key === requestedType ? 1 : 0) - (a.key === requestedType ? 1 : 0));

  return (
    <div className="max-w-3xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-1 border-b border-line-200 pb-4">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-2 w-2 rounded-full bg-brass-500" />
          <span className="text-xs font-semibold uppercase tracking-wider text-ink-600">Print & Share</span>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink-900">QR Code Generator</h1>
            <p className="text-xs text-ink-700">Both codes ready — print the booking QR at your counter and share the enquiry QR for questions.</p>
          </div>
        </div>
      </div>

      {/* QR Cards — booking left column, enquiry right column */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        {cards.map((c) => (
          <div id={`card-${c.key}`} className={`rounded-3xl border border-line-200 bg-white p-4 sm:p-6 shadow-sm flex flex-col items-center text-center ${requestedType === c.key ? "ring-2 ring-brass-500" : ""}`}>
            <div className="inline-flex items-center gap-2 rounded-full bg-paper-100 px-3 py-1 border border-line-200 mb-4">
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-brass-500 text-[10px] font-bold text-ink-900">
                {t(dict, "common.brandMark")}
              </span>
              <span className="text-xs font-bold text-ink-900">{merchant.name}</span>
            </div>

            <h2 className="text-base font-bold text-ink-900">{c.scan}</h2>
            <p className="mt-1 text-xs text-ink-600 max-w-xs">
              Open camera on any smartphone and point here to open our live scheduling catalog.
            </p>

            <div className="mt-5 rounded-2xl border-2 border-dashed border-brass-500/40 p-4 bg-paper-50/50">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={c.qr}
                alt={`${merchant.name} ${c.key} QR Code`}
                className="aspect-square h-auto w-full max-w-56 rounded-xl shadow-xs"
              />
            </div>

            <p className="mt-4 font-mono text-xs text-ink-500 select-all break-all">
              {c.url}
            </p>

            <div className="mt-6 flex flex-wrap gap-3 w-full justify-center">
              <a
                href={c.qr}
                download={`${merchant.slug}-${c.key}-qr.png`}
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-ink-900 text-paper-50 px-5 text-xs font-semibold hover:bg-ink-800 transition shadow-xs"
              >
                Download PNG
              </a>
              <a
                href={c.path}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-line-200 bg-white text-ink-900 px-4 text-xs font-medium hover:bg-paper-100 transition"
              >
                Open Page ↗
              </a>
            </div>
          </div>
        ))}
      </div>

      {/* Counter Instructions & Direct Links — separate section below */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-line-200 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-ink-900 flex items-center gap-2">
            <span className="text-brass-500">📌</span> Where to use your QR code
          </h3>
          <ul className="mt-3 space-y-2.5 text-xs text-ink-700">
            <li className="flex items-start gap-2">
              <span className="text-ok-600 font-bold">✓</span>
              <span><strong>Reception desk or counter:</strong> Print on acrylic stands so walk-in clients can book future slots in 30 seconds.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-ok-600 font-bold">✓</span>
              <span><strong>Business cards & flyers:</strong> Place on printed promotional cards or price menus.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-ok-600 font-bold">✓</span>
              <span><strong>Social media stories:</strong> Post on Instagram stories or Facebook posts for easy mobile scanning.</span>
            </li>
          </ul>
        </div>

        <div className="rounded-2xl border border-line-200 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-ink-900">Direct Link Integration</h3>
          <p className="mt-1 text-xs text-ink-600">
            Copy these links directly to put in your WhatsApp Business profile or Instagram bio:
          </p>
          {cards.map((c) => (
            <div key={c.key} className="mt-3 rounded-xl bg-paper-100 p-2.5 text-xs font-mono text-ink-800 break-all select-all border border-line-200">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-ink-500 mb-0.5">
                {c.key === "booking" ? "Booking" : "Enquiry"}
              </span>
              {c.url}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
