import { requireAdminPage } from '@/lib/auth/requireAdmin';
import ProductPageClient from './ProductPageClient';

export const dynamic = 'force-dynamic';

export default async function ProductPage() {
  await requireAdminPage();
  return <ProductPageClient />;
}
