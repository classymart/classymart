import { ProductGridSkeleton } from "@/components/collections/ProductGridSkeleton";

export default function Loading() {
  return (
    <main className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="mb-6 h-11 w-full max-w-md animate-pulse rounded-full bg-muted" />
        <div className="mb-8 h-10 w-56 animate-pulse rounded bg-muted" />
        <ProductGridSkeleton />
      </div>
    </main>
  );
}
