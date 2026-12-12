import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toQueryString, type ParsedCollectionQuery } from "@/lib/collectionQuery";

interface PaginationProps {
  basePath: string;
  query: ParsedCollectionQuery;
  totalPages: number;
}

function pageList(current: number, total: number): Array<number | "gap"> {
  const wanted = new Set([1, total, current - 1, current, current + 1]);
  const pages = Array.from(wanted)
    .filter((n) => n >= 1 && n <= total)
    .sort((a, b) => a - b);
  const out: Array<number | "gap"> = [];
  pages.forEach((n, i) => {
    if (i > 0 && n - pages[i - 1] > 1) out.push("gap");
    out.push(n);
  });
  return out;
}

const item =
  "flex h-11 min-w-11 items-center justify-center rounded-full border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground";

/** Server-rendered pagination: plain links, so back button and sharing just work. */
export function Pagination({ basePath, query, totalPages }: PaginationProps) {
  if (totalPages <= 1) return null;
  const href = (page: number) => `${basePath}${toQueryString({ ...query, page })}`;
  const { page } = query;

  return (
    <nav aria-label="Pagination" className="mt-10 flex flex-wrap items-center justify-center gap-2 font-sans">
      {page > 1 ? (
        <Link prefetch={false} href={href(page - 1)} className={`${item} border-border bg-card text-foreground hover:bg-accent`} rel="prev" aria-label="Previous page">
          <ChevronLeft size={18} aria-hidden />
        </Link>
      ) : null}
      {pageList(page, totalPages).map((n, i) =>
        n === "gap" ? (
          <span key={`gap-${i}`} className="px-1 text-muted-foreground" aria-hidden>
            …
          </span>
        ) : (
          <Link
            prefetch={false}
            key={n}
            href={href(n)}
            aria-current={n === page ? "page" : undefined}
            aria-label={`Page ${n}`}
            className={`${item} ${
              n === page
                ? "border-foreground bg-foreground text-background"
                : "border-border bg-card text-foreground hover:bg-accent"
            }`}
          >
            {n}
          </Link>
        )
      )}
      {page < totalPages ? (
        <Link prefetch={false} href={href(page + 1)} className={`${item} border-border bg-card text-foreground hover:bg-accent`} rel="next" aria-label="Next page">
          <ChevronRight size={18} aria-hidden />
        </Link>
      ) : null}
    </nav>
  );
}
