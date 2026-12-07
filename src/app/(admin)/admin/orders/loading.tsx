import { AdminTableSkeleton } from "@/components/skeletons/AdminTableSkeleton";

export default function AdminOrdersLoading() {
  return (
    <div className="p-6" role="status" aria-label="Loading orders">
      <AdminTableSkeleton />
    </div>
  );
}
