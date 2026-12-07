"use client";

import { useCallback, useRef, useState } from "react";
import {
  compressImage,
  ImageCompressError,
  MSG_ENCODE,
  type CompressResult,
  type PresetName,
} from "@/lib/imageCompress";

export type CompressOutcome =
  | { ok: true; result: CompressResult }
  | { ok: false; error: string };

/** Compresses one file at a time and exposes `busy` so forms can disable submit. */
export function useImageCompression() {
  const [pending, setPending] = useState(0);
  // Serialise work: phones must never decode several big photos at once.
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const run = useCallback((file: File, preset: PresetName): Promise<CompressOutcome> => {
    setPending((n) => n + 1);
    const job = queue.current.then(async (): Promise<CompressOutcome> => {
      try {
        return { ok: true, result: await compressImage(file, preset) };
      } catch (err) {
        return { ok: false, error: err instanceof ImageCompressError ? err.message : MSG_ENCODE };
      } finally {
        setPending((n) => n - 1);
      }
    });
    queue.current = job;
    return job;
  }, []);

  return { busy: pending > 0, run };
}
