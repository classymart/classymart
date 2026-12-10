import { ProductCardSkeleton } from './ProductCardSkeleton';

export function HomepageSkeleton() {
  return (
    <div className="min-h-screen bg-background">
      {/* Hero banner placeholder (same ratio as the real hero) */}
      <div className="mx-auto max-w-[1680px] px-4 pt-3 lg:px-6 lg:pt-4">
        <div className="aspect-[4/3] max-h-[40svh] w-full animate-pulse rounded-2xl bg-muted lg:aspect-[3/1] lg:max-h-[55svh] lg:rounded-3xl" />
      </div>

      {/* Product grid */}
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-6 h-8 w-48 animate-pulse rounded bg-muted" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <ProductCardSkeleton key={index} />
          ))}
        </div>
      </div>
    </div>
  );
}
