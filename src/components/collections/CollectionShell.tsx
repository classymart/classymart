"use client";

import { useState, useTransition, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SlidersHorizontal, X } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/Sheet";
import {
  SORT_OPTIONS,
  formatPriceRange,
  hasActiveFilters,
  parseCollectionQuery,
  toQueryString,
  type ParsedCollectionQuery,
} from "@/lib/collectionQuery";

interface CollectionShellProps {
  sizeOptions: string[];
  total: number;
  from: number;
  to: number;
  children: ReactNode;
}

const field =
  "h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-foreground";

interface FilterFieldsProps {
  idPrefix: string;
  sizeOptions: string[];
  selectedSizes: string[];
  onToggleSize: (size: string) => void;
  minText: string;
  maxText: string;
  onMinChange: (v: string) => void;
  onMaxChange: (v: string) => void;
  /** Desktop only: apply price on button / Enter. The mobile sheet applies everything at once. */
  onApplyPrice?: () => void;
}

const digits = (v: string) => v.replace(/\D/g, "").slice(0, 8);

function FilterFields(p: FilterFieldsProps) {
  return (
    <div className="space-y-6">
      {p.sizeOptions.length > 0 && (
        <fieldset>
          <legend className="mb-3 text-sm font-semibold text-foreground">Size</legend>
          <div className="flex flex-wrap gap-2">
            {p.sizeOptions.map((size) => {
              const checked = p.selectedSizes.includes(size);
              return (
                <label
                  key={size}
                  className={`flex h-10 min-w-10 cursor-pointer items-center justify-center rounded-lg border px-3 text-sm transition-colors focus-within:ring-2 focus-within:ring-foreground ${
                    checked
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-background text-foreground hover:bg-secondary"
                  }`}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={checked}
                    onChange={() => p.onToggleSize(size)}
                  />
                  {size}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      <fieldset>
        <legend className="mb-3 text-sm font-semibold text-foreground">Price (৳)</legend>
        <div className="flex items-center gap-2">
          <input
            id={`${p.idPrefix}-min`}
            inputMode="numeric"
            aria-label="Minimum price"
            placeholder="Min"
            className={field}
            value={p.minText}
            onChange={(e) => p.onMinChange(digits(e.target.value))}
            onKeyDown={(e) => e.key === "Enter" && p.onApplyPrice?.()}
          />
          <span className="text-muted-foreground" aria-hidden>
            –
          </span>
          <input
            id={`${p.idPrefix}-max`}
            inputMode="numeric"
            aria-label="Maximum price"
            placeholder="Max"
            className={field}
            value={p.maxText}
            onChange={(e) => p.onMaxChange(digits(e.target.value))}
            onKeyDown={(e) => e.key === "Enter" && p.onApplyPrice?.()}
          />
        </div>
        {p.onApplyPrice && (
          <button
            type="button"
            onClick={p.onApplyPrice}
            className="mt-3 h-10 w-full rounded-lg border border-border text-sm font-medium text-foreground transition-colors hover:bg-secondary"
          >
            Apply price
          </button>
        )}
      </fieldset>
    </div>
  );
}

/** Desktop price inputs keep their own text; remounted (via key) when the URL changes. */
function DesktopFilters({
  q,
  sizeOptions,
  navigate,
}: {
  q: ParsedCollectionQuery;
  sizeOptions: string[];
  navigate: (next: Partial<ParsedCollectionQuery>) => void;
}) {
  const [minText, setMinText] = useState(q.min?.toString() ?? "");
  const [maxText, setMaxText] = useState(q.max?.toString() ?? "");
  return (
    <FilterFields
      idPrefix="d"
      sizeOptions={sizeOptions}
      selectedSizes={q.sizes}
      onToggleSize={(s) =>
        navigate({ sizes: q.sizes.includes(s) ? q.sizes.filter((x) => x !== s) : [...q.sizes, s] })
      }
      minText={minText}
      maxText={maxText}
      onMinChange={setMinText}
      onMaxChange={setMaxText}
      onApplyPrice={() =>
        navigate({ min: minText ? Number(minText) : null, max: maxText ? Number(maxText) : null })
      }
    />
  );
}

export function CollectionShell({ sizeOptions, total, from, to, children }: CollectionShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const q = parseCollectionQuery(searchParams);
  const filtersOn = hasActiveFilters(q);
  const activeCount = q.sizes.length + (q.min !== null || q.max !== null ? 1 : 0);

  // Mobile sheet draft: nothing is applied until "Show results".
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dSizes, setDSizes] = useState<string[]>([]);
  const [dMin, setDMin] = useState("");
  const [dMax, setDMax] = useState("");

  function navigate(next: Partial<ParsedCollectionQuery>) {
    const qs = toQueryString({ ...q, ...next, page: 1 });
    startTransition(() => {
      router.push(`${pathname}${qs}`, { scroll: false });
    });
  }

  function openSheet() {
    setDSizes(q.sizes);
    setDMin(q.min?.toString() ?? "");
    setDMax(q.max?.toString() ?? "");
    setSheetOpen(true);
  }

  function applySheet() {
    navigate({ sizes: dSizes, min: dMin ? Number(dMin) : null, max: dMax ? Number(dMax) : null });
    setSheetOpen(false);
  }

  const priceLabel = formatPriceRange(q.min, q.max);

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[220px_1fr]">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block" aria-label="Filters">
        <div className="sticky top-24">
          <h2 className="mb-5 font-display text-lg font-bold text-foreground">Filters</h2>
          <DesktopFilters
            key={`${q.min}-${q.max}`}
            q={q}
            sizeOptions={sizeOptions}
            navigate={navigate}
          />
        </div>
      </aside>

      <div className="min-w-0">
        {/* Toolbar */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={openSheet}
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground lg:hidden"
            >
              <SlidersHorizontal size={18} aria-hidden />
              Filters
              {activeCount > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs font-bold text-primary-foreground">
                  {activeCount}
                </span>
              )}
            </button>
            <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
              {total === 0
                ? "0 products"
                : `Showing ${from}–${to} of ${total} ${total === 1 ? "product" : "products"}`}
            </p>
          </div>

          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="hidden sm:inline">Sort by</span>
            <select
              value={q.sort}
              onChange={(e) => navigate({ sort: e.target.value as ParsedCollectionQuery["sort"] })}
              className="h-11 rounded-lg border border-border bg-card px-3 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-foreground"
              aria-label="Sort products"
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Active filter chips */}
        {filtersOn && (
          <div className="mb-5 flex flex-wrap items-center gap-2">
            {q.sizes.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => navigate({ sizes: q.sizes.filter((x) => x !== s) })}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-sm text-foreground hover:bg-secondary"
                aria-label={`Remove size ${s} filter`}
              >
                Size {s} <X size={14} aria-hidden />
              </button>
            ))}
            {priceLabel && (
              <button
                type="button"
                onClick={() => navigate({ min: null, max: null })}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-sm text-foreground hover:bg-secondary"
                aria-label="Remove price filter"
              >
                {priceLabel} <X size={14} aria-hidden />
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate({ sizes: [], min: null, max: null })}
              className="h-9 px-2 text-sm font-medium text-primary underline-offset-2 hover:underline"
            >
              Clear all
            </button>
          </div>
        )}

        <div aria-busy={pending} className={pending ? "opacity-60 transition-opacity" : "transition-opacity"}>
          {children}
        </div>
      </div>

      {/* Mobile filter sheet (bottom) */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          position="bottom"
          size="xl"
          className="max-h-[85svh] rounded-t-2xl border-t border-border p-0"
        >
          <SheetHeader className="px-5 pb-2 pt-5 text-left">
            <SheetTitle className="font-display text-xl">Filters</SheetTitle>
            <SheetDescription className="sr-only">Filter products by size and price</SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto px-5 pb-4">
            <FilterFields
              idPrefix="m"
              sizeOptions={sizeOptions}
              selectedSizes={dSizes}
              onToggleSize={(s) =>
                setDSizes((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]))
              }
              minText={dMin}
              maxText={dMax}
              onMinChange={setDMin}
              onMaxChange={setDMax}
            />
          </div>
          <div className="flex gap-3 border-t border-border bg-background px-5 py-4">
            <button
              type="button"
              onClick={() => {
                setDSizes([]);
                setDMin("");
                setDMax("");
              }}
              className="h-12 flex-1 rounded-full border border-border text-sm font-medium text-foreground"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={applySheet}
              className="h-12 flex-[2] rounded-full bg-foreground text-sm font-semibold text-background"
            >
              Show results
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
