import { Suspense } from 'react';
import AdminOrdersPageClient from './AdminOrdersPageClient';
import { AdminTableSkeleton } from '@/components/skeletons/AdminTableSkeleton';
import { requireAdminPage } from '@/lib/auth/requireAdmin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function AdminOrdersPage() {
  await requireAdminPage();
  return (
    <Suspense fallback={<div className="p-6"><AdminTableSkeleton /></div>}>
      <AdminOrdersPageClient />
    </Suspense>
  );
}
