import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const lang = url.searchParams.get("lang") === "bn" ? "bn" : "en";
  let redirectUrl = new URL("/merchant", req.url);
  const referer = req.headers.get("referer");
  if (referer) {
    try {
      const candidate = new URL(referer, req.url);
      if (candidate.origin === url.origin) redirectUrl = candidate;
    } catch {
      // Keep safe default.
    }
  }
  const response = NextResponse.redirect(redirectUrl);
  response.cookies.set("ajax-locale", lang, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}
