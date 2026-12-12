"use client";

import React, { useRef } from "react";
import Link from "next/link";
import useEmblaCarousel from "embla-carousel-react";
import { cloudinarySrcSet, getOptimizedCloudinaryUrl } from "@/lib/utils";
import type { HeroSlide } from "@/lib/catalog";
import { HeroCarouselControls } from "./HeroCarouselControls";
import { useHeroAutoplay } from "@/hooks/useHeroAutoplay";
import styles from "./hero.module.css";

interface HeroSectionProps {
  slides: HeroSlide[];
}

const DESKTOP_WIDTHS = [960, 1440, 1920];
const MOBILE_WIDTHS = [480, 720, 1080];

/** Shown when no product is flagged for the hero. No remote image, nothing to maintain. */
function HeroFallback() {
  return (
    <section className={`${styles.hero} font-sans`} aria-label="Welcome">
      <div className="px-4 lg:px-0">
        <div className={`${styles.frame} ${styles.fallback}`}>
          <h1 className="font-display text-4xl font-bold text-foreground lg:text-6xl">
            Classy Mart
          </h1>
          <p className="text-sm text-muted-foreground lg:text-base">
            Premium men&apos;s fashion, delivered across Bangladesh.
          </p>
          <Link
            prefetch={false}
            href="/collections/all"
            className="rounded-full bg-foreground px-7 py-3 text-sm font-semibold text-background transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Shop all
          </Link>
        </div>
      </div>
    </section>
  );
}

/** Image-only banners. Each banner is one link to the product; no text is drawn on top. */
export function HeroSection({ slides }: HeroSectionProps) {
  const rootRef = useRef<HTMLElement>(null);
  const count = slides.length;

  const [emblaRef, emblaApi] = useEmblaCarousel({
    loop: count >= 3,
    align: "center",
    containScroll: false,
    watchDrag: count > 1,
    duration: 20,
  });

  useHeroAutoplay(emblaApi, rootRef, count);

  if (count === 0) return <HeroFallback />;

  return (
    <section
      ref={rootRef}
      className={styles.hero}
      aria-roledescription="carousel"
      aria-label="Featured banners"
    >
      <h1 className="sr-only">Classy Mart - Premium Men&apos;s Fashion</h1>

      <div className="group relative">
        <div className={styles.viewport} ref={emblaRef}>
          <div className={styles.track}>
            {slides.map((slide, i) => {
              const mobileSrc = slide.mobileImage ?? slide.desktopImage;
              return (
                <div
                  key={slide.id}
                  className={styles.slide}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${i + 1} of ${count}`}
                >
                  <Link prefetch={false} href={`/products/${slide.slug}`} className={styles.frame}>
                    <picture>
                      <source
                        media="(min-width: 1024px)"
                        srcSet={cloudinarySrcSet(slide.desktopImage, DESKTOP_WIDTHS)}
                        sizes="(min-width: 1728px) 1632px, calc(100vw - 48px)"
                      />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        className={styles.img}
                        src={getOptimizedCloudinaryUrl(mobileSrc, { width: 720 })}
                        srcSet={cloudinarySrcSet(mobileSrc, MOBILE_WIDTHS)}
                        sizes="84vw"
                        alt={slide.name}
                        width={1080}
                        height={810}
                        // Only the first banner is high priority; the rest load lazily.
                        loading={i === 0 ? "eager" : "lazy"}
                        fetchPriority={i === 0 ? "high" : "auto"}
                        decoding="async"
                        draggable={false}
                      />
                    </picture>
                  </Link>
                </div>
              );
            })}
          </div>
        </div>

        <HeroCarouselControls emblaApi={emblaApi} />
      </div>
    </section>
  );
}
