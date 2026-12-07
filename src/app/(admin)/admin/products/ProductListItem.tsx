"use client";

import Link from "next/link";
import Image from "next/image";
import { useRef } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { deleteProduct } from "@/actions/productActions";
import { DeleteConfirmationDialog } from "@/components/admin/DeleteConfirmationDialog";
import { sanitizeImageUrl } from "@/lib/utils";
import type { AdminProductListRow } from "@/lib/catalog";

interface ProductListItemProps {
  product: AdminProductListRow;
}

const fmt = (n: unknown) => {
  const v = Number(n);
  return Number.isFinite(v) ? v.toLocaleString("en-US") : "0";
};

export function ProductListItem({ product }: ProductListItemProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const boundDeleteProduct = deleteProduct.bind(null, null);

  const stock = Number(product.stock) || 0;
  const original = Number(product.originalPrice) || 0;
  const price = Number(product.price) || 0;
  const imageSrc = sanitizeImageUrl(product.images.main);
  const stockClass =
    stock <= 0 ? "text-red-400" : stock <= 5 ? "text-amber-400" : "text-muted-foreground";
  const stockLabel = stock <= 0 ? "Out of stock" : stock <= 5 ? `Only ${stock} left` : `${stock} in stock`;

  // Where this product shows on the homepage.
  const isHero = !!product.isHero;
  const isFeatured = !!product.isFeatured;
  const heroMissingBanner = isHero && !product.heroImageDesktop;
  const hiddenOutOfStock = (isHero || isFeatured) && stock <= 0;

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-white/10 bg-white/5">
      <div className="relative aspect-square bg-white/5">
        <Image
          src={imageSrc}
          alt={product.name}
          fill
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
          className="object-cover"
        />
      </div>

      <div className="flex flex-1 flex-col gap-1 p-3">
        <h3 className="line-clamp-2 text-sm font-medium leading-snug">{product.name}</h3>
        {(isHero || isFeatured) && (
          <div className="flex flex-wrap gap-1" aria-label="Homepage placement">
            {isHero && !heroMissingBanner && (
              <span className="rounded-full bg-orange-500/20 px-2 py-0.5 text-[10px] font-semibold text-orange-300">
                Hero
              </span>
            )}
            {heroMissingBanner && (
              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                Hero · banner missing
              </span>
            )}
            {isFeatured && (
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                Featured
              </span>
            )}
            {hiddenOutOfStock && (
              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                Hidden · out of stock
              </span>
            )}
          </div>
        )}
        {product.category && (
          <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
            {product.category}
          </span>
        )}
        <div className="mt-1 flex items-baseline justify-between gap-2">
          <p className="font-heading font-bold">
            ৳{fmt(price)}
            {original > price && (
              <span className="ml-1.5 text-xs font-normal text-muted-foreground line-through">
                ৳{fmt(original)}
              </span>
            )}
          </p>
          <span className={`text-[11px] ${stockClass}`}>{stockLabel}</span>
        </div>

        <div className="mt-auto flex gap-2 pt-3">
          <Link
            href={`/admin/products/${product.slug}`}
            className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 text-xs font-medium hover:bg-white/10"
          >
            <Pencil size={14} />
            Edit
          </Link>

          <form ref={formRef} action={boundDeleteProduct}>
            <input type="hidden" name="productId" value={product.id} />
          </form>

          <DeleteConfirmationDialog onConfirm={() => formRef.current?.requestSubmit()}>
            <button
              type="button"
              aria-label={`Delete ${product.name}`}
              className="flex min-h-[40px] w-10 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-muted-foreground hover:bg-red-500/20 hover:text-red-400"
            >
              <Trash2 size={15} />
            </button>
          </DeleteConfirmationDialog>
        </div>
      </div>
    </div>
  );
}
