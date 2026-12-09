import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  db,
  serverTimestamp,
  OperationType,
  handleFirestoreError,
  stripUndefined,
} from '../firebase';
import { useAuth } from './AuthContext';
import { useStore } from './StoreContext';
import { formatPrice } from '../utils/formatPrice';
import {
  MenuItem,
  Customization,
  CartItem,
  OrderType,
  PaymentMethod,
  Order,
  OrderStatus,
  DeliveryDetails,
  UsualDrink,
  UsualCombo,
  UsualComboItem,
} from '../types/cafe';
import confetti from 'canvas-confetti';

export interface OrderNotification {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  title: string;
  message: string;
  timestamp: string;
}

interface CartContextType {
  items: CartItem[];
  orderType: OrderType;
  setOrderType: (type: OrderType) => void;
  pickupTime: string;
  setPickupTime: (time: string) => void;
  tableNumber: string;
  setTableNumber: (table: string) => void;
  deliveryDetails: DeliveryDetails | null;
  setDeliveryDetails: (details: DeliveryDetails | null) => void;
  deliveryFee: number;
  specialInstructions: string;
  setSpecialInstructions: (notes: string) => void;
  addToCart: (menuItem: MenuItem, customization: Customization, quantity?: number) => void;
  removeFromCart: (cartItemId: string) => void;
  updateQuantity: (cartItemId: string, qty: number) => void;
  clearCart: () => void;
  subtotal: number;
  discount: number;
  total: number;
  totalCount: number;
  promoCode: string;
  applyPromoCode: (code: string) => { success: boolean; message: string };
  removePromoCode: () => void;
  isFreeDrinkClaimed: boolean;
  setIsFreeDrinkClaimed: (claimed: boolean) => void;
  toggleFreeDrinkClaim: (stampsCount: number) => { success: boolean; message: string };
  addFreeRewardDrinkToCart: (menuItem: MenuItem, customization: Customization) => void;
  removeFreeRewardDrink: () => void;
  hasFreeDrinkInCart: boolean;
  freeDrinkValue: number;
  loyaltyDiscount: number;
  orders: Order[];
  createOrder: (details: {
    customerName: string;
    contactNumber: string;
    paymentMethod: PaymentMethod;
    loyaltyDiscount?: number;
    claimedFreeDrink?: boolean;
    deliveryDetails?: DeliveryDetails;
    paymentDetails?: {
      cashTendered?: number;
      change?: number;
      cardLast4?: string;
      gcashReference?: string;
      accountName?: string;
    };
  }) => Order;
  reorder: (order: Order) => void;
  rateOrder: (orderId: string, rating: number, feedback?: string, tags?: string[]) => void;
  usualDrinks: UsualDrink[];
  usualCombos: UsualCombo[];
  isUsual: (menuItemId: string) => boolean;
  toggleUsualDrink: (menuItem: MenuItem, customization?: Customization) => { added: boolean; drink: UsualDrink };
  removeUsualDrink: (usualId: string) => void;
  orderUsual: (usual: UsualDrink) => void;
  saveOrderAsCombo: (order: Order, customTitle?: string, selectedItemIds?: string[]) => { combo: UsualCombo };
  createCustomCombo: (title: string, items: UsualComboItem[], orderId?: string) => UsualCombo;
  removeUsualCombo: (comboId: string) => void;
  orderCombo: (combo: UsualCombo) => void;
  isOrderSavedAsCombo: (orderId: string) => boolean;
  activeOrderModal: Order | null;
  setActiveOrderModal: (order: Order | null) => void;
  orderNotification: OrderNotification | null;
  dismissOrderNotification: () => void;
  advanceOrderStatus: (orderId: string) => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const CART_STORAGE_KEY = 'white_haven_cart_items';
const ORDERS_STORAGE_KEY = 'white_haven_orders_history';
const USUAL_DRINKS_STORAGE_KEY = 'white_haven_usual_drinks';
const USUAL_COMBOS_STORAGE_KEY = 'white_haven_usual_combos';

const DEFAULT_CUSTOMIZATION: Customization = {
  temperature: 'Iced',
  size: 'Regular (16oz)',
  sweetness: '100%',
  iceLevel: 'Regular Ice',
  milkType: 'Whole Milk',
  addOns: [],
};

export const getStatusNotificationCopy = (order: {
  orderNumber: string;
  orderType: OrderType;
  tableNumber?: string;
  deliveryDetails?: DeliveryDetails;
}, status: OrderStatus): { title: string; message: string } => {
  switch (status) {
    case 'received':
      return {
        title: 'Order Received',
        message: `Order ${order.orderNumber} has been received and sent to the White Haven kitchen.`,
      };
    case 'preparing':
      return {
        title: order.orderType === 'delivery' ? 'Brewing & Packing for Delivery' : 'Brewing & Crafting',
        message:
          order.orderType === 'delivery'
            ? `Order ${order.orderNumber} is brewing and being packed for delivery.`
            : `Order ${order.orderNumber} is now brewing at the espresso bar.`,
      };
    case 'ready':
      return {
        title:
          order.orderType === 'delivery'
            ? 'Out for Delivery'
            : order.orderType === 'pickup'
            ? 'Ready for Pick-up'
            : 'Serving to Table',
        message:
          order.orderType === 'delivery'
            ? `Rider is on the way with Order ${order.orderNumber} to ${order.deliveryDetails?.street || 'your address'}.`
            : order.orderType === 'pickup'
            ? `Order ${order.orderNumber} is packed and ready at the pick-up counter.`
            : `Order ${order.orderNumber} is freshly brewed and heading to ${order.tableNumber || 'your table'}.`,
      };
    case 'completed':
      return {
        title: order.orderType === 'delivery' ? 'Delivered & Enjoy' : 'Order Completed',
        message:
          order.orderType === 'delivery'
            ? `Order ${order.orderNumber} has been delivered to your doorstep.`
            : `Order ${order.orderNumber} is completed. Thank you for choosing White Haven Café.`,
      };
  }
};

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { firebaseUser } = useAuth();
  const { storeSettings } = useStore();

  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [orders, setOrders] = useState<Order[]>(() => {
    try {
      const saved = localStorage.getItem(ORDERS_STORAGE_KEY);
      if (!saved) return [];
      const parsed: Order[] = JSON.parse(saved);
      return parsed;
    } catch {
      return [];
    }
  });

