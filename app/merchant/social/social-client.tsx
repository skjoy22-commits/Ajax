"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { isoToDhakaLocal, type SocialPlatform } from "@/lib/social";

export interface ConnectionRow {
  id: string; platform: SocialPlatform; display_name: string; username: string | null;
  avatar_url: string | null; status: string; scopes: string[]; token_expires_at: string | null;
  last_sync_at: string | null; last_error_message: string | null; account_type: string;
}
export interface PendingRow {
  id: string; platform: SocialPlatform; display_name: string; username: string | null;
  avatar_url: string | null; account_type: string;
}
export interface AssetRow {
  storage_path: string; public_url: string; media_type: "image" | "video" | "document";
  mime_type: string; file_name: string; size_bytes: number;
}
export interface TargetRow {
  id: string; connection_id: string; platform: SocialPlatform; status: string;
  provider_post_url: string | null; last_error_message: string | null; attempts: number;
}
export interface PostRow {
  id: string; title: string; caption: string; link_url: string | null; hashtags: string[];
  status: string; approval_status: string; scheduled_at: string | null; created_at: string;
  assets: AssetRow[]; targets: TargetRow[]; variants: Partial<Record<SocialPlatform, string>>;
}
interface Props {
  merchantId: string; businessName: string; role: string; locale: "bn" | "en";
  setup: { meta: boolean; linkedin: boolean; encryption: boolean; scheduler: boolean };
  connections: ConnectionRow[]; pending: PendingRow[]; posts: PostRow[];
  planLabel: string; channelLimit: number; notice: string | null; isPlatformAdmin: boolean;
}

const PLATFORM_META: Record<SocialPlatform, { label: string; color: string; connect: string; hintBn: string; hintEn: string }> = {
  facebook: { label: "Facebook Page", color: "bg-[#1877F2]", connect: "/api/social/oauth/meta/start", hintBn: "আপনার ব্যবসার Facebook Page-এ পোস্ট করুন", hintEn: "Post to your business Facebook Page" },
  instagram: { label: "Instagram", color: "bg-gradient-to-tr from-amber-500 via-pink-600 to-purple-600", connect: "/api/social/oauth/meta/start", hintBn: "Business/Creator account, Page-এর সঙ্গে যুক্ত থাকতে হবে", hintEn: "Business/Creator account linked to a Page" },
  linkedin: { label: "LinkedIn", color: "bg-[#0A66C2]", connect: "/api/social/oauth/linkedin/start", hintBn: "Profile বা Company Page-এ পোস্ট করুন", hintEn: "Post to profile or Company Page" },
};
const inputCls = "min-h-11 w-full rounded-xl border border-white/20 bg-[#0b100e] px-3 py-2 text-base text-white placeholder:text-zinc-300 focus:border-brass-400 focus:outline-none sm:text-sm";
const btnCls = "inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-xs font-black transition disabled:opacity-70";
const cardCls = "rounded-3xl border border-white/[0.08] bg-[#101613]/95 p-4 shadow-[0_18px_50px_rgba(0,0,0,0.22)] sm:p-5";

function statusTone(status: string) {
  if (status === "published" || status === "connected" || status === "approved") return "border-emerald-400/35 bg-emerald-400/10 text-emerald-200";
  if (status === "failed" || status === "expired" || status === "revoked" || status === "rejected") return "border-red-400/35 bg-red-400/10 text-red-200";
  if (status === "scheduled" || status === "publishing" || status === "pending" || status === "partial") return "border-amber-400/35 bg-amber-400/10 text-amber-200";
  return "border-white/15 bg-white/[0.05] text-zinc-300";
}

