export default function AdminOrderDetailsLoading() {
  return (
    <div className="max-w-3xl animate-pulse space-y-5 p-4 md:p-6" role="status" aria-label="Loading order">
      <div className="h-5 w-32 rounded bg-white/10" />
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <div className="h-8 w-44 rounded bg-white/10" />
          <div className="h-4 w-32 rounded bg-white/10" />
        </div>
        <div className="h-6 w-20 rounded-full bg-white/10" />
      </div>
      <div className="space-y-3 rounded-xl border border-white/10 bg-white/5 p-4">
        <div className="h-4 w-20 rounded bg-white/10" />
        <div className="h-5 w-40 rounded bg-white/10" />
        <div className="h-7 w-48 rounded bg-white/10" />
        <div className="h-4 w-full rounded bg-white/10" />
      </div>
      <div className="rounded-xl border border-white/10 bg-white/5 p-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex gap-3 py-3">
            <div className="h-24 w-24 shrink-0 rounded-lg bg-white/10" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-2/3 rounded bg-white/10" />
              <div className="h-3 w-1/3 rounded bg-white/10" />
              <div className="h-3 w-1/2 rounded bg-white/10" />
              <div className="h-4 w-24 rounded bg-white/10" />
            </div>
          </div>
        ))}
      </div>
      <div className="space-y-2 rounded-xl border border-white/10 bg-white/5 p-4">
        <div className="h-4 w-full rounded bg-white/10" />
        <div className="h-4 w-full rounded bg-white/10" />
        <div className="h-5 w-full rounded bg-white/10" />
      </div>
    </div>
  );
}