  const prevStatusMapRef = useRef<Record<string, OrderStatus>>({});

  const [orderType, setOrderType] = useState<OrderType>('pickup');
  const [pickupTime, setPickupTime] = useState<string>('As soon as possible (15-20 mins)');
  const [tableNumber, setTableNumber] = useState<string>('Table 4');
  const [deliveryDetails, setDeliveryDetails] = useState<DeliveryDetails | null>(null);
  const [specialInstructions, setSpecialInstructions] = useState<string>('');
  const [promoCode, setPromoCode] = useState<string>('');
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [activeOrderModal, setActiveOrderModal] = useState<Order | null>(null);
  const [orderNotification, setOrderNotification] = useState<OrderNotification | null>(null);
  const dismissedNotifKeyRef = useRef<string | null>(null);

  const playNotificationChime = (type: OrderStatus) => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      const baseFreq = type === 'completed' ? 659.25 : type === 'ready' ? 587.33 : 523.25;
      const targetFreq = type === 'completed' ? 880 : 659.25;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(targetFreq, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch {
      // Audio autoplay catch
    }
  };

  // Real-time Firestore listener for authenticated customer's orders
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      prevStatusMapRef.current = {};
      return;
    }

    const ordersQuery = query(
      collection(db, 'orders'),
      where('userId', '==', firebaseUser.uid)
    );

    const unsubscribe = onSnapshot(
      ordersQuery,
      (snapshot) => {
        const cloudOrders: Order[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          const createdTs = d.createdAt?.toMillis ? d.createdAt.toMillis() : Date.now();
          return {
            id: d.id || docSnap.id,
            orderNumber: String(d.orderNumber || ''),
            userId: String(d.userId || ''),
            createdAt: String(d.createdAtDisplay || ''),
            createdAtMs: createdTs,
            items: Array.isArray(d.items) ? (d.items as CartItem[]) : [],
            subtotal: Number(d.subtotal || 0),
            discount: Number(d.discount || 0),
            loyaltyDiscount: typeof d.loyaltyDiscount === 'number' ? d.loyaltyDiscount : undefined,
            claimedFreeDrink: Boolean(d.claimedFreeDrink),
            deliveryFee: typeof d.deliveryFee === 'number' ? d.deliveryFee : 0,
            total: Number(d.total || 0),
            orderType: d.orderType as OrderType,
            customerName: String(d.customerName || ''),
            contactNumber: String(d.contactNumber || ''),
            pickupTime: d.pickupTime,
            tableNumber: d.tableNumber,
            deliveryDetails: d.deliveryDetails,
            specialInstructions: d.specialInstructions,
            paymentMethod: d.paymentMethod as PaymentMethod,
            paymentDetails: d.paymentDetails,
            status: d.status as OrderStatus,
            statusUpdatedAt: String(d.statusUpdatedAtDisplay || ''),
            rating: d.rating,
          };
        });

        cloudOrders.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));

        // Detect real-time status changes pushed from Admin Barista Queue
        cloudOrders.forEach((ord) => {
          const prevStatus = prevStatusMapRef.current[ord.id];
          if (prevStatus && prevStatus !== ord.status) {
            const copy = getStatusNotificationCopy(ord, ord.status);
            setOrderNotification({
              id: `notif_${Date.now()}_${ord.status}`,
              orderNumber: ord.orderNumber,
              status: ord.status,
              title: copy.title,
              message: copy.message,
              timestamp: ord.statusUpdatedAt,
            });
            playNotificationChime(ord.status);
            if (ord.status === 'completed') {
              try {
                confetti({
                  particleCount: 100,
                  spread: 80,
                  origin: { y: 0.5 },
                  colors: ['#00897B', '#8C5332', '#F5ECE2', '#FFB300'],
                });
              } catch {
                // ignore
              }
            }
          }
          prevStatusMapRef.current[ord.id] = ord.status;
        });

        setOrders(cloudOrders);
        setActiveOrderModal((curr) => {
          if (!curr) return curr;
          const match = cloudOrders.find((o) => o.id === curr.id);
          return match || curr;
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      }
    );

    return () => unsubscribe();
  }, [firebaseUser]);

  const updateOrderStatus = (
    orderId: string,
    newStatus: OrderStatus,
    title: string,
    message: string
  ) => {
    const timeNow = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    let resolvedOrderNumber = '';

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id === orderId) {
          resolvedOrderNumber = o.orderNumber;
          return {
            ...o,
            status: newStatus,
            statusUpdatedAt: timeNow,
          };
        }
        return o;
      })
    );

    setActiveOrderModal((prev) => {
      if (prev && prev.id === orderId) {
        resolvedOrderNumber = resolvedOrderNumber || prev.orderNumber;
        return {
          ...prev,
          status: newStatus,
          statusUpdatedAt: timeNow,
        };
      }
      return prev;
    });

    if (firebaseUser && firebaseUser.emailVerified) {
      updateDoc(doc(db, 'orders', orderId), {
        status: newStatus,
        statusUpdatedAtDisplay: timeNow,
        updatedAt: serverTimestamp(),
      }).catch((err) => console.warn('Order status Firestore sync:', err));
    }

    dismissedNotifKeyRef.current = null;
    setOrderNotification({
      id: `notif_${Date.now()}_${newStatus}`,
      orderNumber: resolvedOrderNumber,
      status: newStatus,
      title,
      message,
      timestamp: timeNow,
    });

    playNotificationChime(newStatus);
  };

  const dismissOrderNotification = () => {
    setOrderNotification((curr) => {
      if (curr) {
        dismissedNotifKeyRef.current = `${curr.orderNumber}_${curr.status}`;
      }
      return null;
    });
  };

  const advanceOrderStatus = (orderId: string) => {
    setOrders((prev) => {
      const target = prev.find((o) => o.id === orderId);
      if (!target) return prev;
      const nextMap: Record<OrderStatus, OrderStatus | null> = {
        received: 'preparing',
        preparing: 'ready',
        ready: 'completed',
        completed: null,
      };
      const nextStatus = nextMap[target.status];
      if (!nextStatus) return prev;
      const copy = getStatusNotificationCopy(target, nextStatus);
      setTimeout(() => {
        updateOrderStatus(orderId, nextStatus, copy.title, copy.message);
        if (nextStatus === 'completed') {
          try {
            confetti({
              particleCount: 100,
              spread: 80,
              origin: { y: 0.5 },
              colors: ['#00897B', '#8C5332', '#F5ECE2', '#FFB300'],
            });
          } catch {
            // ignore
          }
        }
      }, 0);
      return prev;
    });
  };

  // Only auto-dismiss the notification once the order is completed; keep active orders visible
  useEffect(() => {
    if (orderNotification && orderNotification.status === 'completed') {
      const timer = setTimeout(() => {
        setOrderNotification(null);
      }, 7000);
      return () => clearTimeout(timer);
    }
  }, [orderNotification]);

  // Keep notification synced and pinned for any active (non-completed) order
  useEffect(() => {
    const activeOrder = orders.find((o) => o.status !== 'completed');
    if (activeOrder) {
      const key = `${activeOrder.orderNumber}_${activeOrder.status}`;
      if (dismissedNotifKeyRef.current === key) return;

      setOrderNotification((curr) => {
        if (
          curr &&
          curr.orderNumber === activeOrder.orderNumber &&
          curr.status === activeOrder.status
        ) {
          return curr;
        }
        const copy = getStatusNotificationCopy(activeOrder, activeOrder.status);
        return {
          id: `notif_active_${activeOrder.id}_${activeOrder.status}`,
          orderNumber: activeOrder.orderNumber,
          status: activeOrder.status,
          title: copy.title,
          message: copy.message,
          timestamp: activeOrder.statusUpdatedAt || activeOrder.createdAt,
        };
      });
    } else if (orders.length === 0) {
      setOrderNotification((curr) => (curr && curr.status !== 'completed' ? null : curr));
    }
  }, [orders]);

  useEffect(() => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  }, [items]);

  useEffect(() => {
    localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
  }, [orders]);

  const calculateItemUnitPrice = (basePrice: number, cust: Customization): number => {
    let price = basePrice;
    if (cust.size.includes('+₱25')) price += 25;
    if (cust.milkType.includes('+₱30')) price += 30;
    if (cust.milkType.includes('+₱20')) price += 20;
    cust.addOns.forEach((addon) => {
      if (addon.includes('+₱30')) price += 30;
      else if (addon.includes('+₱25')) price += 25;
      else if (addon.includes('+₱20')) price += 20;
    });
    return price;
  };

  const addToCart = (menuItem: MenuItem, customization: Customization, quantity = 1) => {
    const unitPrice = calculateItemUnitPrice(menuItem.price, customization);
    const cartItemId = `${menuItem.id}-${customization.size}-${customization.temperature}-${customization.sweetness}-${customization.milkType}-${[...customization.addOns].sort().join(',')}`;

    setItems((prevItems) => {
      const existingIndex = prevItems.findIndex((i) => i.cartItemId === cartItemId);
      if (existingIndex > -1) {
        const next = [...prevItems];
        const newQty = next[existingIndex].quantity + quantity;
        next[existingIndex] = {
          ...next[existingIndex],
          quantity: newQty,
          totalPrice: newQty * unitPrice,
        };
        return next;
      }
      return [
        ...prevItems,
        {
          cartItemId,
          menuItem,
          quantity,
          customization,
          unitPrice,
          totalPrice: quantity * unitPrice,
        },
      ];
    });
  };

  const removeFromCart = (cartItemId: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.cartItemId === cartItemId);
      if (target?.isComplimentaryReward) {
        setIsFreeDrinkClaimed(false);
      }
      return prev.filter((i) => i.cartItemId !== cartItemId);
    });
  };

  const updateQuantity = (cartItemId: string, qty: number) => {
    if (qty <= 0) {
      removeFromCart(cartItemId);
      return;
    }
    setItems((prev) =>
      prev.map((item) =>
        item.cartItemId === cartItemId
          ? { ...item, quantity: qty, totalPrice: item.isComplimentaryReward ? 0 : qty * item.unitPrice }
          : item
      )
    );
  };

  const [isFreeDrinkClaimed, setIsFreeDrinkClaimed] = useState<boolean>(false);

  const hasFreeDrinkInCart = items.some((i) => i.isComplimentaryReward);

  const addFreeRewardDrinkToCart = (menuItem: MenuItem, customization: Customization) => {
    setItems((prev) => {
      const filtered = prev.filter((i) => !i.isComplimentaryReward);
      const freeItem: CartItem = {
        cartItemId: `free-reward-${Date.now()}`,
        menuItem,
        quantity: 1,
        customization,
        unitPrice: 0,
        totalPrice: 0,
        isComplimentaryReward: true,
      };
      return [freeItem, ...filtered];
    });
    setIsFreeDrinkClaimed(true);

    try {
      confetti({
        particleCount: 85,
        spread: 80,
        origin: { y: 0.6 },
        colors: ['#D4AF37', '#8C5332', '#00897B', '#FAF7F2'],
      });
    } catch {
      // ignore
    }
  };

  const removeFreeRewardDrink = () => {
    setItems((prev) => prev.filter((i) => !i.isComplimentaryReward));
    setIsFreeDrinkClaimed(false);
  };

  const clearCart = () => {
    setItems([]);
    setOrderType('pickup');
    setPickupTime('As soon as possible (15-20 mins)');
    setTableNumber('Table 4');
    setDeliveryDetails(null);
    setPromoCode('');
    setDiscountPercent(0);
    setSpecialInstructions('');
    setIsFreeDrinkClaimed(false);
    try {
      localStorage.removeItem(CART_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  };

  const deliveryFee = orderType === 'delivery' ? storeSettings.deliveryFee : 0;
  const subtotal = items.reduce((acc, curr) => acc + curr.totalPrice, 0);
  const discount = Math.round((subtotal * discountPercent) / 100);

  const eligibleDrinks = items.filter(
    (i) =>
      ['Coffee', 'Non-Coffee', 'Blended Frappes', 'Soda & Slushies'].includes(i.menuItem.category) &&
      !i.isComplimentaryReward
  );

  const freeDrinkValue = hasFreeDrinkInCart
    ? items.find((i) => i.isComplimentaryReward)?.menuItem.price || 160
    : eligibleDrinks.length > 0
    ? Math.max(...eligibleDrinks.map((i) => i.unitPrice))
    : items.length > 0
    ? Math.max(...items.map((i) => i.unitPrice))
    : 160;

  const loyaltyDiscount = isFreeDrinkClaimed && !hasFreeDrinkInCart ? freeDrinkValue : 0;

  const total = Math.max(0, subtotal - discount - loyaltyDiscount + deliveryFee);
  const totalCount = items.reduce((acc, curr) => acc + curr.quantity, 0);

  const toggleFreeDrinkClaim = (stampsCount: number) => {
    if (isFreeDrinkClaimed) {
      if (hasFreeDrinkInCart) {
        removeFreeRewardDrink();
      } else {
        setIsFreeDrinkClaimed(false);
      }
      return { success: true, message: 'Free drink reward removed.' };
    }
    if (stampsCount < 8) {
      return {
        success: false,
        message: `You currently have ${stampsCount}/8 stamps. Collect 8 stamps to unlock 1 free drink!`,
      };
    }
    if (items.length === 0) {
      return {
        success: false,
        message: 'Your cart is empty. Pick your complimentary handcrafted drink from the menu for ₱0.00!',
      };
    }
    setIsFreeDrinkClaimed(true);
    try {
      confetti({
        particleCount: 90,
        spread: 80,
        origin: { y: 0.6 },
        colors: ['#D4AF37', '#8C5332', '#00897B', '#FAF7F2'],
      });
    } catch {
      // ignore
    }
    return {
      success: true,
      message: `1 Free Handcrafted Drink Claimed! ₱${formatPrice(freeDrinkValue)} deducted from your order.`,
    };
  };

  const applyPromoCode = (code: string) => {
    const clean = code.trim().toUpperCase();
    const activePromo = storeSettings.promoCode.trim().toUpperCase();
    if (storeSettings.isPromoActive && (clean === activePromo || clean === 'WHITEHAVEN10' || clean === 'HAVEN10')) {
      const pct = clean === activePromo ? storeSettings.promoDiscountPercent : 10;
      setPromoCode(clean);
      setDiscountPercent(pct);
      return { success: true, message: `${pct}% promo discount (${clean}) applied!` };
    }
    if (!storeSettings.isPromoActive) {
      return { success: false, message: 'Promotions are currently paused by store management.' };
    }
    return {
      success: false,
      message: `Invalid promo code. Use active code "${activePromo}".`,
    };
  };

  const removePromoCode = () => {
    setPromoCode('');
    setDiscountPercent(0);
  };

  const createOrder = (details: {
    customerName: string;
    contactNumber: string;
    paymentMethod: PaymentMethod;
    loyaltyDiscount?: number;
    claimedFreeDrink?: boolean;
    deliveryDetails?: DeliveryDetails;
    paymentDetails?: {
      cashTendered?: number;
      change?: number;
      cardLast4?: string;
      gcashReference?: string;
      accountName?: string;
    };
  }): Order => {
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const resolvedLoyaltyDiscount =
      details.loyaltyDiscount !== undefined ? details.loyaltyDiscount : loyaltyDiscount;
    const resolvedClaimedFreeDrink =
      details.claimedFreeDrink !== undefined ? details.claimedFreeDrink : isFreeDrinkClaimed;
    const resolvedDeliveryFee = orderType === 'delivery' ? storeSettings.deliveryFee : 0;
    const resolvedTotal = Math.max(0, subtotal - discount - resolvedLoyaltyDiscount + resolvedDeliveryFee);
    const timeNow = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const orderId = `order_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`;

    const newOrder: Order = {
      id: orderId,
      orderNumber: `WHC-${randomSuffix}`,
      userId: firebaseUser?.uid,
      createdAt: timeNow,
      createdAtMs: Date.now(),
      items: [...items],
      subtotal,
      discount,
      loyaltyDiscount: resolvedLoyaltyDiscount,
      claimedFreeDrink: resolvedClaimedFreeDrink,
      deliveryFee: resolvedDeliveryFee,
      total: resolvedTotal,
      orderType,
      customerName: details.customerName,
      contactNumber: details.contactNumber,
      pickupTime: orderType === 'pickup' ? pickupTime : undefined,
      tableNumber: orderType === 'in_store' ? tableNumber : undefined,
      deliveryDetails:
        orderType === 'delivery' ? details.deliveryDetails || deliveryDetails || undefined : undefined,
      specialInstructions: specialInstructions || undefined,
      paymentMethod: details.paymentMethod,
      paymentDetails: details.paymentDetails,
      status: 'received',
      statusUpdatedAt: timeNow,
    };

    prevStatusMapRef.current[newOrder.id] = 'received';
    setOrders((prev) => [newOrder, ...prev]);
    clearCart();

    // Persist to Cloud Firestore when signed in with Google (verified user)
    if (firebaseUser && firebaseUser.emailVerified) {
      const firestorePayload = stripUndefined({
        id: newOrder.id,
        orderNumber: newOrder.orderNumber,
        userId: firebaseUser.uid,
        customerName: newOrder.customerName.slice(0, 120),
        contactNumber: newOrder.contactNumber.slice(0, 120),
        items: newOrder.items.slice(0, 30),
        subtotal: newOrder.subtotal,
        discount: newOrder.discount,
        loyaltyDiscount: newOrder.loyaltyDiscount,
        claimedFreeDrink: newOrder.claimedFreeDrink,
        deliveryFee: newOrder.deliveryFee,
        total: newOrder.total,
        orderType: newOrder.orderType,
        pickupTime: newOrder.pickupTime?.slice(0, 120),
        tableNumber: newOrder.tableNumber?.slice(0, 80),
        deliveryDetails: newOrder.deliveryDetails,
        specialInstructions: newOrder.specialInstructions?.slice(0, 500),
        paymentMethod: newOrder.paymentMethod,
        paymentDetails: newOrder.paymentDetails,
        status: 'received',
        createdAtDisplay: timeNow,
        statusUpdatedAtDisplay: timeNow,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setDoc(doc(db, 'orders', newOrder.id), firestorePayload).catch((error) => {
        handleFirestoreError(error, OperationType.CREATE, `orders/${newOrder.id}`);
      });
    }

    try {
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#8C5332', '#C29B63', '#FAF7F2', '#2C1810'],
      });
    } catch {
      // ignore
    }

    setActiveOrderModal(newOrder);

    dismissedNotifKeyRef.current = null;
    const initCopy = getStatusNotificationCopy(newOrder, 'received');
    setOrderNotification({
      id: `notif_${Date.now()}_received`,
      orderNumber: newOrder.orderNumber,
      status: 'received',
      title: initCopy.title,
      message: initCopy.message,
      timestamp: newOrder.createdAt,
    });
    playNotificationChime('received');

    // Only auto-simulate progression when Auto-Advance Demo Mode is enabled in Store Settings
    if (storeSettings.autoAdvanceOrders) {
      setTimeout(() => {
        const copy = getStatusNotificationCopy(newOrder, 'preparing');
        updateOrderStatus(newOrder.id, 'preparing', copy.title, copy.message);
      }, 4500);

      setTimeout(() => {
        const copy = getStatusNotificationCopy(newOrder, 'ready');
        updateOrderStatus(newOrder.id, 'ready', copy.title, copy.message);
      }, 10000);

      setTimeout(() => {
        const copy = getStatusNotificationCopy(newOrder, 'completed');
        updateOrderStatus(newOrder.id, 'completed', copy.title, copy.message);
        try {
          confetti({
            particleCount: 110,
            spread: 85,
            origin: { y: 0.5 },
            colors: ['#00897B', '#8C5332', '#F5ECE2', '#FFB300'],
          });
        } catch {
          // ignore
        }
      }, 16000);
    }

    return newOrder;
  };

  const reorder = (order: Order) => {
    order.items.forEach((item) => {
      addToCart(item.menuItem, item.customization, item.quantity);
    });
  };

  const [usualDrinks, setUsualDrinks] = useState<UsualDrink[]>(() => {
    try {
      const saved = localStorage.getItem(USUAL_DRINKS_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [usualCombos, setUsualCombos] = useState<UsualCombo[]>(() => {
    try {
      const saved = localStorage.getItem(USUAL_COMBOS_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const rateOrder = (orderId: string, rating: number, feedback?: string, tags?: string[]) => {
    const now = new Date();
    const ratedAt = `${now.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} at ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    const ratingPayload = stripUndefined({
      rating,
      feedback: feedback?.trim() || undefined,
      tags: tags && tags.length > 0 ? tags : undefined,
      ratedAt,
    });

    setOrders((prev) => {
      const updated = prev.map((o) =>
        o.id === orderId ? { ...o, rating: ratingPayload } : o
      );
      try {
        localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });

    if (firebaseUser && firebaseUser.emailVerified) {
      updateDoc(doc(db, 'orders', orderId), {
        rating: ratingPayload,
        updatedAt: serverTimestamp(),
      }).catch((err) => console.warn('Rating Firestore sync error:', err));
    }

    try {
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.5 },
        colors: ['#FFB800', '#F59E0B', '#8C5332', '#FAF7F2'],
      });
    } catch {
      // ignore
    }
  };

  const isUsual = (menuItemId: string) => {
    return usualDrinks.some((u) => u.menuItemId === menuItemId);
  };

  const toggleUsualDrink = (menuItem: MenuItem, customization?: Customization) => {
    const existingIndex = usualDrinks.findIndex((u) => u.menuItemId === menuItem.id);
    if (existingIndex >= 0) {
      const removed = usualDrinks[existingIndex];
      const updated = usualDrinks.filter((_, idx) => idx !== existingIndex);
      setUsualDrinks(updated);
      try {
        localStorage.setItem(USUAL_DRINKS_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return { added: false, drink: removed };
    } else {
      const newUsual: UsualDrink = {
        id: `usual-${menuItem.id}-${Date.now()}`,
        menuItemId: menuItem.id,
        name: menuItem.name,
        category: menuItem.category,
        image: menuItem.image,
        price: menuItem.price,
        customization: customization || DEFAULT_CUSTOMIZATION,
        savedAt: new Date().toLocaleDateString([], { month: 'short', day: 'numeric' }),
      };
      const updated = [newUsual, ...usualDrinks];
      setUsualDrinks(updated);
      try {
        localStorage.setItem(USUAL_DRINKS_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      try {
        confetti({
          particleCount: 65,
          spread: 60,
          origin: { y: 0.65 },
          colors: ['#E11D48', '#FB7185', '#8C5332', '#F5ECE2'],
        });
      } catch {
        // ignore
      }
      return { added: true, drink: newUsual };
    }
  };

  const removeUsualDrink = (usualId: string) => {
    const updated = usualDrinks.filter((u) => u.id !== usualId && u.menuItemId !== usualId);
    setUsualDrinks(updated);
    try {
      localStorage.setItem(USUAL_DRINKS_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
  };

  const orderUsual = (usual: UsualDrink) => {
    const targetMenuItem: MenuItem = {
      id: usual.menuItemId,
      name: usual.name,
      description: 'Customer Usual Signature Recipe',
      price: usual.price,
      category: usual.category,
      image: usual.image,
      canCustomize: true,
    };
    addToCart(targetMenuItem, usual.customization || DEFAULT_CUSTOMIZATION, 1);
    try {
      confetti({
        particleCount: 50,
        spread: 60,
        origin: { y: 0.6 },
        colors: ['#8C5332', '#F5ECE2', '#D4AF37'],
      });
    } catch {
      // ignore
    }
  };

  const createCustomCombo = (
    title: string,
    itemsToSave: UsualComboItem[],
    orderId?: string
  ): UsualCombo => {
    const totalComboPrice = itemsToSave.reduce((acc, curr) => acc + curr.totalPrice, 0);
    const resolvedTitle =
      title.trim() || itemsToSave.map((i) => i.menuItem.name).join(' + ');

    const newCombo: UsualCombo = {
      id: `combo-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      orderId,
      title: resolvedTitle,
      items: itemsToSave,
      totalPrice: totalComboPrice,
      savedAt: new Date().toLocaleDateString([], {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    };

    const updated = [newCombo, ...usualCombos];
    setUsualCombos(updated);
    try {
      localStorage.setItem(USUAL_COMBOS_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }

    try {
      confetti({
        particleCount: 85,
        spread: 75,
        origin: { y: 0.6 },
        colors: ['#8C5332', '#C29B63', '#FAF7F2', '#3D2517'],
      });
    } catch {
      // ignore
    }

    return newCombo;
  };

  const saveOrderAsCombo = (order: Order, customTitle?: string, selectedItemIds?: string[]) => {
    const targetItems =
      selectedItemIds && selectedItemIds.length > 0
        ? order.items.filter((i) => selectedItemIds.includes(i.cartItemId))
        : order.items;

    const itemsToSave: UsualComboItem[] = targetItems.map((i) => ({
      menuItem: i.menuItem,
      customization: i.customization,
      quantity: i.quantity,
      totalPrice: i.totalPrice,
    }));

    const itemNames = itemsToSave.map((i) => i.menuItem.name).join(' + ');
    const title = customTitle || `Pair: ${itemNames}`;
    const combo = createCustomCombo(title, itemsToSave, order.id);
    return { combo };
  };

  const removeUsualCombo = (comboId: string) => {
    const updated = usualCombos.filter((c) => c.id !== comboId);
    setUsualCombos(updated);
    try {
      localStorage.setItem(USUAL_COMBOS_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
  };

  const isOrderSavedAsCombo = (orderId: string) => {
    return usualCombos.some((c) => c.orderId === orderId);
  };

  const orderCombo = (combo: UsualCombo) => {
    combo.items.forEach((item) => {
      addToCart(item.menuItem, item.customization, item.quantity);
    });
    try {
      confetti({
        particleCount: 80,
        spread: 85,
        origin: { y: 0.6 },
        colors: ['#8C5332', '#E11D48', '#FFB800', '#FAF7F2'],
      });
    } catch {
      // ignore
    }
  };

  return (
    <CartContext.Provider
      value={{
        items,
        orderType,
        setOrderType,
        pickupTime,
        setPickupTime,
        tableNumber,
        setTableNumber,
        deliveryDetails,
        setDeliveryDetails,
        deliveryFee,
        specialInstructions,
        setSpecialInstructions,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        subtotal,
        discount,
        total,
        totalCount,
        promoCode,
        applyPromoCode,
        removePromoCode,
        isFreeDrinkClaimed,
        setIsFreeDrinkClaimed,
        toggleFreeDrinkClaim,
        addFreeRewardDrinkToCart,
        removeFreeRewardDrink,
        hasFreeDrinkInCart,
        freeDrinkValue,
        loyaltyDiscount,
        orders,
        createOrder,
        reorder,
        rateOrder,
        usualDrinks,
        usualCombos,
        isUsual,
        toggleUsualDrink,
        removeUsualDrink,
        orderUsual,
        saveOrderAsCombo,
        createCustomCombo,
        removeUsualCombo,
        orderCombo,
        isOrderSavedAsCombo,
        activeOrderModal,
        setActiveOrderModal,
        orderNotification,
        dismissOrderNotification,
        advanceOrderStatus,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used within a CartProvider');
  return context;
};
