import { NextResponse } from "next/server";
import { getMerchantApiAccess } from "@/lib/merchant-auth";

/**
 * Rotate the integration secret. The database stores only a SHA-256 hash;
 * the new plaintext is returned once to the authenticated owner and is
 * never rendered into the settings page or stored in plaintext.
 */
export async function POST() {
  const access = await getMerchantApiAccess("settings");
  if (!access || access.role !== "owner") {
    return NextResponse.json(
      { error: "Only the business owner can rotate the integration secret." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }
  const { supabase, merchant } = access;
  const { data, error } = await supabase.rpc("rotate_integration_key", {
    p_merchant_id: merchant.id,
  });
  const integrationKey =
    typeof data === "string" ? data : (data as { integration_key?: string } | null)?.integration_key;
  if (error || !integrationKey) {
    return NextResponse.json(
      { error: "Secure key rotation is not configured yet." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
  return NextResponse.json(
    { integrationKey },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}
