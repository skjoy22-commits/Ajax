import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { getMerchantApiAccess } from "@/lib/merchant-auth";
import { oneOf } from "@/lib/api-validation";

export async function GET(request: Request) {
  const access = await getMerchantApiAccess("home");
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { searchParams } = new URL(request.url);
  const slug = searchParams.get("slug");
  const type = oneOf(searchParams.get("type") ?? "booking", ["booking", "enquiry"] as const);
  if (!slug || slug !== access.merchant.slug || !type) {
    return NextResponse.json({ error: "Invalid QR request" }, { status: 400 });
  }
  const origin = new URL(request.url).origin;
  const path = type === "enquiry" ? `/e/${slug}` : `/b/${slug}`;
  const filename = `${type}-qr-${slug}.png`;
  const buf = await QRCode.toBuffer(`${origin}${path}`, {
    width: 512,
    margin: 2,
    color: { dark: "#0b1f1a", light: "#faf8f2" },
  });
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
