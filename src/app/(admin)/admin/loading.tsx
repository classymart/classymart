// Shown while any admin page without its own loading.tsx is rendering.
// Shaped like the dashboard: title, three stat cards, two quick links.
export default function AdminLoading() {
  return (
    <div className="animate-pulse space-y-6" role="status" aria-label="Loading">
      <div className="mb-6 h-9 w-56 rounded bg-white/10" />
      <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex items-center space-x-4 rounded-lg border border-white/10 bg-white/5 p-6">
            <div className="h-14 w-14 rounded-full bg-white/10" />
            <div className="flex-1 space-y-2">
              <div className="h-3 w-24 rounded bg-white/10" />
              <div className="h-6 w-32 rounded bg-white/10" />
            </div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="h-20 rounded-lg border border-white/10 bg-white/5" />
        <div className="h-20 rounded-lg border border-white/10 bg-white/5" />
      </div>
    </div>
  );
}
