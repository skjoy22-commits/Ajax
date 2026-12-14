import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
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

export default async function QRPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const { merchant } = await getMerchant();
  const sp = await searchParams;
  const qrType = sp.type === "enquiry" ? "enquiry" : "booking";

  const path = qrType === "enquiry" ? `/e/${merchant.slug}` : `/b/${merchant.slug}`;
  // Real deployment origin — request host (or NEXT_PUBLIC_SITE_URL), never a placeholder
  const targetUrl = `${await getBaseUrl()}${path}`;

  // Generate High-Resolution QR Data URL
  const qrDataUrl = await QRCode.toDataURL(targetUrl, {
    width: 480,
    margin: 2,
    color: {
      dark: "#0B1F1A", // ink-900
      light: "#FFFFFF",
    },
  });

  const locale = await getLocale();
  const dict = getDict(locale);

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
            <p className="text-xs text-ink-700">Print or display this QR code at your shop counter for instant mobile booking.</p>
          </div>
          <div className="inline-flex rounded-xl bg-paper-100 p-1 border border-line-200">
            <Link
              href="/merchant/qr?type=booking"
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                qrType === "booking"
                  ? "bg-ink-900 text-paper-50 font-semibold shadow-xs"
                  : "text-ink-700 hover:text-ink-900"
              }`}
            >
              Booking Form
            </Link>
            <Link
              href="/merchant/qr?type=enquiry"
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                qrType === "enquiry"
                  ? "bg-ink-900 text-paper-50 font-semibold shadow-xs"
                  : "text-ink-700 hover:text-ink-900"
              }`}
            >
              Enquiry Form
            </Link>
          </div>
        </div>
      </div>

      {/* QR Card with Stand / Poster Preview */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        {/* Printable Stand Preview Card */}
        <div className="rounded-3xl border border-line-200 bg-white p-6 shadow-sm flex flex-col items-center text-center">
          <div className="inline-flex items-center gap-2 rounded-full bg-paper-100 px-3 py-1 border border-line-200 mb-4">
            <span className="flex h-5 w-5 items-center justify-center rounded-md bg-brass-500 text-[10px] font-bold text-ink-900">
              {t(dict, "common.brandMark")}
            </span>
            <span className="text-xs font-bold text-ink-900">{merchant.name}</span>
          </div>

          <h2 className="text-base font-bold text-ink-900">
            {qrType === "booking" ? "Scan to Book Appointment" : "Scan to Send an Enquiry"}
          </h2>
          <p className="mt-1 text-xs text-ink-600 max-w-xs">
            Open camera on any smartphone and point here to open our live scheduling catalog.
          </p>

          <div className="mt-5 rounded-2xl border-2 border-dashed border-brass-500/40 p-4 bg-paper-50/50">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrDataUrl}
              alt={`${merchant.name} QR Code`}
              className="w-56 h-56 rounded-xl shadow-xs"
            />
          </div>

          <p className="mt-4 font-mono text-xs text-ink-500 select-all break-all">
            {targetUrl}
          </p>

          <div className="mt-6 flex flex-wrap gap-3 w-full justify-center">
            <a
              href={qrDataUrl}
              download={`${merchant.slug}-${qrType}-qr.png`}
              className="inline-flex min-h-10 items-center justify-center rounded-xl bg-ink-900 text-paper-50 px-5 text-xs font-semibold hover:bg-ink-800 transition shadow-xs"
            >
              Download PNG
            </a>
            <a
              href={path}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-10 items-center justify-center rounded-xl border border-line-200 bg-white text-ink-900 px-4 text-xs font-medium hover:bg-paper-100 transition"
            >
              Open Page ↗
            </a>
          </div>
        </div>

        {/* Counter Instructions & Tips */}
        <div className="space-y-4">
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
              Copy this link directly to put in your WhatsApp Business profile or Instagram bio:
            </p>
            <div className="mt-3 rounded-xl bg-paper-100 p-2.5 text-xs font-mono text-ink-800 break-all select-all border border-line-200">
              {targetUrl}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
