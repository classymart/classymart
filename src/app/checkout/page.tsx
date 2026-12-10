"use client";

import { useState, useEffect, useRef, useTransition } from "react";
import { useCartStore, cartLineKey, colorName } from "@/stores/cart-store";
import { calculateShipping } from "@/lib/orderPricing";
import Image from "next/image";

import { placeOrder } from "@/actions/orderActions";
import { CheckoutSubmitButton } from "@/components/checkout/CheckoutSubmitButton";
import { CheckoutPageLayout } from "@/components/checkout/CheckoutPageLayout";
import { sanitizeImageUrl } from "@/lib/utils";

const ORDER_UNCONFIRMED_MESSAGE =
  "We could not confirm your order. Please check your connection. Your order may already have been placed — please wait a minute before trying again, or contact us.";

/** How long to wait for the success redirect before treating "no result" as a failure. */
const REDIRECT_WAIT_MS = 3000;

/** next/navigation's redirect() throws an error whose digest starts with NEXT_REDIRECT. */
function isRedirectError(error: unknown): boolean {
  const digest = (error as { digest?: unknown } | null)?.digest;
  return typeof digest === "string" && digest.startsWith("NEXT_REDIRECT");
}

type ShippingInfo = {
  email: string;
  phone: string;
  firstName: string;
  lastName: string;
  address: string;
  district: string;
  upazila: string;
};

