import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#080C0B] px-4 text-center text-zinc-100">
      <div className="mx-auto max-w-md rounded-2xl border border-white/[0.08] bg-[#121915]/90 p-8 shadow-2xl backdrop-blur-xl">
        <span className="flex h-12 w-12 mx-auto items-center justify-center rounded-2xl bg-brass-500/10 border border-brass-500/30 text-2xl font-black text-brass-400">
          404
        </span>
        <h1 className="mt-5 text-xl font-bold tracking-tight text-white">
          পাতাটি পাওয়া যায়নি (Page Not Found)
        </h1>
        <p className="mt-2 text-xs text-zinc-400 leading-relaxed">
          The page or store link you requested does not exist or may have been moved.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/merchant"
            className="w-full sm:w-auto inline-flex min-h-10 items-center justify-center rounded-xl metallic-brass-btn px-5 text-xs font-bold text-ink-950 transition hover:scale-[1.02]"
          >
            Dashboard
          </Link>
          <Link
            href="/"
            className="w-full sm:w-auto inline-flex min-h-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 px-5 text-xs font-semibold text-zinc-200 hover:text-white hover:bg-white/10 transition"
          >
            Home
          </Link>
        </div>
      </div>
    </main>
  );
}
