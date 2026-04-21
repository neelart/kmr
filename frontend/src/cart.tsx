import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type CartItem = {
  product_id: string;
  name: string;
  price_inr: number;
  image_url: string;
  category: string;
  quantity: number;
  custom_message?: string;
};

type CartCtx = {
  items: CartItem[];
  add: (item: Omit<CartItem, "quantity">, qty?: number) => void;
  remove: (product_id: string) => void;
  update: (product_id: string, qty: number) => void;
  updateMessage: (product_id: string, msg: string) => void;
  clear: () => void;
  total: number;
  count: number;
};

const Ctx = createContext<CartCtx | null>(null);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartItem[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem("kamoraa_cart");
        if (raw) setItems(JSON.parse(raw));
      } catch {}
    })();
  }, []);

  const persist = useCallback(async (next: CartItem[]) => {
    setItems(next);
    try { await AsyncStorage.setItem("kamoraa_cart", JSON.stringify(next)); } catch {}
  }, []);

  const add: CartCtx["add"] = (item, qty = 1) => {
    const existing = items.find((i) => i.product_id === item.product_id);
    if (existing) persist(items.map((i) => i.product_id === item.product_id ? { ...i, quantity: Math.min(10, i.quantity + qty) } : i));
    else persist([...items, { ...item, quantity: qty }]);
  };
  const remove: CartCtx["remove"] = (id) => persist(items.filter((i) => i.product_id !== id));
  const update: CartCtx["update"] = (id, qty) => {
    if (qty <= 0) return remove(id);
    persist(items.map((i) => i.product_id === id ? { ...i, quantity: Math.min(10, qty) } : i));
  };
  const updateMessage: CartCtx["updateMessage"] = (id, msg) => {
    persist(items.map((i) => i.product_id === id ? { ...i, custom_message: msg } : i));
  };
  const clear = () => persist([]);
  const total = items.reduce((s, i) => s + i.price_inr * i.quantity, 0);
  const count = items.reduce((s, i) => s + i.quantity, 0);

  return <Ctx.Provider value={{ items, add, remove, update, updateMessage, clear, total, count }}>{children}</Ctx.Provider>;
};

export const useCart = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error("useCart outside provider");
  return v;
};
