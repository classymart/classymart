// Same layout as the products list: header bar, then the product card grid.
export default function AdminProductsLoading() {
  return (
    <div className="animate-pulse p-6" role="status" aria-label="Loading products">
      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
        <div className="mr-auto h-7 w-36 rounded bg-white/10" />
        <div className="h-10 w-full rounded-lg bg-white/10 sm:w-64" />
        <div className="h-10 w-32 rounded-lg bg-white/10" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={i} className="overflow-hidden rounded-xl border border-white/10 bg-white/5">
            <div className="aspect-square bg-white/10" />
            <div className="space-y-2 p-3">
              <div className="h-4 w-3/4 rounded bg-white/10" />
              <div className="h-3 w-1/3 rounded bg-white/10" />
              <div className="h-5 w-1/2 rounded bg-white/10" />
              <div className="h-10 rounded-lg bg-white/10" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
