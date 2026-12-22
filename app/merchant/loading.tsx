export default function MerchantLoading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading merchant workspace">
      <div className="h-44 animate-pulse rounded-3xl border border-white/[0.07] bg-white/[0.035]" />
      <div className="h-32 animate-pulse rounded-2xl border border-white/[0.07] bg-white/[0.03]" />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-32 animate-pulse rounded-2xl border border-white/[0.07] bg-white/[0.03]" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="h-64 animate-pulse rounded-2xl border border-white/[0.07] bg-white/[0.03]" />
        <div className="h-64 animate-pulse rounded-2xl border border-white/[0.07] bg-white/[0.03]" />
      </div>
    </div>
  );
}
