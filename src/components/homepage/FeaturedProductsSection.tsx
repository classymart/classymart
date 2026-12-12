import Image from "next/image";
import Link from "next/link";
import { sanitizeImageUrl } from "@/lib/utils";
import type { Product } from "@/types/product";
import { FeaturedMarquee } from "./FeaturedMarquee";
import styles from "./featured-marquee.module.css";

interface FeaturedProductsSectionProps {
  products: Product[];
}

const MAX_PRODUCTS = 12;
const MIN_PER_HALF = 8; // enough to cover ultra-wide screens for a seamless loop
const TONES = 6;

interface CardProps {
  product: Product;
  index: number;
  /** Repeated / duplicated copy: hidden from assistive tech and not focusable. */
  decorative?: boolean;
  tilt?: boolean;
}

function FeaturedCard({ product, index, decorative = false, tilt = true }: CardProps) {
  const { name, slug, price, originalPrice, images } = product;
  const hasDiscount = !!originalPrice && originalPrice > price;

  return (
    <Link
      prefetch={false}
      href={`/products/${slug}`}
      className={`${styles.card} ${decorative ? styles.copy : ""}`}
      data-tone={index % TONES}
      data-tilt={tilt ? (index % 2 === 0 ? "a" : "b") : undefined}
      aria-label={`${name}, ৳ ${price}`}
      aria-hidden={decorative || undefined}
      tabIndex={decorative ? -1 : undefined}
    >
      <div className={styles.photo}>
        <Image
          src={sanitizeImageUrl(images.main)}
          alt={decorative ? "" : name}
          fill
          loading="lazy"
          sizes="(min-width: 1024px) 260px, 200px"
          className="object-cover"
        />
      </div>

      <div className="mx-auto mt-3 h-px w-4/5 bg-foreground/10" />

      <div className="px-1 pb-1 pt-3 text-center text-foreground">
        <h3 className="font-display text-base font-semibold leading-snug line-clamp-2 min-h-[2.75rem] lg:text-lg lg:min-h-[3.1rem]">
          {name}
        </h3>
        <p className="mt-1 text-sm tabular-nums tracking-wide">
          ৳ {price}
          {hasDiscount && (
            <span className="ml-2 text-foreground/70 line-through">৳ {originalPrice}</span>
          )}
        </p>
      </div>
    </Link>
  );
}

/** Featured products (admin "Featured product" checkbox), right below the hero. */
export function FeaturedProductsSection({ products }: FeaturedProductsSectionProps) {
  const base = (products ?? []).filter((p) => p?.slug && p.images?.main).slice(0, MAX_PRODUCTS);
  if (base.length === 0) return null;

  // Fewer than 3: a marquee would look broken, show a simple static row.
  const isStatic = base.length < 3;

  // One "half": the real products, repeated until it is wide enough to loop.
  const repeats = Math.ceil(MIN_PER_HALF / base.length);
  const half = Array.from({ length: repeats }, (_, r) => base.map((p) => ({ p, copy: r > 0 }))).flat();

  return (
    <section className={`${styles.palette} font-sans py-6 sm:py-8`}>
      <div className="container mx-auto px-4">
        <div className="flex items-end justify-between gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
              <span className="h-px w-7 bg-primary" aria-hidden />
              Featured
            </div>
            <h2
              className="font-display font-bold leading-tight text-foreground"
              style={{ fontSize: "clamp(2rem, 3.2vw, 2.75rem)" }}
            >
              Best Collection
            </h2>
          </div>
          <Link
            prefetch={false}
            href="/collections/all"
            className="shrink-0 text-sm font-semibold text-foreground underline-offset-4 hover:underline"
          >
            View all →
          </Link>
        </div>
      </div>

      {isStatic ? (
        <div className={`${styles.staticRow} container mx-auto px-4`}>
          {base.map((p, i) => (
            <FeaturedCard key={p.id} product={p} index={i} tilt={false} />
          ))}
        </div>
      ) : (
        <FeaturedMarquee count={half.length}>
          <div className={styles.half}>
            {half.map(({ p, copy }, i) => (
              <FeaturedCard key={`a-${p.id}-${i}`} product={p} index={i} decorative={copy} />
            ))}
          </div>
          {/* Identical second half makes the -50% loop seamless. */}
          <div className={`${styles.half} ${styles.copy}`} aria-hidden="true">
            {half.map(({ p }, i) => (
              <FeaturedCard key={`b-${p.id}-${i}`} product={p} index={i} decorative />
            ))}
          </div>
        </FeaturedMarquee>
      )}
    </section>
  );
}
