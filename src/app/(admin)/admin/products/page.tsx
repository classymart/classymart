import { requireAdminPage } from '@/lib/auth/requireAdmin';
import ProductsPageClient from './ProductsPageClient';

export const dynamic = 'force-dynamic';

export default async function ProductsPage() {
  await requireAdminPage();
  return <ProductsPageClient />;
}
