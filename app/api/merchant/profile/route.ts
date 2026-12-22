import { NextResponse } from "next/server";
import { getMerchantApiAccess } from "@/lib/merchant-auth";
import { cleanString } from "@/lib/api-validation";

export async function PATCH(request: Request) {
  const access = await getMerchantApiAccess("settings");
  if (!access || access.role !== "owner") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const mitraName = cleanString(body.mitra_name, 80);
  if (!mitraName) {
    return NextResponse.json({ error: "Invalid assistant name" }, { status: 400 });
  }
  const { error } = await access.supabase
    .from("merchants")
    .update({ metadata: { mitra_name: mitraName } })
    .eq("id", access.merchant.id);
  if (error) {
    return NextResponse.json(
      { error: "Assistant name storage is not configured yet." },
      { status: 503 }
    );
  }
  return NextResponse.json({ success: true, mitra_name: mitraName });
}
