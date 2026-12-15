import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import QRCode from "qrcode";

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");

  const { searchParams } = new URL(request.url);
  const slug = searchParams.get("slug");
  const type = searchParams.get("type") || "booking"; // "booking" | "enquiry"
  if (!slug) return new Response("missing slug", { status: 400 });

  const { data: merchant } = await supabase
    .from("merchants")
    .select("id")
    .eq("slug", slug)
    .eq("owner_email", user.email.toLowerCase())
    .maybeSingle();
  if (!merchant) return new Response("not found", { status: 404 });

  const origin = new URL(request.url).origin;
  const path = type === "enquiry" ? `/e/${slug}` : `/b/${slug}`;
  const filename = type === "enquiry" ? `enquiry-qr-${slug}.png` : `booking-qr-${slug}.png`;

  const buf = await QRCode.toBuffer(`${origin}${path}`, {
    width: 512,
    margin: 2,
    color: { dark: "#0b1f1a", light: "#faf8f2" },
  });
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