export function SocialClient(props: Props) {
  const bn = props.locale === "bn";
  const L = (b: string, e: string) => (bn ? b : e);
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<"month" | "week" | "list">("list");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(props.notice);
  const [editing, setEditing] = useState<PostRow | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [hashtags, setHashtags] = useState("");
  const [scheduledLocal, setScheduledLocal] = useState("");
  const [needsApproval, setNeedsApproval] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [variants, setVariants] = useState<Partial<Record<SocialPlatform, string>>>({});
  const [assets, setAssets] = useState<AssetRow[]>([]);

  const connected = props.connections.filter((c) => c.status === "connected");
  const internalReady = props.setup.encryption && props.setup.scheduler;
  const setupPending = !props.setup.meta || !props.setup.linkedin || !internalReady;
  const platformGuidance: Record<SocialPlatform, { ready: boolean; statusBn: string; statusEn: string; nextBn: string; nextEn: string }> = {
    facebook: {
      ready: props.setup.meta && internalReady,
      statusBn: props.setup.meta ? "Meta অ্যাপ যুক্ত হয়েছে" : "Meta অ্যাপ ও অনুমোদন বাকি",
      statusEn: props.setup.meta ? "Meta app configured" : "Meta app and approval pending",
      nextBn: "Ajax admin Meta Business app, Facebook Login ও প্রয়োজনীয় App Review শেষ করলে Connect বোতাম চালু হবে। তারপর আপনি নিজের Facebook দিয়ে লগইন করে ব্যবসার Page বেছে নেবেন।",
      nextEn: "Connect activates after the Ajax admin finishes the Meta Business app, Facebook Login and required App Review. You will then sign in with Facebook and choose your business Page.",
    },
    instagram: {
      ready: props.setup.meta && internalReady,
      statusBn: props.setup.meta ? "Meta অ্যাপ যুক্ত হয়েছে" : "একই Meta অ্যাপের অনুমোদন বাকি",
      statusEn: props.setup.meta ? "Meta app configured" : "Same Meta app approval pending",
      nextBn: "Facebook-এর একই Meta সেটআপ শেষ হলে Connect চালু হবে। Instagram Business/Creator অ্যাকাউন্টটি Facebook Page-এর সঙ্গে যুক্ত থাকতে হবে; তারপর লগইন করে অ্যাকাউন্ট বেছে নেবেন।",
      nextEn: "Connect activates with the same Meta setup as Facebook. Your Instagram Business/Creator account must be linked to a Facebook Page; then sign in and choose it.",
    },
    linkedin: {
      ready: props.setup.linkedin && internalReady,
      statusBn: props.setup.linkedin ? "LinkedIn অ্যাপ যুক্ত হয়েছে" : "LinkedIn অ্যাপ সেটআপ বাকি",
      statusEn: props.setup.linkedin ? "LinkedIn app configured" : "LinkedIn app setup pending",
      nextBn: "Ajax admin LinkedIn app-এর অনুমতি ও নিরাপদ সংযোগ চালু করলে Connect বোতাম আসবে। তারপর আপনি LinkedIn দিয়ে লগইন করে profile বেছে নেবেন। Company Page-এর জন্য আলাদা LinkedIn অনুমোদন লাগতে পারে।",
      nextEn: "Connect activates after the Ajax admin enables the LinkedIn app and secure connection. You will then sign in with LinkedIn and choose your profile. Company Page access may need separate LinkedIn approval.",
    },
  };
  const filtered = useMemo(() => props.posts.filter((post) => {
    if (statusFilter !== "all" && post.status !== statusFilter) return false;
    const hay = `${post.title} ${post.caption} ${post.hashtags.join(" ")}`.toLowerCase();
    return hay.includes(search.toLowerCase());
  }), [props.posts, search, statusFilter]);

  const calendarDays = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), view === "month" ? 1 : now.getDate() - now.getDay());
    const count = view === "month" ? 42 : 7;
    return Array.from({ length: count }, (_, i) => {
      const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const key = day.toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
      return {
        key, label: day.toLocaleDateString(bn ? "bn-BD" : "en-GB", { day: "numeric", month: "short", timeZone: "Asia/Dhaka" }),
        posts: filtered.filter((p) => p.scheduled_at && new Date(p.scheduled_at).toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }) === key),
      };
    });
  }, [filtered, view, bn]);

  function openEditor(post?: PostRow) {
    setEditing(post ?? null);
    setTitle(post?.title ?? ""); setCaption(post?.caption ?? ""); setLinkUrl(post?.link_url ?? "");
    setHashtags(post?.hashtags.map((h) => `#${h}`).join(" ") ?? "");
    setScheduledLocal(isoToDhakaLocal(post?.scheduled_at));
    setNeedsApproval(props.role !== "owner" || post?.approval_status === "pending");
    setSelected(post?.targets.map((t) => t.connection_id) ?? connected.map((c) => c.id));
    setVariants(post?.variants ?? {}); setAssets(post?.assets ?? []);
    setShowEditor(true);
  }

  async function uploadFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy("upload");
    try {
      const supabase = createClient();
      const uploaded: AssetRow[] = [];
      for (const file of Array.from(files).slice(0, 10)) {
        if (file.size > 100 * 1024 * 1024) throw new Error(`${file.name}: 100 MB limit`);
        const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
        const path = `${props.merchantId}/${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase.storage.from("social-media").upload(path, file, { contentType: file.type, upsert: false });
        if (error) throw error;
        const { data } = supabase.storage.from("social-media").getPublicUrl(path);
        uploaded.push({
          storage_path: path, public_url: data.publicUrl,
          media_type: file.type.startsWith("video/") ? "video" : file.type === "application/pdf" ? "document" : "image",
          mime_type: file.type, file_name: file.name, size_bytes: file.size,
        });
      }
      setAssets((prev) => [...prev, ...uploaded].slice(0, 10));
      setToast(L("মিডিয়া আপলোড হয়েছে।", "Media uploaded."));
    } catch (error) {
      setToast(error instanceof Error ? error.message : L("আপলোড ব্যর্থ হয়েছে।", "Upload failed."));
    } finally { setBusy(null); if (fileRef.current) fileRef.current.value = ""; }
  }

  async function save(status: "draft" | "scheduled" | "publish") {
    setBusy(status);
    try {
      const response = await fetch("/api/social/posts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editing?.id, title, caption, linkUrl, hashtags, scheduledLocal, status,
          approval: needsApproval ? "pending" : "approved", connectionIds: selected, variants, assets,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "Save failed");
      setShowEditor(false);
      setToast(status === "publish"
        ? L("পোস্ট পাঠানো হয়েছে। ফলাফল নিচে দেখুন।", "Publish sent. See results below.")
        : status === "scheduled" ? L("ক্যালেন্ডারে শিডিউল হয়েছে।", "Scheduled in calendar.")
        : L("খসড়া সংরক্ষিত হয়েছে।", "Draft saved."));
      router.refresh();
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Save failed");
    } finally { setBusy(null); }
  }

  async function postAction(post: PostRow, action: string) {
    if (action === "delete" && !window.confirm(L("এই পোস্ট মুছে ফেলবেন?", "Delete this post?"))) return;
    setBusy(`${post.id}:${action}`);
    try {
      const response = action === "delete"
        ? await fetch(`/api/social/posts/${post.id}`, { method: "DELETE" })
        : await fetch(`/api/social/posts/${post.id}`, {
            method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }),
          });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "Action failed");
      setToast(data.message ?? L("সম্পন্ন হয়েছে।", "Done."));
      router.refresh();
    } catch (error) { setToast(error instanceof Error ? error.message : "Action failed"); }
    finally { setBusy(null); }
  }

  async function selectPending(id: string) {
    setBusy(id);
    const response = await fetch(`/api/social/pending/${id}`, { method: "POST" });
    const data = await response.json().catch(() => ({}));
    setBusy(null);
    setToast(response.ok ? L("অ্যাকাউন্ট সংযুক্ত হয়েছে।", "Account connected.") : data.error ?? "Connect failed");
    router.refresh();
  }
  async function disconnect(connection: ConnectionRow) {
    if (!window.confirm(L(
      `${connection.display_name} সংযোগ বিচ্ছিন্ন করবেন? Ajax-এ সংরক্ষিত টোকেন মুছে যাবে; প্ল্যাটফর্মের অনুমতি বাতিল করতে ওই প্ল্যাটফর্মের সেটিংস থেকে Ajax সরান।`,
      `Disconnect ${connection.display_name}? Ajax deletes its stored token; remove Ajax in the platform settings to revoke platform permission.`
    ))) return;
    setBusy(connection.id);
    const response = await fetch(`/api/social/connections/${connection.id}`, { method: "DELETE" });
    setBusy(null);
    setToast(response.ok ? L("সংযোগ বিচ্ছিন্ন হয়েছে, Ajax-এর টোকেন মুছে গেছে।", "Disconnected; Ajax token deleted.") : L("বিচ্ছিন্ন করা যায়নি।", "Disconnect failed."));
    router.refresh();
  }

  return (
    <div className="space-y-4 text-zinc-100 sm:space-y-5">
      <header className="relative overflow-hidden rounded-3xl border border-white/[0.09] bg-gradient-to-br from-[#151d18] via-[#101613] to-[#0b100e] p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-brass-500/10 blur-3xl" aria-hidden="true" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] font-black uppercase tracking-[0.18em] text-brass-300">Social &amp; Content Calendar</p>
            <h1 className="mt-2 text-2xl font-black tracking-tight text-white sm:text-3xl">
              {L("এক জায়গা থেকে সব সোশ্যাল পোস্ট", "All social posts, one place")}
            </h1>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-zinc-300">
              {props.businessName} · {props.planLabel} · {L(`সর্বোচ্চ ${props.channelLimit}টি সংযুক্ত অ্যাকাউন্ট`, `Up to ${props.channelLimit} connected accounts`)} · Asia/Dhaka
            </p>
          </div>
          <button type="button" onClick={() => openEditor()} className={`${btnCls} bg-[#e5c15c] text-[#171106] hover:bg-[#f0d27a]`}>
            + {L("নতুন পোস্ট", "New post")}
          </button>
        </div>
      </header>

      {toast ? <div role="status" className="rounded-2xl border border-brass-500/35 bg-brass-500/10 px-4 py-3 text-xs font-semibold text-[#fff3c4]">{toast}</div> : null}
      <section id="social-setup-guide" aria-labelledby="social-setup-title"
        className={`scroll-mt-24 rounded-3xl border p-5 shadow-[0_18px_50px_rgba(0,0,0,0.28)] sm:p-6 ${setupPending ? "border-amber-300/60 bg-[#2b2110] text-[#fff8e1]" : "border-emerald-300/50 bg-[#10251b] text-[#ecfdf5]"}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <p className={`text-[11px] font-black uppercase tracking-[0.18em] ${setupPending ? "text-amber-200" : "text-emerald-200"}`}>
              {setupPending ? L("কানেক্ট এখনো চালু হয়নি", "Connect is not active yet") : L("কানেক্ট করার জন্য প্রস্তুত", "Ready to connect")}
            </p>
            <h2 id="social-setup-title" className="mt-2 text-xl font-black leading-snug text-white sm:text-2xl">
              {setupPending
                ? L("আগে Ajax admin-কে Meta ও LinkedIn অ্যাপ চালু করতে হবে", "The Ajax admin must activate the Meta and LinkedIn apps first")
                : L("নিচের কার্ড থেকে আপনার অ্যাকাউন্ট কানেক্ট করুন", "Connect your account from a card below")}
            </h2>
            <p className={`mt-2 text-sm leading-relaxed ${setupPending ? "text-amber-50" : "text-emerald-50"}`}>
              {setupPending
                ? L("এটি আপনার Facebook, Instagram বা LinkedIn পাসওয়ার্ড দেওয়ার জায়গা নয়। Ajax-এর পক্ষ থেকে একবার অফিসিয়াল developer app ও প্ল্যাটফর্ম অনুমোদন শেষ হলে প্রতিটি কার্ডে Connect বোতাম নিজে থেকেই চালু হবে। তখন আপনি নিজের অ্যাকাউন্টে লগইন করে অনুমতি দেবেন এবং কোন Page/profile ব্যবহার হবে তা বেছে নেবেন।",
                    "Do not enter a Facebook, Instagram or LinkedIn password here. Once Ajax completes its official developer apps and platform approvals, each card's Connect button will activate. You will then sign in to your own account, grant permission and choose the Page/profile.")
                : L("Connect চাপলে সংশ্লিষ্ট প্ল্যাটফর্মের নিরাপদ লগইন পেজ খুলবে। অনুমতি দেওয়ার পর Ajax-এ ফিরে Page/profile বেছে নিন। পাসওয়ার্ড Ajax-এ সংরক্ষণ করা হয় না।",
                    "Connect opens the platform's secure sign-in page. After granting permission, return to Ajax and choose the Page/profile. Ajax does not store your password.")}
            </p>
          </div>
          <span className={`rounded-full px-3 py-1.5 text-xs font-black ${setupPending ? "bg-amber-300 text-[#451a03]" : "bg-emerald-300 text-[#052e16]"}`}>
            {setupPending ? L("Admin setup বাকি", "Admin setup pending") : L("Connect চালু", "Connect active")}
          </span>
        </div>

        <ol className="mt-5 grid gap-3 text-sm md:grid-cols-4">
          {[
            [L("১. Ajax admin setup", "1. Ajax admin setup"), setupPending ? L("Meta/LinkedIn developer app ও প্রয়োজনীয় review শেষ হবে।", "Meta/LinkedIn developer apps and required reviews are completed.") : L("সম্পন্ন হয়েছে।", "Completed.")],
            [L("২. Connect বোতাম চালু", "2. Connect activates"), setupPending ? L("Setup শেষ হলেই কার্ডে Connect দেখা যাবে।", "Connect appears on the card when setup is complete.") : L("নিচের কার্ডে এখনই দেখা যাচ্ছে।", "It is available on the cards below.")],
            [L("৩. নিজের অ্যাকাউন্টে অনুমতি", "3. Authorize your account"), L("প্ল্যাটফর্মের নিজের পেজে লগইন করে Page/profile বেছে নিন।", "Sign in on the platform's own page and choose the Page/profile.")],
            [L("৪. পোস্ট ও শিডিউল", "4. Post and schedule"), L("এখনই খসড়া বানানো যাবে; কানেক্টের পর publish/schedule চালু হবে।", "Drafts work now; publishing/scheduling activates after connection.")],
          ].map(([title, body]) => (
            <li key={title} className="rounded-2xl border border-white/20 bg-black/25 p-4">
              <strong className="block text-white">{title}</strong>
              <span className="mt-1 block leading-relaxed text-zinc-100">{body}</span>
            </li>
          ))}
        </ol>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {(Object.keys(platformGuidance) as SocialPlatform[]).map((platform) => {
            const guide = platformGuidance[platform];
            return (
              <div key={platform} className="rounded-2xl border border-white/20 bg-black/25 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-white">{PLATFORM_META[platform].label}</strong>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-black ${guide.ready ? "bg-emerald-300 text-[#052e16]" : "bg-amber-300 text-[#451a03]"}`}>
                    {guide.ready ? L("Connect প্রস্তুত", "Ready to connect") : L("অপেক্ষমাণ", "Waiting")}
                  </span>
                </div>
                <p className="mt-2 text-sm font-bold text-white">{bn ? guide.statusBn : guide.statusEn}</p>
                <p className="mt-1 text-sm leading-relaxed text-zinc-100">{bn ? guide.nextBn : guide.nextEn}</p>
              </div>
            );
          })}
        </div>

        {!internalReady ? (
          <p className="mt-4 rounded-2xl border border-amber-200/40 bg-black/25 px-4 py-3 text-sm font-semibold leading-relaxed text-amber-50">
            {L("নিরাপদ টোকেন সংরক্ষণ ও নির্ধারিত সময়ে পোস্ট পাঠানোর অভ্যন্তরীণ সেটআপও Ajax admin-কে সম্পন্ন করতে হবে। কোনো secret বা token আপনাকে এখানে বসাতে হবে না।",
               "The Ajax admin must also finish secure token storage and scheduled-publishing setup. You do not need to enter any secret or token here.")}
          </p>
        ) : null}

        <div className="mt-5 flex flex-wrap gap-3">
          {setupPending && props.isPlatformAdmin ? (
            <a href="/admin/integrations" className={`${btnCls} bg-[#f8fafc] text-[#111827] hover:bg-white`}>
              {L("Admin setup status ও ধাপ দেখুন", "View admin setup status and steps")} →
            </a>
          ) : setupPending ? (
            <a href="/merchant/support" className={`${btnCls} bg-[#f8fafc] text-[#111827] hover:bg-white`}>
              {L("Ajax support-কে জিজ্ঞেস করুন", "Ask Ajax support")} →
            </a>
          ) : null}
          <button type="button" onClick={() => openEditor()} className={`${btnCls} border border-white/40 bg-black/20 text-white hover:bg-black/35`}>
            {L("এখন খসড়া তৈরি করুন", "Create a draft now")}
          </button>
        </div>
        {setupPending && !props.isPlatformAdmin ? (
          <p className="mt-3 text-sm font-semibold text-amber-50">
            {L("আপনার এখন কিছু করার দরকার নেই। Ajax admin setup শেষ করলে এই পেজেই Connect বোতাম চালু হবে; ততক্ষণ খসড়া ও ক্যালেন্ডার ব্যবহার করুন।",
               "You do not need to do anything now. Connect will activate on this page after Ajax admin setup; use drafts and the calendar meanwhile.")}
          </p>
        ) : null}
      </section>

      {props.pending.length ? (
        <section className={cardCls} aria-label="Select account">
          <h2 className="text-sm font-extrabold text-white">{L("কোন অ্যাকাউন্ট সংযুক্ত করবেন?", "Which account should Ajax connect?")}</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {props.pending.map((account) => (
              <button key={account.id} type="button" disabled={busy === account.id} onClick={() => selectPending(account.id)}
                className="flex min-h-11 items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.035] p-3 text-left hover:border-brass-400/50 disabled:opacity-70">
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-black text-white ${PLATFORM_META[account.platform].color}`}>
                  {account.platform === "linkedin" ? "in" : account.platform === "instagram" ? "◎" : "f"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-white">{account.display_name}</span>
                  <span className="block truncate text-[11px] text-zinc-300">{PLATFORM_META[account.platform].label}{account.username ? ` · @${account.username}` : ""}</span>
                </span>
                <span className="text-xs font-black text-brass-300">{L("সংযুক্ত করুন", "Connect")} →</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <section className="grid gap-3 md:grid-cols-3" aria-label="Social connections">
        {(Object.keys(PLATFORM_META) as SocialPlatform[]).map((platform) => {
          const meta = PLATFORM_META[platform];
          const accounts = props.connections.filter((c) => c.platform === platform && c.status !== "revoked");
          const guide = platformGuidance[platform];
          const ready = guide.ready;
          return (
            <article key={platform} className={cardCls}>
              <div className="flex items-center gap-3">
                <span className={`flex h-11 w-11 items-center justify-center rounded-2xl text-base font-black text-white ${meta.color}`}>
                  {platform === "linkedin" ? "in" : platform === "instagram" ? "◎" : "f"}
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-extrabold text-white">{meta.label}</h2>
                  <p className="text-[11px] leading-snug text-zinc-300">{bn ? meta.hintBn : meta.hintEn}</p>
                </div>
              </div>
              <div className="mt-4 space-y-2">
                {accounts.length ? accounts.map((connection) => (
                  <div key={connection.id} className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate text-xs font-bold text-white">{connection.display_name}</span>
                      <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-black ${statusTone(connection.status)}`}>{connection.status}</span>
                    </div>
                    <p className="mt-1 truncate text-[11px] text-zinc-300">
                      {connection.username ? `@${connection.username} · ` : ""}
                      {connection.token_expires_at ? `${L("মেয়াদ", "Expires")} ${new Date(connection.token_expires_at).toLocaleDateString(bn ? "bn-BD" : "en-GB")}` : L("টোকেন সক্রিয়", "Token active")}
                    </p>
                    {connection.last_error_message ? <p className="mt-1 text-[11px] text-red-200">{connection.last_error_message}</p> : null}
                    <div className="mt-2 flex gap-2">
                      <a href={meta.connect} className="inline-flex min-h-11 items-center rounded-lg px-2 text-[11px] font-black text-brass-300">{L("আবার সংযুক্ত করুন", "Reconnect")}</a>
                      <button type="button" disabled={busy === connection.id} onClick={() => disconnect(connection)}
                        className="inline-flex min-h-11 items-center rounded-lg px-2 text-[11px] font-black text-red-300 disabled:opacity-70">
                        {L("বিচ্ছিন্ন করুন", "Disconnect")}
                      </button>
                    </div>
                  </div>
                )) : (
                  <div className={`rounded-2xl border p-3.5 ${ready ? "border-emerald-300/40 bg-emerald-400/10" : "border-amber-300/50 bg-[#2b2110]"}`}>
                    <p className="text-xs font-black text-white">
                      {ready ? L("এখনো সংযুক্ত নয় — Connect চাপলেই শুরু হবে।", "Not connected yet — press Connect to begin.") : (bn ? guide.statusBn : guide.statusEn)}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-100">
                      {ready
                        ? L("প্ল্যাটফর্মের নিরাপদ পেজে লগইন করে অনুমতি দিন, তারপর Page/profile বেছে নিন।", "Sign in on the platform's secure page, grant permission, then choose the Page/profile.")
                        : (bn ? guide.nextBn : guide.nextEn)}
                    </p>
                  </div>
                )}
              </div>
              {ready ? (
                <a href={meta.connect} className={`${btnCls} mt-4 w-full bg-[#f8fafc] text-[#111827] hover:bg-white`}>
                  {L("সংযুক্ত করুন", "Connect")} {meta.label} →
                </a>
              ) : (
                <a href={props.isPlatformAdmin ? "/admin/integrations" : "#social-setup-guide"}
                  className={`${btnCls} mt-4 w-full border border-amber-300/70 bg-amber-300 text-[#451a03] hover:bg-amber-200`}
                  aria-label={`${meta.label}: ${L("Connect এখনো চালু হয়নি; কারণ ও পরের ধাপ দেখুন", "Connect is not active yet; view the reason and next step")}`}>
                  {props.isPlatformAdmin
                    ? L("Connect চালু করতে admin ধাপ দেখুন", "View admin steps to activate Connect")
                    : L("Connect কেন চালু হয়নি দেখুন", "Why Connect is not active yet")} →
                </a>
              )}
            </article>
          );
        })}
      </section>

      <section className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-white">{L("কন্টেন্ট ক্যালেন্ডার", "Content calendar")}</h2>
            <p className="text-[11px] text-zinc-300">{L("খসড়া, শিডিউল, প্রকাশিত ও ব্যর্থ—সব এক জায়গায়।", "Drafts, scheduled, published and failed in one place.")}</p>
          </div>
          <div className="flex rounded-xl border border-white/10 bg-white/[0.03] p-1" role="tablist" aria-label="Calendar view">
            {(["month", "week", "list"] as const).map((item) => (
              <button key={item} type="button" role="tab" aria-selected={view === item} onClick={() => setView(item)}
                className={`min-h-11 rounded-lg px-3 text-xs font-black capitalize ${view === item ? "bg-[#e5c15c] text-[#171106]" : "text-zinc-300"}`}>
                {item === "month" ? L("মাস", "Month") : item === "week" ? L("সপ্তাহ", "Week") : L("তালিকা", "List")}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_180px]">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={L("পোস্ট খুঁজুন…", "Search posts…")} className={inputCls} />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={inputCls} aria-label="Status filter">
            <option value="all">{L("সব অবস্থা", "All statuses")}</option>
            {["draft", "scheduled", "publishing", "published", "partial", "failed", "cancelled"].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        {view !== "list" ? (
          <div className={`mt-4 grid gap-2 ${view === "month" ? "grid-cols-2 sm:grid-cols-4 lg:grid-cols-7" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-7"}`}>
            {calendarDays.map((day) => (
              <div key={day.key} className="min-h-28 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-2.5">
                <p className="text-[11px] font-black text-zinc-300">{day.label}</p>
                <div className="mt-2 space-y-1.5">
                  {day.posts.map((post) => (
                    <button key={post.id} type="button" onClick={() => openEditor(post)}
                      className="block min-h-11 w-full rounded-lg border border-brass-500/25 bg-brass-500/10 px-2 py-1.5 text-left text-[11px] font-bold leading-snug text-[#fff3c4]">
                      {post.scheduled_at ? new Date(post.scheduled_at).toLocaleTimeString(bn ? "bn-BD" : "en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dhaka" }) : ""} {post.title || post.caption.slice(0, 42) || L("পোস্ট", "Post")}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        <div className="mt-4 space-y-3">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/10 p-8 text-center">
              <p className="text-sm font-bold text-white">{L("এখনো কোনো পোস্ট নেই", "No posts yet")}</p>
              <p className="mt-1 text-xs text-zinc-300">{L("প্রথম খসড়া তৈরি করুন; অ্যাকাউন্ট সংযুক্ত হলে সরাসরি প্রকাশ বা শিডিউল করা যাবে।", "Create your first draft; publish or schedule once an account is connected.")}</p>
              <button type="button" onClick={() => openEditor()} className={`${btnCls} mt-4 bg-[#e5c15c] text-[#171106]`}>+ {L("নতুন পোস্ট", "New post")}</button>
            </div>
          ) : filtered.map((post) => (
            <article key={post.id} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="min-w-0 truncate text-sm font-extrabold text-white">{post.title || L("শিরোনামহীন পোস্ট", "Untitled post")}</h3>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-black ${statusTone(post.status)}`}>{post.status}</span>
                    {post.approval_status === "pending" ? <span className={`rounded-full border px-2 py-0.5 text-[10px] font-black ${statusTone("pending")}`}>{L("অনুমোদন বাকি", "Approval pending")}</span> : null}
                  </div>
                  <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs leading-relaxed text-zinc-300">{post.caption}</p>
                  <p className="mt-2 text-[11px] text-zinc-300">
                    {post.scheduled_at ? `${L("শিডিউল", "Scheduled")} ${new Date(post.scheduled_at).toLocaleString(bn ? "bn-BD" : "en-GB", { timeZone: "Asia/Dhaka" })}` : L("খসড়া", "Draft")}
                    {post.assets.length ? ` · ${post.assets.length} ${L("মিডিয়া", "media")}` : ""}
                  </p>
                  {post.assets[0]?.media_type === "image" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={post.assets[0].public_url} alt="" className="mt-3 h-36 w-full rounded-xl object-cover sm:w-64" />
                  ) : null}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {post.targets.map((target) => (
                      <span key={target.id} className={`rounded-full border px-2.5 py-1 text-[10px] font-black ${statusTone(target.status)}`}>
                        {PLATFORM_META[target.platform].label}: {target.status}
                        {target.provider_post_url ? <> · <a className="underline" href={target.provider_post_url} target="_blank" rel="noreferrer">{L("দেখুন", "View")}</a></> : null}
                      </span>
                    ))}
                  </div>
                  {post.targets.filter((t) => t.last_error_message).map((target) => (
                    <p key={target.id} className="mt-2 text-[11px] leading-relaxed text-red-200">{PLATFORM_META[target.platform].label}: {target.last_error_message}</p>
                  ))}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1 border-t border-white/[0.06] pt-3">
                {["draft", "scheduled", "cancelled"].includes(post.status) ? (
                  <button type="button" onClick={() => openEditor(post)} className="min-h-11 rounded-lg px-3 text-xs font-black text-brass-300">{L("সম্পাদনা", "Edit")}</button>
                ) : null}
                {post.approval_status === "pending" && props.role === "owner" ? (
                  <button type="button" disabled={busy === `${post.id}:approve`} onClick={() => postAction(post, "approve")} className="min-h-11 rounded-lg px-3 text-xs font-black text-emerald-300 disabled:opacity-70">{L("অনুমোদন", "Approve")}</button>
                ) : null}
                {["failed", "partial"].includes(post.status) ? (
                  <button type="button" disabled={busy === `${post.id}:retry`} onClick={() => postAction(post, "retry")} className="min-h-11 rounded-lg px-3 text-xs font-black text-amber-300 disabled:opacity-70">{L("আবার চেষ্টা", "Retry")}</button>
                ) : null}
                <button type="button" disabled={busy === `${post.id}:duplicate`} onClick={() => postAction(post, "duplicate")} className="min-h-11 rounded-lg px-3 text-xs font-black text-zinc-300 disabled:opacity-70">{L("কপি", "Duplicate")}</button>
                {["draft", "scheduled", "failed"].includes(post.status) ? (
                  <button type="button" disabled={busy === `${post.id}:cancel`} onClick={() => postAction(post, "cancel")} className="min-h-11 rounded-lg px-3 text-xs font-black text-zinc-300 disabled:opacity-70">{L("বাতিল", "Cancel")}</button>
                ) : null}
                {["draft", "scheduled", "cancelled"].includes(post.status) ? (
                  <button type="button" disabled={busy === `${post.id}:delete`} onClick={() => postAction(post, "delete")} className="min-h-11 rounded-lg px-3 text-xs font-black text-red-300 disabled:opacity-70">{L("মুছুন", "Delete")}</button>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      </section>

      {showEditor ? (
        <div className="fixed inset-0 z-50 flex items-end bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:justify-center sm:p-4" role="dialog" aria-modal="true" aria-label="Post editor">
          <div className="max-h-[96dvh] w-full max-w-4xl overflow-y-auto rounded-t-3xl border border-white/10 bg-[#111713] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-black text-white">{editing ? L("পোস্ট সম্পাদনা", "Edit post") : L("নতুন পোস্ট", "New post")}</h2>
              <button type="button" onClick={() => setShowEditor(false)} className="min-h-11 min-w-11 rounded-xl bg-white/[0.05] text-lg text-white" aria-label="Close">×</button>
            </div>
            <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_300px]">
              <div className="space-y-3">
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={L("শিরোনাম (ঐচ্ছিক)", "Title (optional)")} className={inputCls} />
                <textarea value={caption} onChange={(e) => setCaption(e.target.value)} rows={6}
                  placeholder={L("ক্যাপশন লিখুন…", "Write your caption…")} className={`${inputCls} resize-y`} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://…" className={inputCls} inputMode="url" />
                  <input value={hashtags} onChange={(e) => setHashtags(e.target.value)} placeholder="#offer #dhaka" className={inputCls} />
                </div>
                <details className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-3">
                  <summary className="min-h-11 cursor-pointer text-xs font-black text-zinc-200">{L("প্ল্যাটফর্ম অনুযায়ী আলাদা ক্যাপশন", "Per-platform captions")}</summary>
                  <div className="mt-2 space-y-2">
                    {(Object.keys(PLATFORM_META) as SocialPlatform[]).map((platform) => (
                      <label key={platform} className="block text-[11px] font-bold text-zinc-300">
                        {PLATFORM_META[platform].label}
                        <textarea value={variants[platform] ?? ""} rows={3}
                          onChange={(e) => setVariants((prev) => ({ ...prev, [platform]: e.target.value }))}
                          placeholder={L("খালি রাখলে মূল ক্যাপশন যাবে", "Leave empty to use main caption")}
                          className={`${inputCls} mt-1 resize-y`} />
                      </label>
                    ))}
                  </div>
                </details>
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-3">
                  <p className="text-xs font-black text-white">{L("ছবি / ভিডিও / PDF", "Image / video / PDF")}</p>
                  <input ref={fileRef} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm,application/pdf"
                    className="hidden" onChange={(e) => uploadFiles(e.target.files)} />
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" disabled={busy === "upload"} onClick={() => fileRef.current?.click()}
                      className={`${btnCls} bg-[#f8fafc] text-[#111827] hover:bg-white disabled:opacity-70`}>
                      {busy === "upload" ? L("আপলোড হচ্ছে…", "Uploading…") : L("মিডিয়া আপলোড", "Upload media")}
                    </button>
                  </div>
                  {assets.length ? (
                    <ul className="mt-3 space-y-2">
                      {assets.map((asset, index) => (
                        <li key={`${asset.storage_path}-${index}`} className="flex items-center gap-3 rounded-xl bg-white/[0.04] p-2">
                          {asset.media_type === "image" ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={asset.public_url} alt="" className="h-12 w-12 rounded-lg object-cover" />
                          ) : <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-white/[0.06] text-xs font-black">{asset.media_type}</span>}
                          <span className="min-w-0 flex-1 truncate text-xs text-zinc-300">{asset.file_name || asset.public_url}</span>
                          <button type="button" onClick={() => setAssets((prev) => prev.filter((_, i) => i !== index))}
                            className="min-h-11 px-2 text-xs font-black text-red-300">{L("সরান", "Remove")}</button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <p className="mt-2 text-[11px] leading-relaxed text-zinc-300">
                    {L("আপলোড করা মিডিয়া প্রকাশের জন্য পাবলিক লিংকে থাকে; সংবেদনশীল ফাইল আপলোড করবেন না।", "Uploaded media uses a public link for publishing; do not upload sensitive files.")}
                  </p>
                </div>
                <label className="block text-xs font-bold text-zinc-300">
                  {L("শিডিউল সময় (Asia/Dhaka)", "Schedule time (Asia/Dhaka)")}
                  <input type="datetime-local" value={scheduledLocal} onChange={(e) => setScheduledLocal(e.target.value)} className={`${inputCls} mt-1`} />
                </label>
                <label className="flex min-h-11 items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] px-3 text-xs font-bold text-zinc-200">
                  <input type="checkbox" checked={props.role !== "owner" || needsApproval} disabled={props.role !== "owner"}
                    onChange={(e) => setNeedsApproval(e.target.checked)} className="h-5 w-5 accent-amber-400" />
                  {props.role !== "owner"
                    ? L("Manager পোস্টে owner অনুমোদন বাধ্যতামূলক", "Owner approval is required for manager posts")
                    : L("প্রকাশের আগে owner অনুমোদন লাগবে", "Require owner approval before publishing")}
                </label>
              </div>
              <aside className="space-y-3">
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-3">
                  <p className="text-xs font-black text-white">{L("কোথায় পোস্ট যাবে?", "Publish to")}</p>
                  <div className="mt-2 space-y-2">
                    {connected.length ? connected.map((connection) => (
                      <label key={connection.id} className="flex min-h-11 items-center gap-3 rounded-xl bg-white/[0.04] px-3 text-xs font-bold text-zinc-100">
                        <input type="checkbox" checked={selected.includes(connection.id)}
                          onChange={(e) => setSelected((prev) => e.target.checked ? [...prev, connection.id] : prev.filter((id) => id !== connection.id))}
                          className="h-5 w-5 accent-amber-400" />
                        <span className="min-w-0 flex-1 truncate">{connection.display_name}</span>
                        <span className="text-[10px] uppercase text-zinc-300">{connection.platform}</span>
                      </label>
                    )) : <p className="text-[11px] leading-relaxed text-zinc-300">{L("আগে একটি অ্যাকাউন্ট সংযুক্ত করুন। খসড়া এখনই সংরক্ষণ করা যাবে।", "Connect an account first. You can still save a draft.")}</p>}
                  </div>
                </div>
                <div className="rounded-2xl border border-white/[0.08] bg-black/30 p-3">
                  <p className="text-[10px] font-black uppercase tracking-wider text-zinc-300">{L("প্রিভিউ", "Preview")}</p>
                  <p className="mt-2 text-xs font-bold text-white">{props.businessName}</p>
                  <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-zinc-300">{caption || L("ক্যাপশন এখানে দেখাবে…", "Caption preview…")}</p>
                  {linkUrl ? <p className="mt-1 break-all text-[11px] text-brass-300">{linkUrl}</p> : null}
                  {hashtags ? <p className="mt-1 text-[11px] text-zinc-300">{hashtags}</p> : null}
                  {assets[0]?.media_type === "image" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={assets[0].public_url} alt="" className="mt-3 aspect-square w-full rounded-xl object-cover" />
                  ) : assets[0] ? <p className="mt-3 rounded-xl bg-white/[0.05] p-4 text-center text-xs font-bold">{assets[0].media_type}: {assets[0].file_name}</p> : null}
                </div>
              </aside>
            </div>
            <div className="sticky bottom-0 mt-5 flex flex-wrap gap-2 border-t border-white/[0.08] bg-[#111713] pt-4">
              <button type="button" disabled={Boolean(busy)} onClick={() => save("draft")} className={`${btnCls} border border-white/15 text-white disabled:opacity-70`}>
                {L("খসড়া সংরক্ষণ", "Save draft")}
              </button>
              <button type="button" disabled={Boolean(busy) || !scheduledLocal} onClick={() => save("scheduled")} className={`${btnCls} bg-[#f8fafc] text-[#111827] hover:bg-white disabled:opacity-70`}>
                {L("শিডিউল করুন", "Schedule")}
              </button>
              <button type="button" disabled={Boolean(busy) || selected.length === 0} onClick={() => save("publish")} className={`${btnCls} bg-[#e5c15c] text-[#171106] hover:bg-[#f0d27a] disabled:opacity-70`}>
                {busy === "publish" ? L("প্রকাশ হচ্ছে…", "Publishing…") : L("এখনই প্রকাশ", "Publish now")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
