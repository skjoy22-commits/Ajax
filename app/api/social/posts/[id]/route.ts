import { NextResponse } from "next/server";
import { getMerchantApiAccess } from "@/lib/merchant-auth";

const noStore = { "Cache-Control": "private, no-store" };

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const access = await getMerchantApiAccess("social");
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: noStore });
  const { id } = await ctx.params;
  const body = await request.json().catch(() => ({})) as { action?: string };
  const { data: post, error: postError } = await access.supabase.from("social_posts")
    .select("id,status,approval_status").eq("id", id).eq("merchant_id", access.merchant.id).maybeSingle();
  if (postError) return NextResponse.json({ error: postError.message }, { status: 400, headers: noStore });
  if (!post) return NextResponse.json({ error: "Post not found" }, { status: 404, headers: noStore });

  if (body.action === "approve") {
    if (access.role !== "owner") {
      return NextResponse.json({ error: "Only the owner can approve." }, { status: 403, headers: noStore });
    }
    if (["publishing", "published", "partial"].includes(post.status)) {
      return NextResponse.json({ error: "This post is already publishing or published." }, { status: 409, headers: noStore });
    }
    const { data, error } = await access.supabase.from("social_posts").update({
      approval_status: "approved", approved_by_email: access.email, approved_at: new Date().toISOString(),
    }).eq("id", id).eq("merchant_id", access.merchant.id).select("id,approval_status");
    if (error) return NextResponse.json({ error: error.message }, { status: 400, headers: noStore });
    if (!data?.length || data[0].approval_status !== "approved") {
      return NextResponse.json({ error: "Approval did not apply." }, { status: 409, headers: noStore });
    }
    return NextResponse.json({ ok: true }, { headers: noStore });
  }
  if (body.action === "cancel") {
    const { error } = await access.supabase.rpc("social_cancel_post", { p_post_id: id });
    if (error) return NextResponse.json({ error: error.message }, { status: 409, headers: noStore });
    return NextResponse.json({ ok: true }, { headers: noStore });
  }
  if (body.action === "retry") {
    // Requeues only failed targets (partial posts keep published targets and
    // full attempt history). Manual retry is the outcome_unknown path: the
    // merchant checks the provider account first.
    const { data, error } = await access.supabase.rpc("social_retry_post", { p_post_id: id });
    if (error) return NextResponse.json({ error: error.message }, { status: 409, headers: noStore });
    return NextResponse.json(
      { ok: true, requeued: data, message: "Retry queued for the next scheduler run." },
      { headers: noStore }
    );
  }
  if (body.action === "duplicate") {
    const { data, error } = await access.supabase.rpc("social_duplicate_post", { p_post_id: id });
    if (error || !data) {
      return NextResponse.json({ error: error?.message ?? "Duplicate failed" }, { status: 400, headers: noStore });
    }
    return NextResponse.json({ ok: true, postId: data }, { headers: noStore });
  }
  return NextResponse.json({ error: "Unknown action" }, { status: 400, headers: noStore });
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const access = await getMerchantApiAccess("social");
  if (!access) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: noStore });
  const { id } = await ctx.params;
  const { data: post, error: postError } = await access.supabase.from("social_posts")
    .select("id,status").eq("id", id).eq("merchant_id", access.merchant.id).maybeSingle();
  if (postError) return NextResponse.json({ error: postError.message }, { status: 400, headers: noStore });
  if (!post) return NextResponse.json({ error: "Post not found" }, { status: 404, headers: noStore });
  if (!["draft", "scheduled", "cancelled"].includes(post.status)) {
    return NextResponse.json(
      { error: "Posts with publishing history are kept. Duplicate it if you need a new draft." },
      { status: 409, headers: noStore }
    );
  }
  const { data, error } = await access.supabase.from("social_posts").delete()
    .eq("id", id).eq("merchant_id", access.merchant.id).select("id");
  if (error) return NextResponse.json({ error: error.message }, { status: 400, headers: noStore });
  if (!data?.length) return NextResponse.json({ error: "Delete did not apply." }, { status: 409, headers: noStore });
  return NextResponse.json({ ok: true }, { headers: noStore });
}
