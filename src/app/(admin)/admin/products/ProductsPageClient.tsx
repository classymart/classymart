"use client";

import { Suspense } from 'react';
import ProductsPageContent from './ProductsPageContent';
import { AdminTableSkeleton } from '@/components/skeletons/AdminTableSkeleton';
import type { AdminProductListRow } from '@/lib/catalog';

export default function ProductsPageClient({
  products,
  error,
}: {
  products: AdminProductListRow[];
  error: string | null;
}) {
  return (
    <div className="p-6">
      {/* useSearchParams (toast messages) needs a Suspense boundary. */}
      <Suspense fallback={<AdminTableSkeleton />}>
        <ProductsPageContent products={products} error={error} />
      </Suspense>
    </div>
  );
}
