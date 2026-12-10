"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function CheckoutError({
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
        <h1 className="font-heading text-2xl font-bold">We could not confirm your order</h1>
        <p className="mt-3 text-muted-foreground">
          Please check your connection. Your order may already have been placed — please wait a
          minute before trying again, or contact us. Your cart has been kept.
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
            href="/contact"
            className="inline-flex h-12 items-center justify-center rounded-full border border-border px-7 text-sm font-semibold"
          >
            Contact us
          </Link>
        </div>
      </div>
    </main>
  );
}
