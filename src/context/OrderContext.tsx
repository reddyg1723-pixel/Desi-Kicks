/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import type { Order, OrderStatus, OrderItem } from '../types/order';
import { calculateEligibleEarnCoins } from '../types/rewards';
import {
  saveOrderToSupabase,
  updateOrderStatusInSupabase,
  updateOrderDeliveryInSupabase,
  getAllOrdersFromSupabase,
  getCustomerOrdersFromSupabase,
  getCustomerOrdersByPhoneFromSupabase,
  isSupabaseConfigured,
} from '../lib/supabase';

interface CreateOrderInput {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: {
    street: string;
    city: string;
    state: string;
    pincode: string;
  };
  items: OrderItem[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  coinsRedeemed?: number;
  coinsDiscount?: number;
  totalAmount: number;
  paymentMethod: 'UPI' | 'Card' | 'NetBanking' | 'COD';
  /** Pass the number already sent to the courier so both systems reference the same order. */
  orderNumber?: string;
  estimatedDelivery?: string;
  awbCode?: string;
  courierName?: string;
  trackingUrl?: string;
}

interface OrderContextType {
  orders: Order[];
  createOrder: (input: CreateOrderInput) => Order;
  updateOrderStatus: (
    orderId: string,
    status: OrderStatus,
    metadata?: {
      cancellationReason?: string;
    }
  ) => void;
  updateOrderDelivery: (
    orderId: string,
    shippingFee: number,
    estimatedDelivery?: string
  ) => void;
  getOrderById: (orderId: string) => Order | undefined;
  syncCustomerOrders: (contact: { email?: string | null; phone?: string | null }) => Promise<void>;
  /** Admin only: pull every order from the database. */
  loadAllOrders: () => Promise<void>;
  metrics: {
    totalRevenue: number;
    totalOrdersCount: number;
    averageOrderValue: number;
    pendingOrdersCount: number;
    shippedOrdersCount: number;
    deliveredOrdersCount: number;
  };
  clearAllOrders: () => void;
}

const OrderContext = createContext<OrderContextType | undefined>(undefined);

const STORAGE_KEY = 'craftyoursole_orders_store';
const LEGACY_DEMO_ORDER_PREFIX = 'ord-demo-';

export function OrderProvider({ children }: { children: React.ReactNode }) {
  const [orders, setOrders] = useState<Order[]>(() => {
    try {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('desikicks_orders_store');
      }
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          // Purge the demo seed orders older builds wrote into localStorage.
          return (parsed as Order[]).filter((o) => !o.id?.startsWith(LEGACY_DEMO_ORDER_PREFIX));
        }
      }
    } catch {
      // Fallback
    }
    return [];
  });

  // Persist orders to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
    } catch (e) {
      console.warn('Failed to save orders to localStorage', e);
    }
  }, [orders]);

  // Load every order from Supabase. Only the admin panel calls this: shoppers
  // must never download other customers' orders (names, phones, addresses).
  const loadAllOrders = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    try {
      const remoteOrders = await getAllOrdersFromSupabase();
      if (remoteOrders && remoteOrders.length > 0) {
        setOrders((prev) => {
          const remoteNumbers = new Set(remoteOrders.map((o) => o.orderNumber));
          const localOnly = prev.filter((o) => !remoteNumbers.has(o.orderNumber));
          return [...remoteOrders, ...localOnly];
        });
      }
    } catch (err) {
      console.warn('[OrderContext] Supabase orders sync skipped:', err);
    }
  }, []);

  const syncCustomerOrders = useCallback(async (contact: { email?: string | null; phone?: string | null }) => {
    if (!isSupabaseConfigured || (!contact.email && !contact.phone)) return;
    try {
      const remote = contact.email
        ? await getCustomerOrdersFromSupabase(contact.email)
        : await getCustomerOrdersByPhoneFromSupabase(contact.phone!);
      if (remote && remote.length > 0) {
        setOrders((prev) => {
          const remoteNumbers = new Set(remote.map((o) => o.orderNumber));
          const unaffected = prev.filter((o) => !remoteNumbers.has(o.orderNumber));
          return [...remote, ...unaffected];
        });
      }
    } catch (err) {
      console.warn('[OrderContext] syncCustomerOrders error:', err);
    }
  }, []);

  const createOrder = useCallback((input: CreateOrderInput): Order => {
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const coinsRedeemed = Math.max(0, Math.round(input.coinsRedeemed ?? 0));
    const coinsDiscount = Math.max(0, Math.round(input.coinsDiscount ?? coinsRedeemed));
    const paymentStatus: Order['paymentStatus'] =
      input.totalAmount === 0 && coinsDiscount > 0
        ? 'PAID'
        : input.paymentMethod === 'COD'
        ? 'PENDING'
        : 'PAID';
    const coinsEarned =
      paymentStatus === 'PAID'
        ? calculateEligibleEarnCoins(input.totalAmount, input.shippingFee)
        : 0;

    const newOrder: Order = {
      ...input,
      id: `ord-${Date.now()}`,
      orderNumber: input.orderNumber ?? `CYS-${new Date().getFullYear()}-${randomSuffix}`,
      coinsRedeemed,
      coinsDiscount,
      coinsEarned,
      paymentStatus,
      orderStatus: 'PENDING',
      createdAt: new Date().toISOString(),
      estimatedDelivery: input.estimatedDelivery || '3-5 Business Days',
      awbCode: input.awbCode,
      courierName: input.courierName,
      trackingUrl: input.trackingUrl,
    };

    setOrders((prev) => [newOrder, ...prev]);

    // Asynchronously sync to Supabase if configured
    saveOrderToSupabase(newOrder).catch((err) => {
      console.warn('[OrderContext] Supabase order sync skipped/failed:', err);
    });

    return newOrder;
  }, []);

  const updateOrderStatus = useCallback(
    (
      orderId: string,
      status: OrderStatus,
      metadata?: {
        cancellationReason?: string;
      }
    ) => {
      setOrders((prev) =>
        prev.map((ord) => {
          if (ord.id === orderId || ord.orderNumber === orderId) {
            const updatedPayment =
              status === 'DELIVERED' && ord.paymentMethod === 'COD'
                ? 'PAID'
                : status === 'CANCELLED' && ord.paymentStatus === 'PAID'
                ? 'REFUNDED'
                : ord.paymentStatus;

            const updatedCoinsEarned =
              status === 'CANCELLED'
                ? ord.coinsEarned ?? 0
                : updatedPayment === 'PAID'
                ? ord.coinsEarned && ord.coinsEarned > 0
                  ? ord.coinsEarned
                  : calculateEligibleEarnCoins(ord.totalAmount, ord.shippingFee)
                : ord.coinsEarned ?? 0;

            if (isSupabaseConfigured) {
              updateOrderStatusInSupabase(ord.orderNumber, status, updatedPayment).catch((err) => {
                console.warn('[OrderContext] Error updating order status in Supabase:', err);
              });
            }

            return {
              ...ord,
              orderStatus: status,
              paymentStatus: updatedPayment,
              coinsEarned: updatedCoinsEarned,
              cancellationReason: metadata?.cancellationReason || ord.cancellationReason,
            };
          }
          return ord;
        })
      );
    },
    []
  );

  const updateOrderDelivery = useCallback(
    (orderId: string, shippingFee: number, estimatedDelivery?: string) => {
      const cleanFee = Number.isFinite(shippingFee) && shippingFee >= 0 ? Math.round(shippingFee) : 0;
      setOrders((prev) =>
        prev.map((ord) => {
          if (ord.id === orderId || ord.orderNumber === orderId) {
            const newTotal = Math.max(0, ord.subtotal - (ord.discount || 0) + cleanFee);
            const nextEta =
              estimatedDelivery !== undefined && estimatedDelivery.trim()
                ? estimatedDelivery.trim()
                : ord.estimatedDelivery;

            if (isSupabaseConfigured) {
              updateOrderDeliveryInSupabase(ord.orderNumber, cleanFee, newTotal, nextEta).catch((err) => {
                console.warn('[OrderContext] Error updating order delivery in Supabase:', err);
              });
            }

            return {
              ...ord,
              shippingFee: cleanFee,
              totalAmount: newTotal,
              estimatedDelivery: nextEta,
            };
          }
          return ord;
        })
      );
    },
    []
  );

  const getOrderById = useCallback(
    (orderId: string) => orders.find((o) => o.id === orderId),
    [orders]
  );

  const clearAllOrders = useCallback(() => {
    setOrders([]);
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  const metrics = useMemo(() => {
    const totalRevenue = orders.reduce((sum, o) => sum + o.totalAmount, 0);
    const totalOrdersCount = orders.length;
    const averageOrderValue = totalOrdersCount > 0 ? Math.round(totalRevenue / totalOrdersCount) : 0;
    const pendingOrdersCount = orders.filter((o) => o.orderStatus === 'PENDING' || o.orderStatus === 'PACKING').length;
    const shippedOrdersCount = orders.filter((o) => o.orderStatus === 'SHIPPED').length;
    const deliveredOrdersCount = orders.filter((o) => o.orderStatus === 'DELIVERED').length;

    return {
      totalRevenue,
      totalOrdersCount,
      averageOrderValue,
      pendingOrdersCount,
      shippedOrdersCount,
      deliveredOrdersCount,
    };
  }, [orders]);

  const value = useMemo(
    () => ({
      orders,
      createOrder,
      updateOrderStatus,
      updateOrderDelivery,
      getOrderById,
      syncCustomerOrders,
      loadAllOrders,
      metrics,
      clearAllOrders,
    }),
    [orders, createOrder, updateOrderStatus, updateOrderDelivery, getOrderById, syncCustomerOrders, loadAllOrders, metrics, clearAllOrders]
  );

  return <OrderContext.Provider value={value}>{children}</OrderContext.Provider>;
}

export function useOrders() {
  const context = useContext(OrderContext);
  if (!context) {
    throw new Error('useOrders must be used within an OrderProvider');
  }
  return context;
}

