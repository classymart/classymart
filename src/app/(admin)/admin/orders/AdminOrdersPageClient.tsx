'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Phone } from 'lucide-react';
import { AdminTableSkeleton } from '@/components/skeletons/AdminTableSkeleton';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { getAdminOrders, updateOrderStatus } from '@/actions/adminActions';
import { orderStatusBadgeClass, orderStatusLabel } from '@/lib/orderStatus';

interface OrderItem {
  id?: string;
  name?: string;
  price?: number;
  quantity?: number;
  size?: string;
  color?: string | { name: string; hex: string };
}

interface Order {
  id: string;
  customer_name: string;
  customer_phone: string;
  customer_address: string;
  customer_city: string;
  ordered_products: OrderItem[] | null;
  total_amount: number;
  order_status: string;
  created_at: string;
  order_number: number;
}

type Tab = 'all' | 'confirmed';

function OrderCard({
  order,
  busy,
  onConfirm,
  onUndo,
  onCancel,
}: {
  order: Order;
  busy: boolean;
  onConfirm: () => void;
  onUndo: () => void;
  onCancel: () => void;
}) {
  const items = Array.isArray(order.ordered_products) ? order.ordered_products : [];
  const status = order.order_status;
  const cancelled = status === 'cancelled';

  return (
    <article className="bg-white dark:bg-gray-800 shadow-md rounded-lg p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-bold text-gray-900 dark:text-white">অর্ডার #{order.order_number}</p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {new Date(order.created_at).toLocaleString('en-GB', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </p>
        </div>
        <span className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${orderStatusBadgeClass(status)}`}>
          {orderStatusLabel(status)}
        </span>
      </div>

      <a
        href={`tel:${order.customer_phone}`}
        className="flex items-center gap-2 text-xl font-bold text-primary underline-offset-2 hover:underline"
      >
        <Phone size={20} aria-hidden />
        {order.customer_phone}
      </a>

      <div className="text-sm text-gray-700 dark:text-gray-300">
        <p className="font-semibold">{order.customer_name}</p>
        <p>{order.customer_address}</p>
        <p>{order.customer_city}</p>
      </div>

      <ul className="text-sm divide-y divide-gray-200 dark:divide-gray-700 border-y border-gray-200 dark:border-gray-700">
        {items.map((item, i) => {
          const color = typeof item.color === 'string' ? item.color : item.color?.name;
          return (
            <li key={`${item.id ?? 'item'}-${i}`} className="py-2 flex justify-between gap-3">
              <span className="text-gray-800 dark:text-gray-200">
                {item.name ?? '—'}
                {(item.size || color) && (
                  <span className="text-gray-500 dark:text-gray-400">
                    {' '}({[item.size, color].filter(Boolean).join(', ')})
                  </span>
                )}
                <span className="text-gray-500 dark:text-gray-400"> × {item.quantity ?? 1}</span>
              </span>
              <span className="whitespace-nowrap">৳&nbsp;{((item.price ?? 0) * (item.quantity ?? 1)).toFixed(2)}</span>
            </li>
          );
        })}
      </ul>

      <p className="flex justify-between font-bold text-gray-900 dark:text-white">
        <span>মোট</span>
        <span>৳&nbsp;{(order.total_amount ?? 0).toFixed(2)}</span>
      </p>

      {!cancelled && (
        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          {status === 'confirmed' ? (
            <button
              type="button"
              disabled={busy}
              onClick={onUndo}
              className="flex-1 px-4 py-3 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-800 dark:text-gray-100 font-semibold disabled:opacity-50"
            >
              পেন্ডিং-এ ফিরিয়ে নিন
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={onConfirm}
              className="flex-1 px-4 py-3 rounded-lg bg-green-600 text-white font-semibold disabled:opacity-50"
            >
              কনফার্ম করুন
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="flex-1 px-4 py-3 rounded-lg bg-red-600 text-white font-semibold disabled:opacity-50"
          >
            বাতিল করুন
          </button>
        </div>
      )}

      <Link
        href={`/admin/orders/${order.id}`}
        className="flex min-h-[44px] w-full items-center justify-center rounded-lg border border-gray-300 dark:border-gray-600 px-4 py-3 font-semibold text-gray-800 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700"
      >
        Details
      </Link>
    </article>
  );
}

export default function AdminOrdersPageClient() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);

  const fetchOrders = useCallback(async () => {
    try {
      const { data, error } = await getAdminOrders('all');
      if (error) throw new Error(error);
      setOrders((data as Order[]) || []);
      setError(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const changeStatus = async (orderId: string, status: 'pending' | 'confirmed' | 'cancelled') => {
    setBusyId(orderId);
    setActionError(null);
    const formData = new FormData();
    formData.append('orderId', orderId);
    formData.append('status', status);
    const result = await updateOrderStatus(formData);
    if (!result.success) setActionError(result.error ?? 'Failed to update the order.');
    await fetchOrders();
    setBusyId(null);
  };

  if (isLoading) return <div className="p-6"><AdminTableSkeleton /></div>;
  if (error) return <p className="p-4 text-red-500">Error loading orders: {error}</p>;

  const visible = tab === 'confirmed' ? orders.filter((o) => o.order_status === 'confirmed') : orders;

  const tabClass = (t: Tab) =>
    `flex-1 sm:flex-none px-5 py-3 font-semibold border-b-2 ${
      tab === t
        ? 'border-primary text-primary'
        : 'border-transparent text-gray-500 dark:text-gray-400'
    }`;

  return (
    <div className="container mx-auto p-4 max-w-3xl">
      <h1 className="text-3xl font-bold mb-4">Orders</h1>

      <div role="tablist" className="flex border-b border-gray-200 dark:border-gray-700 mb-4">
        <button role="tab" aria-selected={tab === 'all'} className={tabClass('all')} onClick={() => setTab('all')}>
          সব অর্ডার
        </button>
        <button role="tab" aria-selected={tab === 'confirmed'} className={tabClass('confirmed')} onClick={() => setTab('confirmed')}>
          কনফার্মড অর্ডার
        </button>
      </div>

      {actionError && (
        <p role="alert" className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-500">
          {actionError}
        </p>
      )}

      <div className="space-y-4">
        {visible.length === 0 ? (
          <p className="p-8 text-center text-gray-500 dark:text-gray-400">কোনো অর্ডার নেই</p>
        ) : (
          visible.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              busy={busyId === order.id}
              onConfirm={() => changeStatus(order.id, 'confirmed')}
              onUndo={() => changeStatus(order.id, 'pending')}
              onCancel={() => setCancelTarget(order)}
            />
          ))
        )}
      </div>

      <AlertDialog open={!!cancelTarget} onOpenChange={(open) => !open && setCancelTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>অর্ডার #{cancelTarget?.order_number} বাতিল করবেন?</AlertDialogTitle>
            <AlertDialogDescription>
              বাতিল করলে পণ্যগুলো স্টকে ফেরত যাবে এবং এটি আর পূর্বাবস্থায় ফেরানো যাবে না।
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>না, থাক</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const target = cancelTarget;
                setCancelTarget(null);
                if (target) changeStatus(target.id, 'cancelled');
              }}
            >
              হ্যাঁ, বাতিল করুন
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
