"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-[60vh] items-center justify-center bg-background px-4 font-sans text-foreground">
      <div className="w-full max-w-md text-center">
        <h1 className="font-heading text-2xl font-bold">Something went wrong</h1>
        <p className="mt-3 text-muted-foreground">
          This page could not be shown. Please check your connection and try again.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <button
            type="button"
            onClick={reset}
            className="h-12 rounded-full bg-foreground px-7 text-sm font-semibold text-background"
          >
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex h-12 items-center justify-center rounded-full border border-border px-7 text-sm font-semibold"
          >
            Go to homepage
          </Link>
        </div>
      </div>
    </main>
  );
}
