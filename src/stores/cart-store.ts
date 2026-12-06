import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Product } from '@/types/product';
import { MAX_QTY_PER_LINE } from '@/lib/orderPricing';

export interface CartItem extends Product {
  quantity: number;
  size?: string;
  color?: string | { name: string; hex: string };
  image?: string; // The specific image selected by the user
}

export type CartColor = string | { name: string; hex: string };

/** Color identity is its name, never the object reference. */
export function colorName(color?: CartColor | null): string {
  if (!color) return '';
  return typeof color === 'string' ? color : color.name ?? '';
}

/** A cart line is identified by productId + size + color name (all strings). */
export function cartLineKey(line: { id: string; size?: string; color?: CartColor | null }): string {
  return `${line.id}|${line.size ?? ''}|${colorName(line.color)}`;
}

interface CartState {
  cartItems: CartItem[];
  addToCart: (item: CartItem) => void;
  removeFromCart: (productId: string, size?: string, color?: string | { name: string; hex: string }) => void;
  updateQuantity: (productId: string, quantity: number, size?: string, color?: string | { name: string; hex: string }) => void;
  clearCart: () => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      cartItems: [],
      addToCart: (item) => {
        set((state) => {
          // Line identity = productId + size + color name (see cartLineKey).
          const key = cartLineKey(item);
          const exists = state.cartItems.some((c) => cartLineKey(c) === key);
          if (exists) {
            return {
              cartItems: state.cartItems.map((c) =>
                cartLineKey(c) === key
                  ? { ...c, quantity: Math.min(c.quantity + 1, MAX_QTY_PER_LINE) }
                  : c
              ),
            };
          }
          return { cartItems: [...state.cartItems, { ...item, quantity: 1 }] };
        });
      },
      removeFromCart: (productId, size, color) =>
        set((state) => {
          const key = cartLineKey({ id: productId, size, color });
          return { cartItems: state.cartItems.filter((item) => cartLineKey(item) !== key) };
        }),
      updateQuantity: (productId, quantity, size, color) =>
        set((state) => {
          const key = cartLineKey({ id: productId, size, color });
          return {
            cartItems: state.cartItems.map((item) =>
              cartLineKey(item) === key ? { ...item, quantity: Math.max(1, Math.min(Math.floor(quantity) || 1, MAX_QTY_PER_LINE)) } : item
            ),
          };
        }),
      clearCart: () => set({ cartItems: [] }),
    }),
    {
      name: 'classy-mart-cart',
      // v2: product ids changed from Contentful ids to Supabase uuids, so carts
      // persisted by older versions are discarded.
      version: 2,
      migrate: () => ({ cartItems: [] }),
    }
  )
);
