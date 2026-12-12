import Link from "next/link";
import type { Category } from "@/lib/catalog";

interface CategoryPillLinksProps {
  categories: Pick<Category, "slug" | "name">[];
  /** Highlighted pill: a category slug, or "all". Omit for no highlight. */
  activeSlug?: string;
  /** Show an "All" pill first (collection pages). */
  includeAll?: boolean;
  /** Show a trailing "See all" link (homepage). */
  seeAll?: boolean;
  /** Appended to each link, e.g. "?sort=price-asc". */
  querySuffix?: string;
  ariaLabel?: string;
  className?: string;
}

const base =
  "flex h-11 shrink-0 snap-start items-center whitespace-nowrap rounded-full border px-5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background";
const idle = "border-border bg-card text-foreground hover:bg-accent";
const active = "border-foreground bg-foreground text-background";

/**
 * Category links from the database. One scrollable row on mobile (no wrapping,
 * hidden scrollbar), centred and wrapping on desktop.
 */
export function CategoryPillLinks({
  categories,
  activeSlug,
  includeAll = false,
  seeAll = false,
  querySuffix = "",
  ariaLabel = "Shop by category",
  className = "",
}: CategoryPillLinksProps) {
  if (categories.length === 0 && !includeAll) return null;

  return (
    <nav aria-label={ariaLabel} className={`font-sans ${className}`}>
      <ul className="flex snap-x gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex-wrap lg:justify-center lg:overflow-visible lg:px-0">
        {includeAll && (
          <li className="shrink-0">
            <Link
              prefetch={false}
              href={`/collections/all${querySuffix}`}
              className={`${base} ${activeSlug === "all" ? active : idle}`}
              aria-current={activeSlug === "all" ? "page" : undefined}
            >
              All
            </Link>
          </li>
        )}
        {categories.map((c) => (
          <li key={c.slug} className="shrink-0">
            <Link
              prefetch={false}
              href={`/collections/${c.slug}${querySuffix}`}
              className={`${base} ${activeSlug === c.slug ? active : idle}`}
              aria-current={activeSlug === c.slug ? "page" : undefined}
            >
              {c.name}
            </Link>
          </li>
        ))}
        {seeAll && (
          <li className="shrink-0">
            <Link
              prefetch={false}
              href="/collections/all"
              className="flex h-11 shrink-0 items-center whitespace-nowrap px-3 text-sm font-semibold text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground"
            >
              See all →
            </Link>
          </li>
        )}
      </ul>
    </nav>
  );
}
