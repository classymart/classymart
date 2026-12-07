"use client";

import React, { useEffect, useRef } from "react";
import styles from "./featured-marquee.module.css";

interface FeaturedMarqueeProps {
  /** Number of cards in ONE half of the loop (drives the animation duration). */
  count: number;
  children: React.ReactNode;
}

/**
 * Client shell for the CSS-only marquee. It only adds event-driven behaviour:
 *  - touch: pause while a finger is down, resume shortly after release
 *  - keyboard: when focus leaves, undo any scroll the browser did to reveal
 *    a focused off-screen card, so the loop keeps its seam.
 * There is no per-frame JavaScript.
 */
export function FeaturedMarquee({ count, children }: FeaturedMarqueeProps) {
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<number>();

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const pause = () => {
    window.clearTimeout(timer.current);
    ref.current?.setAttribute("data-paused", "true");
  };
  const resumeSoon = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      ref.current?.setAttribute("data-paused", "false");
    }, 1200);
  };

  const onBlur = () => {
    const el = ref.current;
    if (!el) return;
    // With reduced motion the row is user-scrollable: leave their position alone.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.scrollLeft = 0;
  };

  return (
    <div
      ref={ref}
      className={styles.viewport}
      style={{ ["--n" as string]: count } as React.CSSProperties}
      role="region"
      aria-label="Featured products"
      data-paused="false"
      onTouchStart={pause}
      onTouchEnd={resumeSoon}
      onTouchCancel={resumeSoon}
      onBlur={onBlur}
    >
      <div className={styles.track}>{children}</div>
    </div>
  );
}
