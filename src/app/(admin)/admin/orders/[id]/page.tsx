import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowLeft, Phone } from "lucide-react";
import { requireAdminPage } from "@/lib/auth/requireAdmin";
import { getAdminOrderDetails } from "@/lib/adminOrders";
import { orderStatusBadgeClass, orderStatusLabel } from "@/lib/orderStatus";
import { getOptimizedCloudinaryUrl, sanitizeImageUrl } from "@/lib/utils";

export const dynamic = "force-dynamic";

const taka = (n: number) =>
  `৳ ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function BackLink() {
  return (
    <Link
      href="/admin/orders"
      className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-primary hover:underline"
    >
      <ArrowLeft size={16} aria-hidden /> Back to orders
    </Link>
  );
}

export default async function AdminOrderDetailsPage({ params }: { params: { id: string } }) {
  // 1. Admin check FIRST. It redirects (login / home) before any order data is read.
  await requireAdminPage();
  // 2. Only then read the order. Bad or unknown id => plain 404, no details.
  const order = await getAdminOrderDetails(params.id);
  if (!order) notFound();

  const when = new Date(order.createdAt).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="max-w-3xl space-y-5 p-4 pb-12 md:p-6">
      <BackLink />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Order #{order.orderNumber}</h1>
          <p className="text-sm text-muted-foreground">{when}</p>
        </div>
        <span
          className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${orderStatusBadgeClass(order.status)}`}
        >
          {orderStatusLabel(order.status)}
        </span>
      </div>

      <section className="space-y-2 rounded-xl border border-white/10 bg-white/5 p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Customer</h2>
        <p className="font-semibold">{order.customerName || "—"}</p>
        {order.customerPhone ? (
          <a
            href={`tel:${order.customerPhone}`}
            className="inline-flex min-h-[44px] items-center gap-2 text-xl font-bold text-primary underline-offset-2 hover:underline"
          >
            <Phone size={20} aria-hidden />
            {order.customerPhone}
          </a>
        ) : (
          <p>—</p>
        )}
        <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[7rem_1fr]">
          <dt className="text-muted-foreground">Address</dt>
          <dd className="break-words">{order.customerAddress || "—"}</dd>
          <dt className="text-muted-foreground">District</dt>
          <dd>{order.customerCity || "—"}</dd>
          {order.customerEmail && (
            <>
              <dt className="text-muted-foreground">Email</dt>
              <dd className="break-all">{order.customerEmail}</dd>
            </>
          )}
        </dl>
      </section>

      <section className="rounded-xl border border-white/10 bg-white/5 p-4">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Items ({order.items.length})
        </h2>
        {order.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">No items were saved with this order.</p>
        ) : (
          <ul className="divide-y divide-white/10">
            {order.items.map((item, i) => (
              <li key={`${item.id ?? "item"}-${i}`} className="flex gap-3 py-3">
                <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-white/10">
                  <Image
                    src={
                      item.image
                        ? getOptimizedCloudinaryUrl(sanitizeImageUrl(item.image), { width: 200 })
                        : sanitizeImageUrl(null)
                    }
                    alt={item.name}
                    fill
                    sizes="96px"
                    className="object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1 text-sm">
                  {item.slug ? (
                    <Link href={`/products/${item.slug}`} className="font-medium text-primary hover:underline">
                      {item.name}
                    </Link>
                  ) : (
                    <p className="font-medium">{item.name}</p>
                  )}
                  {item.productMissing && <p className="text-xs text-muted-foreground">Product no longer available</p>}
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 text-muted-foreground">
                    {item.size && <span>Size: {item.size}</span>}
                    {item.colorName && (
                      <span className="inline-flex items-center gap-1.5">
                        {item.colorHex && (
                          <span
                            className="inline-block h-3 w-3 rounded-full border border-white/30"
                            style={{ backgroundColor: item.colorHex }}
                            aria-hidden
                          />
                        )}
                        {item.colorName}
                      </span>
                    )}
                  </p>
                  <p className="mt-1 text-muted-foreground">
                    {item.quantity} × {taka(item.price)}
                  </p>
                  <p className="font-semibold">{taka(item.price * item.quantity)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-1 rounded-xl border border-white/10 bg-white/5 p-4 text-sm">
        <p className="flex justify-between">
          <span className="text-muted-foreground">Subtotal</span>
          <span>{taka(order.subtotal)}</span>
        </p>
        <p className="flex justify-between">
          <span className="text-muted-foreground">Shipping</span>
          <span>{taka(order.shippingCost)}</span>
        </p>
        <p className="flex justify-between border-t border-white/10 pt-2 text-base font-bold">
          <span>Total</span>
          <span>{taka(order.totalAmount)}</span>
        </p>
      </section>

      <BackLink />
    </div>
  );
}
