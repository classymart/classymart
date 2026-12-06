"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ProductListItem } from "./ProductListItem";
import { Plus, Search } from "lucide-react";

export default function ProductsPageContent() {
  const searchParams = useSearchParams();
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  // Fetch products from API route
  useEffect(() => {
    async function fetchProducts() {
      try {
        const response = await fetch("/api/admin/products", {
          cache: 'no-store',
        });
        const result = await response.json();
        if (result.success) {
          setProducts(result.data);
        } else {
          console.error("API Error:", result.error);
          setError(result.error);
        }
      } catch (error: any) {
        console.error("Fetch error:", error);
        setError(error.message || "Failed to load products");
        toast.error("Failed to load products. Please refresh the page.");
      } finally {
        setLoading(false);
      }
    }
    fetchProducts();
  }, []);

  // Show toast notifications from URL params
  useEffect(() => {
    const success = searchParams.get("success");
    const urlError = searchParams.get("error");

    if (success) {
      toast.success(success);
      window.history.replaceState({}, "", "/admin/products");
    }
    if (urlError) {
      toast.error(urlError);
      window.history.replaceState({}, "", "/admin/products");
    }
  }, [searchParams]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-500 mx-auto mb-4"></div>
            <p className="text-gray-600 dark:text-gray-400">
              Loading products...
            </p>
          </div>
        </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <div className="text-red-500 text-5xl mb-4">⚠️</div>
            <h2 className="text-xl font-bold mb-2">Failed to Load Products</h2>
            <p className="text-gray-600 dark:text-gray-400 mb-4">{error}</p>
            <Button
              onClick={() => window.location.reload()}
              className="bg-green-500 text-black hover:bg-green-600"
            >
              Retry
            </Button>
          </div>
        </div>
    );
  }

  const q = query.trim().toLowerCase();
  const visible = q
    ? products.filter((p) =>
        `${p.name ?? ""} ${p.category ?? ""}`.toLowerCase().includes(q)
      )
    : products;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
        <h1 className="mr-auto text-xl font-bold md:text-2xl">
          Products <span className="text-sm font-normal text-muted-foreground">({products.length})</span>
        </h1>
        <div className="relative w-full sm:w-64 order-3 sm:order-none">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products…"
            aria-label="Search products"
            className="w-full min-h-[40px] rounded-lg border border-white/10 bg-white/5 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>
        <Link
          href="/admin/products/new"
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold text-black hover:bg-white/90"
        >
          <Plus size={16} />
          Add Product
        </Link>
      </div>

      {products.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/5 py-12 text-center">
          <p className="mb-4 text-muted-foreground">No products yet</p>
          <Link
            href="/admin/products/new"
            className="inline-flex min-h-[40px] items-center rounded-lg bg-white px-4 text-sm font-semibold text-black hover:bg-white/90"
          >
            Add Your First Product
          </Link>
        </div>
      ) : visible.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">No products match &ldquo;{query}&rdquo;.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {visible.map((product) => (
            <ProductListItem key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