export default function CheckoutPage() {
  const { cartItems: cart } = useCartStore();

  const [shippingInfo, setShippingInfo] = useState<ShippingInfo>({
    email: "",
    phone: "",
    firstName: "",
    lastName: "",
    address: "",
    district: "",
    upazila: "",
  });
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      setIsDesktop(window.innerWidth >= 1024);
    };

    handleResize();
    window.addEventListener("resize", handleResize);

    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { id, value } = e.target;
    setShippingInfo((prev) => ({ ...prev, [id]: value }));
  };

  const subtotal = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
  // Estimate only: the server recomputes everything from the database.
  const shippingCost = calculateShipping(subtotal);
  const total = subtotal + shippingCost;

  const [isPending, startTransition] = useTransition();
  const [orderError, setOrderError] = useState<string | null>(null);
  const [priceChange, setPriceChange] = useState<{ serverTotal: number; previousTotal: number } | null>(null);
  const [awaitingRedirect, setAwaitingRedirect] = useState(false);
  const redirectTimer = useRef<number>();
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      window.clearTimeout(redirectTimer.current);
    };
  }, []);

  // Send only identifiers + choices. Never prices or totals-to-trust.
  const submitOrder = (form: HTMLFormElement, confirmTotalChange: boolean, expectedTotal: number) => {
    const formData = new FormData(form);
    const lines = cart.map((item) => ({
      productId: item.id,
      quantity: item.quantity,
      size: item.size,
      color: colorName(item.color) || undefined,
    }));
    setOrderError(null);
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof placeOrder>>;
      try {
        result = await placeOrder(lines, expectedTotal, confirmTotalChange, formData);
      } catch (error) {
        // The success redirect must keep working: let Next.js handle it.
        if (isRedirectError(error)) throw error;
        // Network dropped or the server failed. The request may still have
        // reached the server, so never suggest an immediate retry.
        console.error("placeOrder failed:", error);
        setPriceChange(null);
        setOrderError(ORDER_UNCONFIRMED_MESSAGE);
        return;
      }
      if (!result) {
        // No result: either the success redirect (this page is about to be
        // replaced by /payment/success) or a non-Next response such as a 500 /
        // 502 / 504 from the host. Keep the button busy, and if we are still on
        // checkout after a short wait, the order was not confirmed.
        setAwaitingRedirect(true);
        window.clearTimeout(redirectTimer.current);
        redirectTimer.current = window.setTimeout(() => {
          if (!mountedRef.current) return;
          setAwaitingRedirect(false);
          if (window.location.pathname === "/checkout") {
            setPriceChange(null);
            setOrderError(ORDER_UNCONFIRMED_MESSAGE);
          }
        }, REDIRECT_WAIT_MS);
        return;
      }
      // On success the server action redirects, so we only get here on failure.
      if (result.status === "price_changed") {
        setPriceChange({ serverTotal: result.serverTotal, previousTotal: result.previousTotal });
      } else {
        setPriceChange(null);
        setOrderError(result.error);
      }
    });
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPriceChange(null);
    submitOrder(e.currentTarget, false, total);
  };

  const confirmNewTotal = (form: HTMLFormElement | null) => {
    if (!form || !priceChange) return;
    const confirmed = priceChange.serverTotal;
    setPriceChange(null);
    submitOrder(form, true, confirmed);
  };

  const CheckoutContent = (
    <main className="min-h-screen bg-background text-foreground pt-10 sm:pt-12 px-4 sm:px-8">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-20">
        {/* Left Column: Shipping, Payment, Place Order */}
        <div className="lg:pr-8">
          <h1 className="font-heading text-3xl dark:text-soft-white mb-8">
            Shipping Information
          </h1>
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Form fields remain the same */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-sans dark:text-soft-white mb-2"
                >
                  Email Address (Optional)
                </label>
                <input
                  type="email"
                  id="email"
                  name="email"
                  value={shippingInfo.email}
                  onChange={handleInputChange}
                  placeholder="Email address (optional)"
                  className="w-full p-3 bg-white/10 text-foreground border border-muted-gold/20 rounded-lg backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-primary font-heading"
                />
              </div>
              <div>
                <label
                  htmlFor="phone"
                  className="block text-sm font-sans dark:text-soft-white mb-2"
                >
                  Phone Number
                </label>
                <input
                  type="tel"
                  id="phone"
                  name="phone"
                  value={shippingInfo.phone}
                  onChange={handleInputChange}
                  required
                  className="w-full p-3 bg-white/10 text-foreground border border-muted-gold/20 rounded-lg backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-primary font-heading"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-6">
              <div>
                <label
                  htmlFor="firstName"
                  className="block text-sm font-sans dark:text-soft-white mb-2"
                >
                  First Name
                </label>
                <input
                  type="text"
                  id="firstName"
                  name="firstName"
                  value={shippingInfo.firstName}
                  onChange={handleInputChange}
                  required
                  className="w-full p-3 bg-white/10 text-foreground border border-muted-gold/20 rounded-lg backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-primary font-heading"
                />
              </div>
              <div>
                <label
                  htmlFor="lastName"
                  className="block text-sm font-sans dark:text-soft-white mb-2"
                >
                  Last Name
                </label>
                <input
                  type="text"
                  id="lastName"
                  name="lastName"
                  value={shippingInfo.lastName}
                  onChange={handleInputChange}
                  required
                  className="w-full p-3 bg-white/10 text-foreground border border-muted-gold/20 rounded-lg backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-primary font-heading"
                />
              </div>
            </div>
            <div>
              <label
                htmlFor="address"
                className="block text-sm font-sans dark:text-soft-white mb-2"
              >
                Street Address
              </label>
              <input
                type="text"
                id="address"
                name="address"
                value={shippingInfo.address}
                onChange={handleInputChange}
                placeholder="House no. / street / area"
                required
                className="w-full p-3 bg-white/10 text-foreground border border-muted-gold/20 rounded-lg backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-primary font-heading"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <label
                  htmlFor="upazila"
                  className="block text-sm font-sans dark:text-soft-white mb-2"
                >
                  Upazila / Thana
                </label>
                <input
                  type="text"
                  id="upazila"
                  name="upazila"
                  value={shippingInfo.upazila}
                  onChange={handleInputChange}
                  required
                  className="w-full p-3 bg-white/10 text-foreground border border-muted-gold/20 rounded-lg backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-primary font-heading"
                />
              </div>
              <div>
                <label
                  htmlFor="district"
                  className="block text-sm font-sans dark:text-soft-white mb-2"
                >
                  District
                </label>
                <input
                  type="text"
                  id="district"
                  name="district"
                  value={shippingInfo.district}
                  onChange={handleInputChange}
                  required
                  className="w-full p-3 bg-white/10 text-foreground border border-muted-gold/20 rounded-lg backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-primary font-heading"
                />
              </div>

            </div>
            <div className="mt-12 space-y-4">
              {orderError && (
                <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-400 font-sans">
                  {orderError}
                </p>
              )}
              {priceChange && (
                <div role="alert" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm font-sans space-y-3">
                  <p className="text-foreground">
                    Prices have changed since you added these items. Your total is now{" "}
                    <strong>৳&nbsp;{priceChange.serverTotal.toFixed(2)}</strong> (you saw ৳&nbsp;
                    {priceChange.previousTotal.toFixed(2)}). Please confirm to place the order at the new total.
                  </p>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={(e) => confirmNewTotal(e.currentTarget.closest("form"))}
                    className="px-4 py-2 rounded-lg bg-primary text-primary-foreground font-bold uppercase tracking-wider font-heading disabled:opacity-50"
                  >
                    Confirm new total &amp; place order
                  </button>
                </div>
              )}
              <CheckoutSubmitButton
                className="w-full bg-primary text-primary-foreground dark:bg-primary dark:text-rich-black font-bold uppercase tracking-wider font-heading py-4 rounded-lg transition-transform hover:scale-105 disabled:opacity-50"
                disabled={cart.length === 0 || isPending || awaitingRedirect || !!priceChange}
                pending={isPending || awaitingRedirect}
              >
                Place Order
              </CheckoutSubmitButton>
            </div>
          </form>
        </div>

        {/* Right Column: Order Summary */}
        <div className="bg-white/10 border border-muted-gold/20 rounded-2xl p-8 h-fit">
          <h2 className="font-heading text-2xl dark:text-soft-white mb-6">
            Order Summary
          </h2>
          {cart.length === 0 ? (
            <p className="text-center text-muted-foreground">
              Your cart is empty.
            </p>
          ) : (
            <>
              <div className="space-y-4 mb-6 max-h-60 overflow-y-auto pr-2">
                {cart.map((item) => (
                  <div
                    key={cartLineKey(item)}
                    className="flex items-center justify-between"
                  >
                    <div className="flex items-center gap-4">
                      <Image
                        src={sanitizeImageUrl(item.images?.main || (item as any).image, "/logo.png")}
                        alt={item.name}
                        width={56}
                        height={56}
                        className="rounded-md object-cover"
                      />
                      <div>
                        <p className="text-foreground font-sans">{item.name}</p>
                        <p className="text-sm text-muted-foreground font-sans flex items-center gap-2">
                          <span>
                            {item.size && `Size: ${item.size}`}
                            {item.color && `, Color: ${typeof item.color === 'string' ? item.color : item.color.name}`}
                          </span>
                          {typeof item.color === 'object' && item.color?.hex && (
                            <span
                              className="inline-block w-5 h-5 rounded-full border border-border dark:border-zinc-800 shadow-sm flex-shrink-0"
                              style={{ backgroundColor: item.color.hex }}
                              title={item.color.name}
                            />
                          )}
                        </p>
                        <p className="text-sm text-muted-foreground font-sans">
                          Qty: {item.quantity}
                        </p>
                      </div>
                    </div>
                    <p className="text-foreground font-sans">
                      ৳&nbsp;{(item.price * item.quantity).toFixed(2)}
                    </p>
                  </div>
                ))}
              </div>
              <div className="border-t dark:border-zinc-700 pt-6 space-y-2">
                <div className="flex justify-between text-muted-foreground font-sans">
                  <p>Subtotal</p>
                  <p>৳&nbsp;{subtotal.toFixed(2)}</p>
                </div>
                <div className="flex justify-between text-muted-foreground font-sans">
                  <p>Shipping</p>
                  <p>৳&nbsp;{shippingCost.toFixed(2)}</p>
                </div>
                <div className="flex justify-between text-lg font-bold dark:text-soft-white mt-2 font-sans">
                  <p>Estimated total</p>
                  <p>৳&nbsp;{total.toFixed(2)}</p>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      <div className="h-20" />
    </main>
  );

  if (isDesktop) {
    return CheckoutContent;
  }

  return <CheckoutPageLayout>{CheckoutContent}</CheckoutPageLayout>;
}