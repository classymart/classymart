import { requireAdminPage } from '@/lib/auth/requireAdmin';
import { getAdminProductList } from '@/lib/catalog';
import ProductsPageClient from './ProductsPageClient';

export const dynamic = 'force-dynamic';

export default async function ProductsPage() {
  await requireAdminPage();
  // Fetched on the server and only the columns the list shows.
  const { products, error } = await getAdminProductList();
  return <ProductsPageClient products={products} error={error} />;
}
