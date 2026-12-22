import { NextResponse } from "next/server";
import { getMerchantApiAccess } from "@/lib/merchant-auth";

/**
 * Local disconnect only. Ajax deletes its stored token and cancels queued
 * targets; it does not revoke the whole provider app permission, which could
 * break other merchants/accounts sharing the same provider user. The account
 * owner can remove Ajax in the platform's own settings.
 */
export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const access = await getMerchantApiAccess("social");
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const { error } = await access.supabase.rpc("social_disconnect_connection", { p_connection_id: id });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, localOnly: true });
}
