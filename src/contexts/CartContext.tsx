import React, { createContext, useContext, useEffect, useState } from 'react';
import { CartItem, Coupon } from '../types/store';

interface CartContextValue {
  items: CartItem[];
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  appliedCoupon: Coupon | null;
  setAppliedCoupon: (coupon: Coupon | null) => void;
  addItem: (item: CartItem) => void;
  updateQuantity: (index: number, delta: number) => void;
  removeItem: (index: number) => void;
  clearCart: () => void;
  itemCount: number;
  subtotal: number;
  discount: number;
  estimatedMinDays: number;
  estimatedMaxDays: number;
}

const STORAGE_KEY = 'vertice_cart_v1';
const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [isOpen, setIsOpen] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota issues
    }
  }, [items]);

  const addItem = (incoming: CartItem) => {
    setItems((prev) => {
      const idx = prev.findIndex(
        (i) =>
          i.productId === incoming.productId &&
          i.size === incoming.size &&
          i.color === incoming.color
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: Math.min(20, next[idx].quantity + incoming.quantity) };
        return next;
      }
      return [...prev, incoming];
    });
    setIsOpen(true);
  };

  const updateQuantity = (index: number, delta: number) => {
    setItems((prev) =>
      prev
        .map((item, i) => (i === index ? { ...item, quantity: item.quantity + delta } : item))
        .filter((item) => item.quantity > 0)
    );
  };

  const removeItem = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const clearCart = () => {
    setItems([]);
    setAppliedCoupon(null);
  };

  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = Math.round(items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0) * 100) / 100;

  let discount = 0;
  if (appliedCoupon && appliedCoupon.active && subtotal >= appliedCoupon.minOrderValue) {
    discount =
      appliedCoupon.discountType === 'percent'
        ? Math.round(subtotal * (appliedCoupon.discountValue / 100) * 100) / 100
        : Math.min(subtotal, appliedCoupon.discountValue);
  }

  // Conservative combined delivery window = slowest item in the cart
  const estimatedMinDays = items.length > 0 ? Math.max(...items.map((i) => i.estimatedMinDays)) : 0;
  const estimatedMaxDays = items.length > 0 ? Math.max(...items.map((i) => i.estimatedMaxDays)) : 0;

  return (
    <CartContext.Provider
      value={{
        items,
        isOpen,
        setIsOpen,
        appliedCoupon,
        setAppliedCoupon,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
        itemCount,
        subtotal,
        discount,
        estimatedMinDays,
        estimatedMaxDays,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart deve ser utilizado dentro de CartProvider.');
  return ctx;
}
