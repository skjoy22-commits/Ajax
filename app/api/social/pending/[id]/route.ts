import { NextResponse } from "next/server";
import { getMerchantApiAccess } from "@/lib/merchant-auth";


export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const access = await getMerchantApiAccess("social");
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const { data, error } = await access.supabase.rpc("social_select_pending_account", { p_pending_id: id });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, connectionId: data });
}
