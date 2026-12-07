"use client";

import React, { useCallback, useEffect, useState } from "react";
import type { EmblaCarouselType } from "embla-carousel";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface HeroCarouselControlsProps {
  emblaApi: EmblaCarouselType | undefined;
}

/**
 * Minimal hero controls.
 * - Desktop: small prev/next circles at the banner edges (shown on hover or keyboard
 *   focus, always focusable) + a dots chip at the bottom centre of the banner.
 * - Mobile: dots under the cards, no arrows.
 * Must be rendered inside a `relative group` wrapper that also contains the banner.
 */
export function HeroCarouselControls({ emblaApi }: HeroCarouselControlsProps) {
  const [selected, setSelected] = useState(0);
  const [count, setCount] = useState(0);

  const sync = useCallback((api: EmblaCarouselType) => {
    setCount(api.scrollSnapList().length);
    setSelected(api.selectedScrollSnap());
  }, []);

  useEffect(() => {
    if (!emblaApi) return;
    sync(emblaApi);
    emblaApi.on("select", sync).on("reInit", sync);
    return () => {
      emblaApi.off("select", sync).off("reInit", sync);
    };
  }, [emblaApi, sync]);

  if (!emblaApi || count < 2) return null;

  const arrow =
    "hidden lg:inline-flex absolute top-1/2 z-10 size-9 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-background/85 text-foreground shadow-sm transition-opacity hover:bg-background focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground opacity-0 group-hover:opacity-100";

  return (
    <>
      <button
        type="button"
        className={`${arrow} left-3`}
        onClick={() => emblaApi.scrollPrev()}
        aria-label="Previous banner"
      >
        <ChevronLeft className="size-5" aria-hidden />
      </button>
      <button
        type="button"
        className={`${arrow} right-3`}
        onClick={() => emblaApi.scrollNext()}
        aria-label="Next banner"
      >
        <ChevronRight className="size-5" aria-hidden />
      </button>

      <div
        className="flex h-7 items-center justify-center gap-0.5 lg:absolute lg:bottom-5 lg:left-1/2 lg:z-10 lg:h-auto lg:-translate-x-1/2 lg:rounded-full lg:bg-black/35 lg:px-2 lg:py-0.5"
        role="tablist"
        aria-label="Choose banner"
      >
        {Array.from({ length: count }).map((_, i) => (
          <button
            key={i}
            type="button"
            role="tab"
            aria-selected={i === selected}
            aria-label={`Banner ${i + 1} of ${count}`}
            onClick={() => emblaApi.scrollTo(i)}
            className="group/dot flex h-6 w-6 items-center justify-center focus-visible:outline-none"
          >
            <span
              className={`block h-2 rounded-full transition-all group-focus-visible/dot:ring-2 group-focus-visible/dot:ring-foreground ${
                i === selected
                  ? "w-5 bg-foreground lg:bg-white"
                  : "w-2 bg-foreground/25 lg:bg-white/60"
              }`}
            />
          </button>
        ))}
      </div>
    </>
  );
}
