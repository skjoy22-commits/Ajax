import { NextResponse } from "next/server";
import { getMerchantApiAccess } from "@/lib/merchant-auth";
import { cleanString } from "@/lib/api-validation";
import { encryptSecret } from "@/lib/secret-crypto";

async function getOwnerAccess() {
  const access = await getMerchantApiAccess("settings");
  return access?.role === "owner" ? access : null;
}

export async function GET() {
  const access = await getOwnerAccess();
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supabase, merchant } = access;
  const { data, error } = await supabase.rpc("get_google_calendar_status", {
    p_merchant_id: merchant.id,
  });
  if (error) {
    return NextResponse.json(
      { error: "Secure calendar storage is not configured yet." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
  const status = (data ?? {}) as Record<string, unknown>;
  return NextResponse.json(
    {
      calendar_id: status.calendar_id ?? "primary",
      sync_enabled: Boolean(status.sync_enabled),
      has_token: Boolean(status.has_token),
      updated_at: status.updated_at ?? null,
    },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}

export async function POST(request: Request) {
  const access = await getOwnerAccess();
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { supabase, merchant } = access;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const accessToken = cleanString(body.access_token, 4096);
  const encryptedToken = accessToken ? encryptSecret(accessToken) : null;
  if (accessToken && !encryptedToken) {
    return NextResponse.json(
      { error: "Secret encryption is not configured yet." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
  const { error } = await supabase.rpc("set_google_calendar_connection", {
    p_merchant_id: merchant.id,
    p_calendar_id: cleanString(body.calendar_id, 320) || "primary",
    p_sync_enabled: Boolean(body.sync_enabled),
    p_access_token: encryptedToken,
    p_clear_token: Boolean(body.clear_token),
  });
  if (error) {
    return NextResponse.json(
      { error: "Secure calendar storage is not configured yet." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
