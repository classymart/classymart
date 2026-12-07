"use client";

import { useEffect, type RefObject } from "react";
import type { EmblaCarouselType } from "embla-carousel";

/** Time each hero slide stays on screen. Keep >= 4000 ms so it never feels frantic. */
export const HERO_AUTOPLAY_MS = 4500;

/**
 * Minimal autoplay for the hero carousel (no extra dependency).
 * Pauses on hover, focus, touch/pointer-down and while the tab is hidden.
 * Does nothing when the user prefers reduced motion or there are < 2 slides.
 */
export function useHeroAutoplay(
  emblaApi: EmblaCarouselType | undefined,
  rootRef: RefObject<HTMLElement>,
  slideCount: number,
  intervalMs = HERO_AUTOPLAY_MS
) {
  useEffect(() => {
    const root = rootRef.current;
    if (!emblaApi || !root || slideCount < 2) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduce.matches) {
      // No autoplay; manual navigation jumps instead of animating.
      emblaApi.reInit({ duration: 0 });
      return;
    }

    let paused = false;
    const pause = () => {
      paused = true;
    };
    const resume = () => {
      paused = false;
    };

    const timer = window.setInterval(() => {
      if (paused || document.hidden) return;
      // Without loop (< 3 slides) scrollNext() is a no-op on the last slide: rewind.
      if (emblaApi.canScrollNext()) emblaApi.scrollNext();
      else emblaApi.scrollTo(0);
    }, Math.max(4000, intervalMs));

    root.addEventListener("mouseenter", pause);
    root.addEventListener("mouseleave", resume);
    root.addEventListener("focusin", pause);
    root.addEventListener("focusout", resume);
    root.addEventListener("touchstart", pause, { passive: true });
    root.addEventListener("touchend", resume, { passive: true });
    root.addEventListener("touchcancel", resume, { passive: true });

    return () => {
      window.clearInterval(timer);
      root.removeEventListener("mouseenter", pause);
      root.removeEventListener("mouseleave", resume);
      root.removeEventListener("focusin", pause);
      root.removeEventListener("focusout", resume);
      root.removeEventListener("touchstart", pause);
      root.removeEventListener("touchend", resume);
      root.removeEventListener("touchcancel", resume);
    };
  }, [emblaApi, rootRef, slideCount, intervalMs]);
}
