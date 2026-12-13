import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const lang = url.searchParams.get("lang") === "bn" ? "bn" : "en";
  const referer = req.headers.get("referer") || "/merchant";

  // Redirect back to referring page or /merchant
  const redirectUrl = referer.startsWith("http") ? referer : new URL(referer, req.url).toString();
  const response = NextResponse.redirect(redirectUrl);

  response.cookies.set("ajax-locale", lang, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });

  return response;
}
