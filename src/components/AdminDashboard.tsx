import React, { useState, useEffect, useMemo } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  limit,
} from 'firebase/firestore';
import {
  db,
  auth,
  serverTimestamp,
  BOOTSTRAPPED_ADMIN_EMAIL,
  BOOTSTRAPPED_ADMIN_EMAILS,
  OperationType,
  handleFirestoreError,
  stripUndefined,
} from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { useCart, getStatusNotificationCopy } from '../context/CartContext';
import { formatPrice, formatPesoText } from '../utils/formatPrice';
import {
  Order,
  OrderStatus,
  MenuItem,
  Category,
  AdminUserRecord,
  CustomerProfileRecord,
  AuditLogRecord,
  CartItem,
  OrderType,
  PaymentMethod,
  SupportTicket,
  SupportIssueType,
  SupportResolutionType,
  SupportTicketStatus,
} from '../types/cafe';
import { CafeLogo } from './CafeLogo';
import { TICKET_STATUS_META } from './SupportRefundSection';
import {
  LayoutDashboard,
  ClipboardList,
  Coffee,
  Users,
  Settings,
  ArrowLeft,
  Download,
  Search,
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  XCircle,
  Star,
  ShieldCheck,
  ShieldAlert,
  Store,
  Printer,
  Eye,
  X,
  LogOut,
  CloudUpload,
  Menu as MenuIcon,
  UserPlus,
  FileText,
  Sparkles,
  RefreshCw,
  LifeBuoy,
  ZoomIn,
} from 'lucide-react';

type AdminTab = 'overview' | 'orders' | 'menu' | 'customers' | 'refunds' | 'settings';

interface AdminDashboardProps {
  onReturnStorefront: () => void;
  onShowToast?: (msg: string) => void;
}

const MENU_CATEGORIES: Exclude<Category, 'All' | 'My Usuals'>[] = [
  'Coffee',
  'Non-Coffee',
  'Blended Frappes',
  'Soda & Slushies',
  'Rice Meals & Sandwich',
  'Pasta & Snacks',
];

const PRESET_CAFE_IMAGES = [
  {
    label: 'Americano',
    url: '/assets/aistudio/b6989527-ef86-4f1b-b56d-166c77046434_27c73b7b.jpeg',
  },
  {
    label: 'Cafe Latte',
    url: '/assets/aistudio/a3df6339-a662-42a6-889c-e9802b754a54_eb6d5d94.jpeg',
  },
  {
    label: 'Spanish Latte',
    url: '/assets/aistudio/b26b6fa6-737b-428c-a5b1-3882184cab03_7761ffd4.jpeg',
  },
  {
    label: 'Salted Caramel',
    url: '/assets/aistudio/fe668c5f-deb4-430d-8094-8a5dd30b1285_87a0abd1.jpeg',
  },
  {
    label: 'Caramel Macchiato',
    url: '/assets/aistudio/450aa83b-86e2-4b1c-abda-1516a02e5483_834a2085.jpeg',
  },
  {
    label: 'Matcha Latte',
    url: '/assets/aistudio/90cb8863-f13c-4b0c-8f14-29f9a3bf4211_84954dcf.jpeg',
  },
  {
    label: 'Biscoff Latte',
    url: '/assets/aistudio/cc57f848-e47d-41f4-b189-000207f29d8e_b19925de.jpeg',
  },
  {
    label: 'Strawberry Milk',
    url: '/assets/aistudio/a676728d-7906-4d52-bc8f-67dbcf59198e_8ced5971.jpeg',
  },
  {
    label: 'Taro Latte',
    url: '/assets/aistudio/ef0476a2-9083-45f4-a264-336164edaaa1_5c858e3f.jpeg',
  },
  {
    label: 'White House Sandwich',
    url: '/assets/aistudio/fb358911cb245bbea4b6b08776ef64c1_1c35a28a.jpg',
  },
  {
    label: 'Bacsilog',
    url: '/assets/aistudio/0ec7c228632e81fc33429dce2046c1a3_d2bd7400.jpg',
  },
  {
    label: 'Beefy Nachos',
    url: '/assets/menu/beefy_nachos.jpg',
  },
];

const STATUS_BADGE_MAP: Record<OrderStatus, { label: string; bg: string; text: string; border: string }> = {
  received: {
    label: 'Received',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-300',
  },
  preparing: {
    label: 'Brewing',
    bg: 'bg-sky-50',
    text: 'text-sky-800',
    border: 'border-sky-300',
  },
  ready: {
    label: 'Ready / Out',
    bg: 'bg-emerald-50',
    text: 'text-emerald-800',
    border: 'border-emerald-300',
  },
  completed: {
    label: 'Completed',
    bg: 'bg-[#F0E6DB]',
    text: 'text-[#3D2517]',
    border: 'border-[#D8C7B6]',
  },
};

const TAB_TITLES: Record<AdminTab, { title: string; subtitle: string }> = {
  overview: {
    title: 'Sales & Analytics Overview',
    subtitle: 'Real-time store revenue, fulfillment channels, and top-performing menu items',
  },
  orders: {
    title: 'Live Order Queue (KDS)',
    subtitle: 'Monitor incoming customer orders and advance kitchen preparation in real time',
  },
  menu: {
    title: 'Menu & Inventory Control',
    subtitle: 'Manage cafe prices, toggle Sold Out availability, and publish new menu items',
  },
  customers: {
    title: 'Customers & Loyalty Stamps',
    subtitle: 'Manage registered customer cards, stamp balances, and service feedback',
  },
  refunds: {
    title: 'Order Faults & Refund Requests',
    subtitle: 'Review customer issue tickets, approve remakes, and process refunds',
  },
  settings: {
    title: 'Store Operations, Team & Audit Trail',
    subtitle: 'Configure operating status, delivery fees, staff roles, and logs',
  },
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onReturnStorefront,
  onShowToast,
}) => {
  const {
    firebaseUser,
    isAuthReady,
    isAdmin,
    adminRole,
    signInWithGoogle,
    logout,
  } = useAuth();
  const {
    menuItems,
    isMenuSyncedWithCloud,
    storeSettings,
    seedDefaultMenuToCloud,
    upsertMenuItem,
    toggleMenuItemAvailability,
    toggleMenuItemBestSeller,
    deleteMenuItem,
    updateStoreSettings,
    logAdminAction,
  } = useStore();
  const { orders: localOrders, advanceOrderStatus: advanceLocalOrder } = useCart();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Live Firestore collections (only subscribed when verified admin)
  const [cloudOrders, setCloudOrders] = useState<Order[]>([]);
  const [cloudOrderIds, setCloudOrderIds] = useState<Set<string>>(new Set());
  const [customers, setCustomers] = useState<CustomerProfileRecord[]>([]);
  const [adminsList, setAdminsList] = useState<AdminUserRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<(AuditLogRecord & { createdAtMs?: number })[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [ticketStatusFilter, setTicketStatusFilter] = useState<'all' | SupportTicketStatus>('all');
  const [ticketReplyDrafts, setTicketReplyDrafts] = useState<Record<string, string>>({});
  const [updatingTicketId, setUpdatingTicketId] = useState<string | null>(null);
  const [ticketImagePreviewUrl, setTicketImagePreviewUrl] = useState<string | null>(null);

  // Search & Filter states
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [selectedOrderDetail, setSelectedOrderDetail] = useState<Order | null>(null);
  const [confirmDeleteOrder, setConfirmDeleteOrder] = useState<Order | null>(null);

  const [menuSearch, setMenuSearch] = useState('');
  const [menuCategoryFilter, setMenuCategoryFilter] = useState<'All' | Exclude<Category, 'All' | 'My Usuals'>>('All');
  const [editingMenuItem, setEditingMenuItem] = useState<MenuItem | null>(null);
  const [isNewMenuItemModal, setIsNewMenuItemModal] = useState(false);
  const [confirmDeleteMenu, setConfirmDeleteMenu] = useState<MenuItem | null>(null);
  const [isSeedingMenu, setIsSeedingMenu] = useState(false);

  const [customerSearch, setCustomerSearch] = useState('');

  // Store Settings draft form state
  const [draftSettings, setDraftSettings] = useState(storeSettings);
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  // Add Co-Admin form state
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<'admin' | 'staff'>('staff');
  const [isAddingAdmin, setIsAddingAdmin] = useState(false);

  // Menu Item Form Modal state
  const [menuForm, setMenuForm] = useState<{
    id: string;
    name: string;
    description: string;
    price: string;
    category: Exclude<Category, 'All' | 'My Usuals'>;
    image: string;
    tagsText: string;
    isBestSeller: boolean;
    canCustomize: boolean;
    isAvailable: boolean;
  }>({
    id: '',
    name: '',
    description: '',
    price: '150',
    category: 'Coffee',
    image: PRESET_CAFE_IMAGES[0].url,
    tagsText: 'Small · Medium · Large, Hot or Iced',
    isBestSeller: false,
    canCustomize: true,
    isAvailable: true,
  });
  const [isSavingMenuItem, setIsSavingMenuItem] = useState(false);

  const notify = (msg: string) => {
    if (onShowToast) onShowToast(msg);
  };

  useEffect(() => {
    setDraftSettings(storeSettings);
  }, [storeSettings]);

  // Subscribe to all Firestore Admin collections only when verified admin is authenticated
  useEffect(() => {
    if (!isAuthReady || !firebaseUser?.emailVerified || !isAdmin) {
      setCloudOrders([]);
      setCloudOrderIds(new Set());
      setCustomers([]);
      setAdminsList([]);
      setAuditLogs([]);
      setSupportTickets([]);
      return;
    }

    // 1. Live Orders Queue
    const unsubOrders = onSnapshot(
      collection(db, 'orders'),
      (snapshot) => {
        const ids = new Set<string>();
        const fetched: Order[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          const docId = String(d.id || docSnap.id);
          ids.add(docId);
          const createdTs = d.createdAt?.toMillis ? d.createdAt.toMillis() : Date.now();
          return {
            id: docId,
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
            orderType: (d.orderType as OrderType) || 'pickup',
            customerName: String(d.customerName || 'Guest'),
            contactNumber: String(d.contactNumber || ''),
            pickupTime: d.pickupTime,
            tableNumber: d.tableNumber,
            deliveryDetails: d.deliveryDetails,
            specialInstructions: d.specialInstructions,
            paymentMethod: (d.paymentMethod as PaymentMethod) || 'cash',
            paymentDetails: d.paymentDetails,
            status: (d.status as OrderStatus) || 'received',
            statusUpdatedAt: String(d.statusUpdatedAtDisplay || ''),
            rating: d.rating,
          };
        });
        fetched.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setCloudOrderIds(ids);
        setCloudOrders(fetched);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      }
    );

    // 2. Customers & Private Info
    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      async (snapshot) => {
        const baseList: CustomerProfileRecord[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            uid: String(d.uid || docSnap.id),
            displayName: String(d.displayName || 'Customer'),
            stampsCount: typeof d.stampsCount === 'number' ? d.stampsCount : 0,
            selectedTheme: d.selectedTheme,
            provider: d.provider || 'google',
            memberSince: d.memberSince,
          };
        });

        const enriched = await Promise.all(
          baseList.map(async (cust) => {
            try {
              const privSnap = await getDoc(doc(db, 'users', cust.uid, 'private', 'info'));
              if (privSnap.exists()) {
                const p = privSnap.data();
                return {
                  ...cust,
                  email: p.email ? String(p.email) : undefined,
                  phoneNumber: p.phoneNumber ? String(p.phoneNumber) : undefined,
                };
              }
            } catch {
              // ignore individual private lookup issue
            }
            return cust;
          })
        );
        setCustomers(enriched);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'users');
      }
    );

    // 3. Admins Team List
    const unsubAdmins = onSnapshot(
      collection(db, 'admins'),
      (snapshot) => {
        const list: AdminUserRecord[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          const createdDate = d.createdAt?.toDate
            ? d.createdAt.toDate().toLocaleDateString()
            : 'Active';
          return {
            uid: String(d.uid || docSnap.id),
            email: String(d.email || ''),
            name: String(d.name || 'Admin'),
            role: (d.role as AdminUserRecord['role']) || 'admin',
            addedBy: String(d.addedBy || BOOTSTRAPPED_ADMIN_EMAIL),
            createdAtDisplay: createdDate,
          };
        });
        setAdminsList(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'admins');
      }
    );

    // 4. Audit Trail Logs
    const unsubAudit = onSnapshot(
      collection(db, 'auditLogs'),
      (snapshot) => {
        const logs = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          const tsMs = d.createdAt?.toMillis ? d.createdAt.toMillis() : Date.now();
          const tsDisplay = d.createdAt?.toDate
            ? d.createdAt.toDate().toLocaleString([], {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })
            : 'Just now';
          return {
            id: String(d.id || docSnap.id),
            action: String(d.action || ''),
            targetType: (d.targetType as AuditLogRecord['targetType']) || 'settings',
            targetId: String(d.targetId || ''),
            adminUid: String(d.adminUid || ''),
            adminEmail: String(d.adminEmail || ''),
            createdAtDisplay: tsDisplay,
            createdAtMs: tsMs,
          };
        });
        logs.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setAuditLogs(logs);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'auditLogs');
      }
    );

    // 5. Support & Refund Tickets
    const unsubTickets = onSnapshot(
      query(collection(db, 'supportTickets'), limit(100)),
      (snapshot) => {
        const fetched: SupportTicket[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          const createdAtMs = d.createdAt?.toMillis ? d.createdAt.toMillis() : Date.now();
          return {
            id: String(d.id || docSnap.id),
            ticketNumber: String(d.ticketNumber || ''),
            userId: String(d.userId || ''),
            customerName: String(d.customerName || 'Customer'),
            customerEmail: String(d.customerEmail || ''),
            contactNumber: String(d.contactNumber || ''),
            orderNumber: String(d.orderNumber || ''),
            issueType: (d.issueType as SupportIssueType) || 'other',
            resolutionType: (d.resolutionType as SupportResolutionType) || 'remake',
            affectedItems: d.affectedItems ? String(d.affectedItems) : undefined,
            description: String(d.description || ''),
            refundAccount: d.refundAccount ? String(d.refundAccount) : undefined,
            proofImageUrl: d.proofImageUrl ? String(d.proofImageUrl) : undefined,
            status: (d.status as SupportTicketStatus) || 'open',
            adminResponse: d.adminResponse ? String(d.adminResponse) : undefined,
            createdAtDisplay: String(d.createdAtDisplay || ''),
            updatedAtDisplay: String(d.updatedAtDisplay || ''),
            createdAtMs,
          };
        });
        fetched.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setSupportTickets(fetched);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'supportTickets');
      }
    );

    return () => {
      unsubOrders();
      unsubUsers();
      unsubAdmins();
      unsubAudit();
      unsubTickets();
    };
  }, [isAuthReady, firebaseUser, isAdmin]);

  // Combine cloud orders + any local session-only orders so thesis testing works seamlessly
  const combinedOrders = useMemo(() => {
    const extras = localOrders.filter((lo) => !cloudOrderIds.has(lo.id));
    return [...cloudOrders, ...extras].sort(
      (a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)
    );
  }, [cloudOrders, cloudOrderIds, localOrders]);

  // Analytics Computations
  const analytics = useMemo(() => {
    const totalRevenue = combinedOrders.reduce((sum, o) => sum + (o.total || 0), 0);
    const totalOrders = combinedOrders.length;
    const avgOrderValue = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
    const activeQueueCount = combinedOrders.filter((o) => o.status !== 'completed').length;
    const completedCount = combinedOrders.filter((o) => o.status === 'completed').length;
    const completionRate = totalOrders > 0 ? Math.round((completedCount / totalOrders) * 100) : 0;

    const byOrderType: Record<OrderType, number> = {
      delivery: 0,
      pickup: 0,
      in_store: 0,
    };
    const byPayment: Record<PaymentMethod, number> = {
      gcash: 0,
      maya: 0,
      card: 0,
      cash: 0,
    };
    const itemStats: Record<string, { name: string; qty: number; revenue: number }> = {};

    combinedOrders.forEach((order) => {
      if (byOrderType[order.orderType] !== undefined) byOrderType[order.orderType] += 1;
      if (byPayment[order.paymentMethod] !== undefined) byPayment[order.paymentMethod] += 1;

      order.items.forEach((ci) => {
        const key = ci.menuItem?.name || 'Item';
        if (!itemStats[key]) {
          itemStats[key] = { name: key, qty: 0, revenue: 0 };
        }
        itemStats[key].qty += ci.quantity || 1;
        itemStats[key].revenue += ci.totalPrice || 0;
      });
    });

    const topItems = Object.values(itemStats)
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);

    const ratedOrders = combinedOrders.filter((o) => o.rating && o.rating.rating > 0);
    const avgRating =
      ratedOrders.length > 0
        ? (
            ratedOrders.reduce((acc, o) => acc + (o.rating?.rating || 0), 0) / ratedOrders.length
          ).toFixed(1)
        : '5.0';

    return {
      totalRevenue,
      totalOrders,
      avgOrderValue,
      activeQueueCount,
      completedCount,
      completionRate,
      byOrderType,
      byPayment,
      topItems,
      ratedOrders,
      avgRating,
    };
  }, [combinedOrders]);

  // Customer Order & Spend Aggregation
  const customerOrderStats = useMemo(() => {
    const map: Record<string, { count: number; spend: number }> = {};
    combinedOrders.forEach((o) => {
      if (!o.userId) return;
      if (!map[o.userId]) map[o.userId] = { count: 0, spend: 0 };
      map[o.userId].count += 1;
      map[o.userId].spend += o.total || 0;
    });
    return map;
  }, [combinedOrders]);

  // Filtered Orders
  const filteredOrders = useMemo(() => {
    const term = orderSearch.trim().toLowerCase();
    return combinedOrders.filter((o) => {
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
      if (!term) return true;
      return (
        o.orderNumber.toLowerCase().includes(term) ||
        o.customerName.toLowerCase().includes(term) ||
        o.contactNumber.toLowerCase().includes(term) ||
        (o.tableNumber || '').toLowerCase().includes(term)
      );
    });
  }, [combinedOrders, orderSearch, orderStatusFilter]);

  // Filtered Menu Items
  const filteredMenu = useMemo(() => {
    const term = menuSearch.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (menuCategoryFilter !== 'All' && item.category !== menuCategoryFilter) return false;
      if (!term) return true;
      return (
        item.name.toLowerCase().includes(term) ||
        item.description.toLowerCase().includes(term) ||
        item.category.toLowerCase().includes(term)
      );
    });
  }, [menuItems, menuSearch, menuCategoryFilter]);

  // Filtered Customers
  const filteredCustomers = useMemo(() => {
    const term = customerSearch.trim().toLowerCase();
    return customers.filter((c) => {
      if (!term) return true;
      return (
        c.displayName.toLowerCase().includes(term) ||
        (c.email || '').toLowerCase().includes(term) ||
        (c.phoneNumber || '').toLowerCase().includes(term)
      );
    });
  }, [customers, customerSearch]);

  // Handlers
  const handleAdminGoogleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    const res = await signInWithGoogle();
    setIsSigningIn(false);
    if (!res.success && res.error) {
      setAuthError(res.error);
    }
  };

  const handleSetOrderStatus = async (order: Order, nextStatus: OrderStatus) => {
    const timeNow = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const isCloud = cloudOrderIds.has(order.id);
    if (!isCloud) {
      advanceLocalOrder(order.id);
      notify(`Updated ${order.orderNumber} to ${nextStatus.toUpperCase()}`);
      return;
    }

    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: nextStatus,
        statusUpdatedAtDisplay: timeNow,
        updatedAt: serverTimestamp(),
      });
      if (selectedOrderDetail?.id === order.id) {
        setSelectedOrderDetail({ ...order, status: nextStatus, statusUpdatedAt: timeNow });
      }
      await logAdminAction(
        `Updated order ${order.orderNumber} status to "${nextStatus}"`,
        'order',
        order.id
      );
      const copy = getStatusNotificationCopy(order, nextStatus);
      notify(`${order.orderNumber}: ${copy.title}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleAdvanceOrder = (order: Order) => {
    const nextMap: Record<OrderStatus, OrderStatus | null> = {
      received: 'preparing',
      preparing: 'ready',
      ready: 'completed',
      completed: null,
    };
    const next = nextMap[order.status];
    if (next) {
      void handleSetOrderStatus(order, next);
    }
  };

  const handleDeleteOrder = async (order: Order) => {
    if (!cloudOrderIds.has(order.id)) {
      setConfirmDeleteOrder(null);
      notify('Local session preview order dismissed.');
      return;
    }
    try {
      await deleteDoc(doc(db, 'orders', order.id));
      await logAdminAction(`Deleted order ${order.orderNumber}`, 'order', order.id);
      setConfirmDeleteOrder(null);
      if (selectedOrderDetail?.id === order.id) setSelectedOrderDetail(null);
      notify(`Deleted order ${order.orderNumber}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `orders/${order.id}`);
    }
  };

  const openCreateMenuModal = () => {
    setIsNewMenuItemModal(true);
    setEditingMenuItem(null);
    setMenuForm({
      id: `whc-item-${Date.now()}`,
      name: '',
      description: '',
      price: '150',
      category: 'Coffee',
      image: PRESET_CAFE_IMAGES[1].url,
      tagsText: 'Small · Medium · Large, House Special',
      isBestSeller: false,
      canCustomize: true,
      isAvailable: true,
    });
  };

  const openEditMenuModal = (item: MenuItem) => {
    setIsNewMenuItemModal(false);
    setEditingMenuItem(item);
    setMenuForm({
      id: item.id,
      name: item.name,
      description: item.description,
      price: String(item.price),
      category: MENU_CATEGORIES.includes(item.category as Exclude<Category, 'All' | 'My Usuals'>)
        ? (item.category as Exclude<Category, 'All' | 'My Usuals'>)
        : 'Coffee',
      image: item.image,
      tagsText: (item.tags || []).join(', '),
      isBestSeller: Boolean(item.isBestSeller),
      canCustomize: item.canCustomize !== false,
      isAvailable: item.isAvailable !== false,
    });
  };

  const handleSaveMenuForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!menuForm.name.trim() || !menuForm.description.trim()) return;
    setIsSavingMenuItem(true);
    try {
      const tags = menuForm.tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 8);
      const itemPayload: MenuItem = {
        id: menuForm.id,
        name: menuForm.name.trim(),
        description: menuForm.description.trim(),
        price: Math.max(0, Number(menuForm.price) || 0),
        category: menuForm.category,
        image: menuForm.image.trim() || PRESET_CAFE_IMAGES[1].url,
        tags,
        isBestSeller: menuForm.isBestSeller,
        canCustomize: menuForm.canCustomize,
        isAvailable: menuForm.isAvailable,
        sortOrder: editingMenuItem?.sortOrder ?? menuItems.length,
      };
      await upsertMenuItem(itemPayload, isNewMenuItemModal);
      setEditingMenuItem(null);
      setIsNewMenuItemModal(false);
      notify(
        isNewMenuItemModal
          ? `Added "${itemPayload.name}" to White Haven menu.`
          : `Updated "${itemPayload.name}".`
      );
    } finally {
      setIsSavingMenuItem(false);
    }
  };

  const handleConfirmDeleteMenu = async () => {
    if (!confirmDeleteMenu) return;
    const name = confirmDeleteMenu.name;
    await deleteMenuItem(confirmDeleteMenu.id);
    setConfirmDeleteMenu(null);
    notify(`Removed "${name}" from the menu.`);
  };

  const handleSeedCloudMenu = async () => {
    setIsSeedingMenu(true);
    try {
      const count = await seedDefaultMenuToCloud();
      notify(`Synced ${count} menu items to Cloud Firestore.`);
    } finally {
      setIsSeedingMenu(false);
    }
  };

  const handleAdjustCustomerStamps = async (customer: CustomerProfileRecord, nextStamps: number) => {
    const clamped = Math.max(0, Math.min(8, Math.round(nextStamps)));
    const path = `users/${customer.uid}`;
    try {
      await updateDoc(doc(db, 'users', customer.uid), {
        stampsCount: clamped,
        updatedAt: serverTimestamp(),
      });
      await logAdminAction(
        `Set loyalty stamps for ${customer.displayName} to ${clamped}/8`,
        'customer',
        customer.uid
      );
      notify(`${customer.displayName}'s card updated to ${clamped}/8 stamps.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleSaveStoreSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    try {
      await updateStoreSettings(draftSettings);
      notify('White Haven Café settings saved and live across all devices.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handlePromoteCoAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUid = newAdminUid.trim().replace(/[^a-zA-Z0-9_-]/g, '');
    const cleanEmail = newAdminEmail.trim();
    const cleanName = newAdminName.trim() || cleanEmail.split('@')[0] || 'Staff';
    if (!cleanUid || !cleanEmail) return;

    setIsAddingAdmin(true);
    const path = `admins/${cleanUid}`;
    try {
      await setDoc(doc(db, 'admins', cleanUid), {
        uid: cleanUid,
        email: cleanEmail.slice(0, 200),
        name: cleanName.slice(0, 120),
        role: newAdminRole,
        addedBy: (auth.currentUser?.email || BOOTSTRAPPED_ADMIN_EMAIL).slice(0, 200),
        createdAt: serverTimestamp(),
      });
      await logAdminAction(
        `Added ${cleanEmail} as ${newAdminRole}`,
        'team',
        cleanUid
      );
      setNewAdminUid('');
      setNewAdminEmail('');
      setNewAdminName('');
      notify(`Granted ${newAdminRole} access to ${cleanEmail}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    } finally {
      setIsAddingAdmin(false);
    }
  };

  const handleRemoveCoAdmin = async (record: AdminUserRecord) => {
    if (record.uid === firebaseUser?.uid) return;
    const path = `admins/${record.uid}`;
    try {
      await deleteDoc(doc(db, 'admins', record.uid));
      await logAdminAction(`Revoked admin access for ${record.email}`, 'team', record.uid);
      notify(`Removed ${record.email} from admin team.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleUpdateSupportTicket = async (
    ticket: SupportTicket,
    nextStatus: SupportTicketStatus
  ) => {
    const replyText = (
      ticketReplyDrafts[ticket.id] !== undefined
        ? ticketReplyDrafts[ticket.id]
        : ticket.adminResponse || ''
    )
      .trim()
      .slice(0, 600);
    const nowDisplay = new Date()
      .toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
      .slice(0, 40);

    setUpdatingTicketId(ticket.id);
    const path = `supportTickets/${ticket.id}`;
    try {
      const payload = stripUndefined({
        status: nextStatus,
        adminResponse: replyText || undefined,
        updatedAtDisplay: nowDisplay,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'supportTickets', ticket.id), payload);
      await logAdminAction(
        `Updated support ticket ${ticket.ticketNumber} (${ticket.orderNumber}) to "${nextStatus}"`,
        'support',
        ticket.id
      );
      notify(`Ticket ${ticket.ticketNumber} updated to ${TICKET_STATUS_META[nextStatus].label}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } finally {
      setUpdatingTicketId(null);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Order Number',
      'Time',
      'Customer',
      'Contact',
      'Order Type',
      'Payment Method',
      'Items Count',
      'Subtotal',
      'Discount',
      'Delivery Fee',
      'Total',
      'Status',
    ];
    const rows = combinedOrders.map((o) => [
      o.orderNumber,
      o.createdAt,
      `"${(o.customerName || '').replace(/"/g, '""')}"`,
      `"${(o.contactNumber || '').replace(/"/g, '""')}"`,
      o.orderType,
      o.paymentMethod,
      String(o.items.reduce((acc, i) => acc + i.quantity, 0)),
      String(o.subtotal),
      String((o.discount || 0) + (o.loyaltyDiscount || 0)),
      String(o.deliveryFee || 0),
      String(o.total),
      o.status,
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `white-haven-sales-${new Date().toISOString().split('T')[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify('Sales CSV report downloaded.');
  };

  // =========================================================================
  // ACCESS GATE 1: Loading Auth State
  // =========================================================================
  if (!isAuthReady) {
    return (
      <div className="min-h-[75dvh] flex items-center justify-center p-4 sm:p-6 bg-[#FAF7F2]">
        <div className="rounded-2xl border border-[#DECDBE] bg-white p-5 sm:p-8 max-w-sm w-full text-center space-y-3">
          <RefreshCw className="w-7 h-7 text-[#8C5332] animate-spin mx-auto" />
          <p className="font-serif-cafe text-lg font-bold text-[#2C1810]">
            Verifying Administrator Session
          </p>
          <p className="text-xs text-[#7C6656]">Connecting to White Haven cloud workspace...</p>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ACCESS GATE 2: Must sign in via Google Auth
  // =========================================================================
  if (!firebaseUser || !firebaseUser.emailVerified) {
    return (
      <div className="min-h-[82dvh] flex items-center justify-center p-4 bg-[#EFE7DD]">
        <div className="w-full max-w-md rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-5 sm:p-8 shadow-sm space-y-6 text-center">
          <div className="flex justify-center">
            <CafeLogo size="md" variant="stacked" />
          </div>

          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EFE7DD] border border-[#DECDBE] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#8C5332]">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Admin Operations Console</span>
            </div>
            <h1 className="font-serif-cafe text-2xl font-bold text-[#2C1810]">
              White Haven Staff Sign-In
            </h1>
            <p className="text-xs text-[#6F4E37] leading-relaxed">
              Sign in with your authorized Google administrator account to manage live orders, menu inventory, loyalty stamps, and store operations.
            </p>
          </div>

          {authError && (
            <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs font-medium text-red-800 text-left">
              {authError}
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              onClick={handleAdminGoogleSignIn}
              disabled={isSigningIn}
              className="w-full flex items-center justify-center gap-2.5 rounded-xl bg-[#3D2517] hover:bg-[#2C1810] disabled:opacity-60 text-[#FAF7F2] py-3 px-4 text-sm font-bold transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                />
              </svg>
              <span>{isSigningIn ? 'Signing in...' : 'Sign in with Google'}</span>
            </button>

            <button
              type="button"
              onClick={onReturnStorefront}
              className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-[#DECDBE] bg-white hover:bg-[#EFE7DD] text-[#3D2517] py-2.5 px-4 text-xs font-semibold transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Storefront</span>
            </button>
          </div>

          <div className="rounded-xl bg-[#EFE7DD]/70 border border-[#DECDBE] p-3 text-[11px] text-[#5D4037] text-left space-y-1">
            <p className="font-bold text-[#2C1810]">Store Owner Accounts</p>
            <p className="font-mono text-[11px] text-[#8C5332] break-all">
              {BOOTSTRAPPED_ADMIN_EMAILS.join(' · ')}
            </p>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ACCESS GATE 3: Signed in via Google, check RBAC Admin privilege
  // =========================================================================
  if (!isAdmin) {
    return (
      <div className="min-h-[82dvh] flex items-center justify-center p-4 bg-[#EFE7DD]">
        <div className="w-full max-w-md rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-5 sm:p-8 shadow-sm space-y-5 text-center">
          <div className="w-12 h-12 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>

          <div className="space-y-1.5">
            <h1 className="font-serif-cafe text-xl font-bold text-[#2C1810]">
              Administrator Access Restricted
            </h1>
            <p className="text-xs text-[#6F4E37] leading-relaxed">
              Your signed-in Google account (<span className="font-semibold text-[#2C1810]">{firebaseUser.email}</span>) does not have Admin or Staff privileges.
            </p>
          </div>

          <div className="rounded-xl bg-white border border-[#DECDBE] p-3.5 text-left text-xs space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#7C6656] block">
              Your Account UID (for Co-Admin Promotion)
            </span>
            <code className="block font-mono text-[11px] text-[#3D2517] break-all select-all">
              {firebaseUser.uid}
            </code>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={logout}
              className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-[#3D2517] hover:bg-[#2C1810] text-[#FAF7F2] py-2.5 px-4 text-xs font-bold transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Switch Google Account</span>
            </button>
            <button
              type="button"
              onClick={onReturnStorefront}
              className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-[#DECDBE] bg-white hover:bg-[#EFE7DD] text-[#3D2517] py-2.5 px-4 text-xs font-semibold transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Storefront</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // AUTHENTICATED ADMIN DASHBOARD SHELL
  // =========================================================================
  const openSupportTicketsCount = supportTickets.filter(
    (t) => t.status === 'open' || t.status === 'reviewing'
  ).length;

  const navTabs: { id: AdminTab; label: string; icon: React.FC<{ className?: string }>; badge?: number }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    {
      id: 'orders',
      label: 'Order Queue',
      icon: ClipboardList,
      badge: analytics.activeQueueCount > 0 ? analytics.activeQueueCount : undefined,
    },
    { id: 'menu', label: 'Menu & Stock', icon: Coffee },
    { id: 'customers', label: 'Customers', icon: Users },
    {
      id: 'refunds',
      label: 'Faults & Refunds',
      icon: LifeBuoy,
      badge: openSupportTicketsCount > 0 ? openSupportTicketsCount : undefined,
    },
    { id: 'settings', label: 'Settings & Audit', icon: Settings },
  ];

  const maxOrderTypeCount = Math.max(
    1,
    analytics.byOrderType.delivery,
    analytics.byOrderType.pickup,
    analytics.byOrderType.in_store
  );

  const maxTopItemQty = Math.max(1, ...(analytics.topItems.map((i) => i.qty)));

  return (
    <div className="min-h-[100dvh] bg-[#F5EFE6] text-[#2C1810] flex overflow-x-clip">
      {/* Mobile Sidebar Backdrop */}
      {isMobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setIsMobileSidebarOpen(false)}
        />
      )}

      {/* Left Fixed Sidebar (256px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 h-[100dvh] lg:sticky lg:top-0 bg-[#2C1810] text-[#FAF7F2] flex flex-col justify-between border-r border-[#4A2E1B] overflow-y-auto shrink-0 transition-transform duration-200 lg:translate-x-0 ${
          isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          {/* Sidebar Brand Header */}
          <div className="h-16 px-5 flex items-center justify-between border-b border-[#4A2E1B]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#8C5332] text-amber-200 flex items-center justify-center font-serif-cafe font-bold text-sm shrink-0">
                WH
              </div>
              <div className="min-w-0">
                <span className="font-serif-cafe text-sm font-bold block truncate leading-tight">
                  White Haven
                </span>
                <span className="text-[10px] uppercase tracking-widest text-amber-300/90 block">
                  Admin Console
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-[#DECDBE] hover:bg-white/10 cursor-pointer"
              aria-label="Close admin sidebar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Sidebar Nav Links */}
          <nav className="p-3 space-y-1">
            <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-[#C5B4A5]">
              Management
            </p>
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setIsMobileSidebarOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#8C5332] text-white'
                      : 'text-[#DECDBE] hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{tab.label}</span>
                  </span>
                  {tab.badge !== undefined && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums bg-amber-400 text-[#2C1810]">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Store Status Summary Box */}
          <div className="mx-3 mt-4 rounded-xl border border-[#4A2E1B] bg-[#23120C] p-3.5 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#DECDBE]">Storefront</span>
              <span
                className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                  storeSettings.isStoreOpen
                    ? 'bg-emerald-900/60 text-emerald-300 border border-emerald-700/50'
                    : 'bg-red-900/60 text-red-200 border border-red-700/50'
                }`}
              >
                {storeSettings.isStoreOpen ? 'OPEN' : 'CLOSED'}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#DECDBE]">Cloud Menu</span>
              <span className="font-mono text-[10px] text-amber-200 tabular-nums">
                {isMenuSyncedWithCloud ? `${menuItems.length} Synced` : 'Local Fallback'}
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Admin Profile & Back to Store */}
        <div className="p-3 border-t border-[#4A2E1B] space-y-2">
          <button
            type="button"
            onClick={onReturnStorefront}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#5D4037] bg-[#3D2517] hover:bg-[#4A2E1B] text-[#FAF7F2] py-2 px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Store className="w-3.5 h-3.5 text-amber-300" />
            <span>View Customer Storefront</span>
          </button>

          <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-[#23120C]">
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">
                {firebaseUser.displayName || 'Admin'}
              </p>
              <p className="text-[10px] text-[#C5B4A5] truncate">
                {adminRole || 'super_admin'} · {firebaseUser.email}
              </p>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Sign Out"
              className="p-1.5 rounded-lg text-[#DECDBE] hover:text-red-300 hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Utility Header Bar */}
        <header className="h-16 bg-[#FAF7F2] border-b border-[#DECDBE] px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-[#DECDBE] bg-white text-[#3D2517] cursor-pointer min-h-[38px] min-w-[38px] flex items-center justify-center shrink-0"
              aria-label="Open admin navigation"
            >
              <MenuIcon className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[#7C6656] flex items-center gap-1.5">
                <span>Admin Portal</span>
                <span>/</span>
                <span className="text-[#8C5332]">{TAB_TITLES[activeTab].title}</span>
              </div>
              <p className="text-xs text-[#5D4037] hidden sm:block truncate">
                {TAB_TITLES[activeTab].subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isMenuSyncedWithCloud && (
              <button
                type="button"
                onClick={handleSeedCloudMenu}
                disabled={isSeedingMenu}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-900 px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {isSeedingMenu ? 'Syncing...' : 'Sync Menu to Cloud'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DECDBE] bg-white hover:bg-[#EFE7DD] text-[#2C1810] px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-[#8C5332]" />
              <span className="hidden sm:inline">Export CSV</span>
            </button>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <div className="p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {/* =============================================================== */}
          {/* TAB 1: OVERVIEW & ANALYTICS                                     */}
          {/* =============================================================== */}
          {activeTab === 'overview' && (
            <>
              {!isMenuSyncedWithCloud && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-amber-950">
                      Initialize Cloud Menu Database
                    </h2>
                    <p className="text-xs text-amber-900 mt-0.5">
                      Your 29 cafe items are currently using default catalog data. Sync them to Cloud Firestore once so price updates and Sold Out toggles apply immediately for all guests.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSeedCloudMenu}
                    disabled={isSeedingMenu}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#3D2517] hover:bg-[#2C1810] text-white px-4 py-2.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <CloudUpload className="w-4 h-4 text-amber-300" />
                    <span>{isSeedingMenu ? 'Syncing Menu...' : 'Sync Default Menu Now'}</span>
                  </button>
                </div>
              )}

              {/* 4 KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-5 space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#7C6656]">
                    Total Revenue
                  </span>
                  <div className="text-2xl sm:text-3xl font-bold text-[#2C1810] tabular-nums">
                    ₱{formatPrice(analytics.totalRevenue)}
                  </div>
                  <p className="text-xs text-[#6F4E37] tabular-nums">
                    Across {analytics.totalOrders} tracked orders
                  </p>
                </div>

                <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-5 space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#7C6656]">
                    Active Kitchen Queue
                  </span>
                  <div className="text-2xl sm:text-3xl font-bold text-[#8C5332] tabular-nums">
                    {analytics.activeQueueCount}
                  </div>
                  <p className="text-xs text-[#6F4E37] tabular-nums">
                    {analytics.completedCount} completed ({analytics.completionRate}% rate)
                  </p>
                </div>

                <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-5 space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#7C6656]">
                    Average Order Value
                  </span>
                  <div className="text-2xl sm:text-3xl font-bold text-[#2C1810] tabular-nums">
                    ₱{formatPrice(analytics.avgOrderValue)}
                  </div>
                  <p className="text-xs text-[#6F4E37] tabular-nums">
                    Menu items listed: {menuItems.length}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-5 space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#7C6656]">
                    Registered Members
                  </span>
                  <div className="text-2xl sm:text-3xl font-bold text-[#2C1810] tabular-nums">
                    {customers.length}
                  </div>
                  <p className="text-xs text-[#6F4E37] tabular-nums">
                    Avg guest rating: {analytics.avgRating} / 5.0
                  </p>
                </div>
              </div>

              {/* Charts Row */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {/* Order Fulfillment & Payment Channels */}
                <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-4 sm:p-6 space-y-5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-serif-cafe text-lg font-bold text-[#2C1810]">
                      Order Channels & Payment Mix
                    </h2>
                    <span className="text-xs text-[#7C6656] tabular-nums">
                      {analytics.totalOrders} total
                    </span>
                  </div>

                  <div className="space-y-3">
                    {(
                      [
                        { key: 'delivery', label: 'Doorstep Delivery', color: '#8C5332' },
                        { key: 'pickup', label: 'Counter Pick-up', color: '#3D2517' },
                        { key: 'in_store', label: 'In-Store Dine-in', color: '#C29B63' },
                      ] as const
                    ).map((channel) => {
                      const count = analytics.byOrderType[channel.key];
                      const pct = Math.round((count / maxOrderTypeCount) * 100);
                      return (
                        <div key={channel.key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#2C1810]">{channel.label}</span>
                            <span className="font-bold text-[#5D4037] tabular-nums">{count}</span>
                          </div>
                          <svg className="w-full h-2.5 rounded-full bg-[#EFE7DD] overflow-hidden" viewBox="0 0 100 10" preserveAspectRatio="none">
                            <rect
                              x="0"
                              y="0"
                              width={count === 0 ? 0 : Math.max(4, pct)}
                              height="10"
                              rx="5"
                              fill={channel.color}
                            />
                          </svg>
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-4 border-t border-[#DECDBE] grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                    {(
                      [
                        { key: 'gcash', label: 'GCash' },
                        { key: 'maya', label: 'Maya' },
                        { key: 'card', label: 'Card' },
                        { key: 'cash', label: 'Cash' },
                      ] as const
                    ).map((pm) => (
                      <div
                        key={pm.key}
                        className="rounded-xl border border-[#DECDBE] bg-white py-2.5 px-2"
                      >
                        <div className="text-[11px] font-semibold text-[#7C6656]">{pm.label}</div>
                        <div className="text-base font-bold text-[#2C1810] tabular-nums mt-0.5">
                          {analytics.byPayment[pm.key]}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Top Selling Menu Items */}
                <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-4 sm:p-6 space-y-5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-serif-cafe text-lg font-bold text-[#2C1810]">
                      Top-Selling Menu Items
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('menu')}
                      className="text-xs font-bold text-[#8C5332] hover:underline cursor-pointer"
                    >
                      Manage Menu
                    </button>
                  </div>

                  {analytics.topItems.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[#7C6656]">
                      No orders recorded yet. New customer orders will populate top-selling analytics automatically.
                    </div>
                  ) : (
                    <div className="space-y-3.5">
                      {analytics.topItems.map((item, idx) => {
                        const pct = Math.round((item.qty / maxTopItemQty) * 100);
                        return (
                          <div key={item.name} className="space-y-1">
                            <div className="flex items-center justify-between text-xs gap-2">
                              <span className="font-semibold text-[#2C1810] truncate">
                                {idx + 1}. {item.name}
                              </span>
                              <span className="text-[#5D4037] font-bold tabular-nums shrink-0">
                                {item.qty} sold · ₱{formatPrice(item.revenue)}
                              </span>
                            </div>
                            <svg className="w-full h-2.5 rounded-full bg-[#EFE7DD] overflow-hidden" viewBox="0 0 100 10" preserveAspectRatio="none">
                              <rect
                                x="0"
                                y="0"
                                width={Math.max(5, pct)}
                                height="10"
                                rx="5"
                                fill={idx === 0 ? '#8C5332' : '#5D4037'}
                              />
                            </svg>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Latest Queue Snapshot */}
              <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] overflow-hidden">
                <div className="px-4 sm:px-6 py-4 border-b border-[#DECDBE] flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-serif-cafe text-lg font-bold text-[#2C1810]">
                    Recent Incoming Orders
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    className="text-xs font-bold text-[#8C5332] hover:underline cursor-pointer"
                  >
                    Open Kitchen Queue
                  </button>
                </div>

                {combinedOrders.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#7C6656]">
                    No live orders in the queue right now.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#EFE7DD]/70 text-[#5D4037] uppercase text-[10px] font-bold tracking-wider border-b border-[#DECDBE]">
                        <tr>
                          <th className="px-5 py-3">Order</th>
                          <th className="px-5 py-3">Customer</th>
                          <th className="px-5 py-3">Channel</th>
                          <th className="px-5 py-3 text-right">Total</th>
                          <th className="px-5 py-3">Status</th>
                          <th className="px-5 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DECDBE]">
                        {combinedOrders.slice(0, 6).map((ord) => {
                          const badge = STATUS_BADGE_MAP[ord.status];
                          return (
                            <tr key={ord.id} className="hover:bg-white/60 transition-colors">
                              <td className="px-5 py-3 font-mono font-bold text-[#2C1810] whitespace-nowrap">
                                {ord.orderNumber}
                                <span className="block font-sans text-[10px] font-normal text-[#7C6656]">
                                  {ord.createdAt}
                                </span>
                              </td>
                              <td className="px-5 py-3 font-semibold text-[#2C1810]">
                                {ord.customerName}
                              </td>
                              <td className="px-5 py-3 capitalize text-[#5D4037]">
                                {ord.orderType === 'in_store'
                                  ? `Dine-in (${ord.tableNumber || 'Table'})`
                                  : ord.orderType}
                              </td>
                              <td className="px-5 py-3 text-right font-bold tabular-nums text-[#8C5332]">
                                ₱{formatPrice(ord.total)}
                              </td>
                              <td className="px-5 py-3">
                                <span
                                  className={`inline-block px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${badge.bg} ${badge.text} ${badge.border}`}
                                >
                                  {badge.label}
                                </span>
                              </td>
                              <td className="px-5 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => setSelectedOrderDetail(ord)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#DECDBE] bg-white hover:bg-[#EFE7DD] px-2.5 py-1 text-[11px] font-semibold text-[#2C1810] cursor-pointer whitespace-nowrap"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>Details</span>
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {/* =============================================================== */}
          {/* TAB 2: LIVE ORDER QUEUE (KITCHEN DISPLAY SYSTEM)                */}
          {/* =============================================================== */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              {/* Filter & Search Toolbar */}
              <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'All Orders', count: combinedOrders.length },
                      {
                        id: 'received',
                        label: 'Received',
                        count: combinedOrders.filter((o) => o.status === 'received').length,
                      },
                      {
                        id: 'preparing',
                        label: 'Brewing',
                        count: combinedOrders.filter((o) => o.status === 'preparing').length,
                      },
                      {
                        id: 'ready',
                        label: 'Ready / Out',
                        count: combinedOrders.filter((o) => o.status === 'ready').length,
                      },
                      {
                        id: 'completed',
                        label: 'Completed',
                        count: combinedOrders.filter((o) => o.status === 'completed').length,
                      },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setOrderStatusFilter(st.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                        orderStatusFilter === st.id
                          ? 'bg-[#3D2517] text-white'
                          : 'bg-white border border-[#DECDBE] text-[#5D4037] hover:bg-[#EFE7DD]'
                      }`}
                    >
                      {st.label} ({st.count})
                    </button>
                  ))}
                </div>

                <div className="relative w-full xl:w-72">
                  <Search className="w-4 h-4 text-[#7C6656] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search Order #, guest, table..."
                    className="w-full rounded-xl border border-[#DECDBE] bg-white pl-9 pr-3 py-2 text-xs text-[#2C1810] focus:outline-none focus:ring-1 focus:ring-[#8C5332]"
                  />
                </div>
              </div>

              {/* Orders Table */}
              <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] overflow-hidden">
                {filteredOrders.length === 0 ? (
                  <div className="p-12 text-center space-y-2">
                    <ClipboardList className="w-8 h-8 text-[#A8988B] mx-auto" />
                    <p className="font-serif-cafe text-base font-bold text-[#2C1810]">
                      No Matching Orders
                    </p>
                    <p className="text-xs text-[#7C6656]">
                      When guests place orders from the storefront, they appear here immediately for barista processing.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#EFE7DD]/80 text-[#5D4037] uppercase text-[10px] font-bold tracking-wider border-b border-[#DECDBE]">
                        <tr>
                          <th className="px-4 py-3">Ticket</th>
                          <th className="px-4 py-3">Customer</th>
                          <th className="px-4 py-3">Items</th>
                          <th className="px-4 py-3">Fulfillment</th>
                          <th className="px-4 py-3 text-right">Total</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Kitchen Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DECDBE]">
                        {filteredOrders.map((ord) => {
                          const badge = STATUS_BADGE_MAP[ord.status];
                          const nextActionLabel =
                            ord.status === 'received'
                              ? 'Start Brewing'
                              : ord.status === 'preparing'
                              ? ord.orderType === 'delivery'
                                ? 'Dispatch Rider'
                                : 'Mark Ready'
                              : ord.status === 'ready'
                              ? 'Complete Order'
                              : null;

                          return (
                            <tr key={ord.id} className="hover:bg-white/70 transition-colors align-top">
                              <td className="px-4 py-3.5 whitespace-nowrap">
                                <span className="font-mono font-bold text-[#2C1810] block">
                                  {ord.orderNumber}
                                </span>
                                <span className="text-[10px] text-[#7C6656] block mt-0.5">
                                  {ord.createdAt}
                                </span>
                                {!cloudOrderIds.has(ord.id) && (
                                  <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 text-[9px] font-semibold">
                                    Local Preview
                                  </span>
                                )}
                              </td>

                              <td className="px-4 py-3.5 min-w-[140px]">
                                <span className="font-bold text-[#2C1810] block">
                                  {ord.customerName}
                                </span>
                                <span className="text-[11px] text-[#7C6656] block">
                                  {ord.contactNumber}
                                </span>
                              </td>

                              <td className="px-4 py-3.5 min-w-[200px]">
                                <ul className="space-y-0.5 text-[#3D2517]">
                                  {ord.items.slice(0, 3).map((ci, idx) => (
                                    <li key={idx} className="truncate max-w-[240px]">
                                      <span className="font-bold tabular-nums">{ci.quantity}×</span>{' '}
                                      {ci.menuItem.name}
                                    </li>
                                  ))}
                                  {ord.items.length > 3 && (
                                    <li className="text-[10px] text-[#8C5332] font-semibold">
                                      +{ord.items.length - 3} more items
                                    </li>
                                  )}
                                </ul>
                              </td>

                              <td className="px-4 py-3.5 whitespace-nowrap">
                                <span className="font-semibold text-[#2C1810] capitalize block">
                                  {ord.orderType === 'in_store' ? 'Dine-In' : ord.orderType}
                                </span>
                                <span className="text-[11px] text-[#7C6656] block max-w-[160px] truncate">
                                  {ord.orderType === 'in_store'
                                    ? ord.tableNumber || 'Counter'
                                    : ord.orderType === 'pickup'
                                    ? ord.pickupTime || 'ASAP'
                                    : ord.deliveryDetails?.barangay || 'Delivery'}
                                </span>
                              </td>

                              <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                <span className="font-bold text-[#8C5332] tabular-nums block">
                                  ₱{formatPrice(ord.total)}
                                </span>
                                <span className="text-[10px] uppercase text-[#7C6656] font-semibold">
                                  {ord.paymentMethod}
                                </span>
                              </td>

                              <td className="px-4 py-3.5 whitespace-nowrap">
                                <span
                                  className={`inline-block px-2.5 py-1 rounded-md border text-[11px] font-bold ${badge.bg} ${badge.text} ${badge.border}`}
                                >
                                  {badge.label}
                                </span>
                              </td>

                              <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  {nextActionLabel && (
                                    <button
                                      type="button"
                                      onClick={() => handleAdvanceOrder(ord)}
                                      className="rounded-lg bg-[#8C5332] hover:bg-[#6F3E22] text-white px-3 py-1.5 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                                    >
                                      {nextActionLabel}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setSelectedOrderDetail(ord)}
                                    title="Inspect Ticket"
                                    className="p-1.5 rounded-lg border border-[#DECDBE] bg-white hover:bg-[#EFE7DD] text-[#3D2517] cursor-pointer"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteOrder(ord)}
                                    title="Delete Order"
                                    className="p-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 3: MENU & INVENTORY CRUD                                    */}
          {/* =============================================================== */}
          {activeTab === 'menu' && (
            <div className="space-y-4">
              {/* Header Controls */}
              <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMenuCategoryFilter('All')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      menuCategoryFilter === 'All'
                        ? 'bg-[#3D2517] text-white'
                        : 'bg-white border border-[#DECDBE] text-[#5D4037] hover:bg-[#EFE7DD]'
                    }`}
                  >
                    All ({menuItems.length})
                  </button>
                  {MENU_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setMenuCategoryFilter(cat)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        menuCategoryFilter === cat
                          ? 'bg-[#3D2517] text-white'
                          : 'bg-white border border-[#DECDBE] text-[#5D4037] hover:bg-[#EFE7DD]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <div className="relative min-w-0 flex-1 xl:w-56">
                    <Search className="w-4 h-4 text-[#7C6656] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={menuSearch}
                      onChange={(e) => setMenuSearch(e.target.value)}
                      placeholder="Search menu..."
                      className="w-full rounded-xl border border-[#DECDBE] bg-white pl-9 pr-3 py-2 text-xs text-[#2C1810] focus:outline-none focus:ring-1 focus:ring-[#8C5332]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={openCreateMenuModal}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#3D2517] hover:bg-[#2C1810] text-white px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4 text-amber-300" />
                    <span>Add Item</span>
                  </button>
                </div>
              </div>

              {/* Menu Table */}
              <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#EFE7DD]/80 text-[#5D4037] uppercase text-[10px] font-bold tracking-wider border-b border-[#DECDBE]">
                      <tr>
                        <th className="px-4 py-3">Item</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3 text-right">Price</th>
                        <th className="px-4 py-3">Highlight</th>
                        <th className="px-4 py-3">Stock Status</th>
                        <th className="px-4 py-3 text-right">Manage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DECDBE]">
                      {filteredMenu.map((item) => {
                        const available = item.isAvailable !== false;
                        return (
                          <tr key={item.id} className="hover:bg-white/70 transition-colors">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3 min-w-[200px]">
                                <img
                                  src={item.image}
                                  alt={item.name}
                                  referrerPolicy="no-referrer"
                                  onError={(e) => {
                                    (e.target as HTMLImageElement).src = PRESET_CAFE_IMAGES[2].url;
                                  }}
                                  className="w-11 h-11 rounded-xl object-cover border border-[#DECDBE] shrink-0"
                                />
                                <div className="min-w-0">
                                  <span className="font-bold text-[#2C1810] block truncate">
                                    {item.name}
                                  </span>
                                  <span className="text-[11px] text-[#7C6656] block truncate max-w-[260px]">
                                    {item.description}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-[#5D4037] font-medium">
                              {item.category}
                            </td>
                            <td className="px-4 py-3 text-right font-bold tabular-nums text-[#8C5332] whitespace-nowrap">
                              ₱{formatPrice(item.price)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => toggleMenuItemBestSeller(item)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                                  item.isBestSeller
                                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                                    : 'bg-white border-[#DECDBE] text-[#7C6656] hover:bg-[#EFE7DD]'
                                }`}
                              >
                                <Sparkles className="w-3 h-3" />
                                <span>{item.isBestSeller ? 'Best Seller' : 'Standard'}</span>
                              </button>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => toggleMenuItemAvailability(item)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                                  available
                                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                    : 'bg-red-50 border-red-300 text-red-700'
                                }`}
                              >
                                {available ? (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>In Stock</span>
                                  </>
                                ) : (
                                  <>
                                    <XCircle className="w-3.5 h-3.5" />
                                    <span>Sold Out</span>
                                  </>
                                )}
                              </button>
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditMenuModal(item)}
                                  title="Edit Item"
                                  className="p-1.5 rounded-lg border border-[#DECDBE] bg-white hover:bg-[#EFE7DD] text-[#3D2517] cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteMenu(item)}
                                  title="Delete Item"
                                  className="p-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 4: CUSTOMERS, LOYALTY STAMPS & REVIEWS                      */}
          {/* =============================================================== */}
          {activeTab === 'customers' && (
            <div className="space-y-6">
              {/* Customer Directory & Stamp Controls */}
              <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] overflow-hidden">
                <div className="p-4 border-b border-[#DECDBE] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-serif-cafe text-lg font-bold text-[#2C1810]">
                      Registered Loyalty Members ({customers.length})
                    </h2>
                    <p className="text-xs text-[#7C6656]">
                      Adjust customer loyalty stamp cards in real time (8 stamps unlocks 1 free drink).
                    </p>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-[#7C6656] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      placeholder="Search customer name or email..."
                      className="w-full rounded-xl border border-[#DECDBE] bg-white pl-9 pr-3 py-2 text-xs text-[#2C1810] focus:outline-none focus:ring-1 focus:ring-[#8C5332]"
                    />
                  </div>
                </div>

                {filteredCustomers.length === 0 ? (
                  <div className="p-10 text-center text-xs text-[#7C6656]">
                    No verified Google customers registered yet. Signed-in guests appear here with live loyalty stamp balances.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#EFE7DD]/80 text-[#5D4037] uppercase text-[10px] font-bold tracking-wider border-b border-[#DECDBE]">
                        <tr>
                          <th className="px-4 py-3">Customer</th>
                          <th className="px-4 py-3">Member Since</th>
                          <th className="px-4 py-3 text-right">Orders & Spend</th>
                          <th className="px-4 py-3">Loyalty Stamps</th>
                          <th className="px-4 py-3 text-right">Stamp Adjustments</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DECDBE]">
                        {filteredCustomers.map((cust) => {
                          const stats = customerOrderStats[cust.uid] || { count: 0, spend: 0 };
                          return (
                            <tr key={cust.uid} className="hover:bg-white/70 transition-colors">
                              <td className="px-4 py-3.5">
                                <span className="font-bold text-[#2C1810] block">
                                  {cust.displayName}
                                </span>
                                <span className="text-[11px] text-[#7C6656] block">
                                  {cust.email || cust.uid}
                                </span>
                              </td>
                              <td className="px-4 py-3.5 text-[#5D4037] tabular-nums">
                                {cust.memberSince || 'Active'}
                              </td>
                              <td className="px-4 py-3.5 text-right tabular-nums">
                                <span className="font-bold text-[#2C1810] block">
                                  {stats.count} orders
                                </span>
                                <span className="text-[11px] text-[#8C5332] font-semibold">
                                  ₱{formatPrice(stats.spend)}
                                </span>
                              </td>
                              <td className="px-4 py-3.5">
                                <div className="flex items-center gap-2">
                                  <div className="w-24 h-2 rounded-full bg-[#EFE7DD] overflow-hidden">
                                    <div
                                      className="h-full bg-[#8C5332] rounded-full"
                                      style={{ width: `${(cust.stampsCount / 8) * 100}%` }}
                                    />
                                  </div>
                                  <span className="font-bold tabular-nums text-[#2C1810]">
                                    {cust.stampsCount}/8
                                  </span>
                                </div>
                              </td>
                              <td className="px-4 py-3.5 text-right">
                                <div className="inline-flex flex-wrap justify-end items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={cust.stampsCount <= 0}
                                    onClick={() => handleAdjustCustomerStamps(cust, cust.stampsCount - 1)}
                                    className="px-2.5 py-1 rounded-lg border border-[#DECDBE] bg-white hover:bg-[#EFE7DD] disabled:opacity-40 font-bold text-[#2C1810] cursor-pointer"
                                  >
                                    -1
                                  </button>
                                  <button
                                    type="button"
                                    disabled={cust.stampsCount >= 8}
                                    onClick={() => handleAdjustCustomerStamps(cust, cust.stampsCount + 1)}
                                    className="px-2.5 py-1 rounded-lg bg-[#8C5332] hover:bg-[#6F3E22] disabled:opacity-40 font-bold text-white cursor-pointer"
                                  >
                                    +1
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleAdjustCustomerStamps(cust, 8)}
                                    className="px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 font-bold text-amber-900 cursor-pointer"
                                  >
                                    8/8 Free
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleAdjustCustomerStamps(cust, 0)}
                                    className="px-2.5 py-1 rounded-lg border border-[#DECDBE] bg-white hover:bg-red-50 hover:text-red-700 font-semibold text-[#7C6656] cursor-pointer"
                                  >
                                    Reset
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Customer Ratings & Reviews */}
              <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-4 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <h2 className="font-serif-cafe text-lg font-bold text-[#2C1810]">
                      Customer Reviews & Experience Ratings
                    </h2>
                    <p className="text-xs text-[#7C6656]">
                      Feedback submitted directly from completed customer orders.
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs font-bold text-amber-900 tabular-nums">
                    <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                    <span>{analytics.avgRating} Avg ({analytics.ratedOrders.length} reviews)</span>
                  </div>
                </div>

                {analytics.ratedOrders.length === 0 ? (
                  <p className="text-xs text-[#7C6656] py-6 text-center">
                    No order ratings submitted yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {analytics.ratedOrders.map((ord) => (
                      <div
                        key={ord.id}
                        className="rounded-xl border border-[#DECDBE] bg-white p-4 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <span className="font-bold text-xs text-[#2C1810]">
                              {ord.customerName}
                            </span>
                            <span className="text-[10px] text-[#7C6656] ml-2 font-mono">
                              {ord.orderNumber}
                            </span>
                          </div>
                          <div className="flex items-center gap-0.5 text-amber-500">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Star
                                key={i}
                                className={`w-3.5 h-3.5 ${
                                  i < (ord.rating?.rating || 0)
                                    ? 'fill-amber-500 text-amber-500'
                                    : 'text-[#DECDBE]'
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                        {ord.rating?.feedback && (
                          <p className="text-xs text-[#5D4037] leading-relaxed">
                            "{ord.rating.feedback}"
                          </p>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] text-[#7C6656]">
                          <span>{ord.rating?.tags?.join(' · ') || 'Verified Order'}</span>
                          <span>{ord.rating?.ratedAt}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 5: ORDER FAULTS & REFUND REQUESTS                           */}
          {/* =============================================================== */}
          {activeTab === 'refunds' && (
            <div className="space-y-4">
              {/* Filter Bar */}
              <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `All (${supportTickets.length})` },
                      { id: 'open', label: 'Open' },
                      { id: 'reviewing', label: 'Under Review' },
                      { id: 'approved_remake', label: 'Remake Approved' },
                      { id: 'refunded', label: 'Refunded' },
                      { id: 'resolved', label: 'Resolved' },
                      { id: 'declined', label: 'Declined' },
                    ] as const
                  ).map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setTicketStatusFilter(pill.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        ticketStatusFilter === pill.id
                          ? 'bg-[#3D2517] text-white'
                          : 'bg-white border border-[#DECDBE] text-[#5D4037] hover:bg-[#EFE7DD]'
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
                <span className="text-xs font-semibold text-[#7C6656] tabular-nums">
                  {openSupportTicketsCount} active {openSupportTicketsCount === 1 ? 'request' : 'requests'} needing attention
                </span>
              </div>

              {/* Ticket Cards */}
              {supportTickets.filter(
                (t) => ticketStatusFilter === 'all' || t.status === ticketStatusFilter
              ).length === 0 ? (
                <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-12 text-center text-xs text-[#7C6656]">
                  No support or refund tickets match this filter right now.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {supportTickets
                    .filter(
                      (t) => ticketStatusFilter === 'all' || t.status === ticketStatusFilter
                    )
                    .map((ticket) => {
                      const badge = TICKET_STATUS_META[ticket.status] || TICKET_STATUS_META.open;
                      const isTerminal =
                        ticket.status === 'resolved' || ticket.status === 'declined';
                      const replyValue =
                        ticketReplyDrafts[ticket.id] !== undefined
                          ? ticketReplyDrafts[ticket.id]
                          : ticket.adminResponse || '';
                      const isBusy = updatingTicketId === ticket.id;

                      return (
                        <div
                          key={ticket.id}
                          className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-5 space-y-3.5 shadow-sm"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-sm font-bold text-[#2C1810]">
                                  {ticket.ticketNumber}
                                </span>
                                <span className="text-xs font-bold text-[#8C5332]">
                                  Order: {ticket.orderNumber}
                                </span>
                              </div>
                              <p className="text-xs font-semibold text-[#2C1810] mt-1">
                                {ticket.customerName} · {ticket.contactNumber}
                              </p>
                              <p className="text-[11px] text-[#7C6656]">
                                {ticket.customerEmail} · Filed {ticket.createdAtDisplay}
                              </p>
                            </div>
                            <span
                              className={`px-2.5 py-1 rounded-md border text-[11px] font-bold shrink-0 ${badge.bg} ${badge.text} ${badge.border}`}
                            >
                              {badge.label}
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                            <span className="rounded-lg bg-[#EFE7DD] px-2.5 py-1 text-[#4A2E1B]">
                              Issue: {ticket.issueType.replace(/_/g, ' ')}
                            </span>
                            <span className="rounded-lg bg-white border border-[#DECDBE] px-2.5 py-1 text-[#8C5332]">
                              Requested: {ticket.resolutionType.replace(/_/g, ' ')}
                            </span>
                          </div>

                          {ticket.affectedItems && (
                            <p className="text-xs font-semibold text-[#3D2517]">
                              Affected Items: {ticket.affectedItems}
                            </p>
                          )}

                          <div className="rounded-xl border border-[#DECDBE] bg-white p-3 text-xs text-[#3D2517] leading-relaxed">
                            {ticket.description}
                          </div>

                          {ticket.proofImageUrl && (
                            <button
                              type="button"
                              onClick={() => setTicketImagePreviewUrl(ticket.proofImageUrl || null)}
                              className="w-full rounded-xl border border-[#DECDBE] bg-white hover:bg-[#EFE7DD]/60 p-2.5 flex items-center gap-3 text-left transition-colors cursor-pointer"
                            >
                              <img
                                src={ticket.proofImageUrl}
                                alt={`Customer photo for ${ticket.ticketNumber}`}
                                className="w-16 h-16 rounded-lg object-cover border border-[#DECDBE] shrink-0"
                              />
                              <div className="min-w-0">
                                <span className="text-xs font-bold text-[#2C1810] flex items-center gap-1.5">
                                  <ZoomIn className="w-3.5 h-3.5 text-[#8C5332]" />
                                  <span>Customer Photo Evidence</span>
                                </span>
                                <span className="text-[11px] text-[#7C6656] block mt-0.5">
                                  Click to inspect full resolution photo
                                </span>
                              </div>
                            </button>
                          )}

                          {ticket.refundAccount && (
                            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                              <span className="font-bold">Refund Account: </span>
                              <span>{ticket.refundAccount}</span>
                            </div>
                          )}

                          {isTerminal ? (
                            <div className="rounded-xl border border-[#DECDBE] bg-[#EFE7DD]/60 p-3 text-xs text-[#5D4037]">
                              <span className="font-bold text-[#2C1810] block mb-0.5">
                                Ticket Closed ({badge.label})
                              </span>
                              {ticket.adminResponse && <p>Reply: {ticket.adminResponse}</p>}
                            </div>
                          ) : (
                            <div className="space-y-2.5 pt-2 border-t border-[#DECDBE]">
                              <div>
                                <label className="block text-[11px] font-bold text-[#4A2E1B] mb-1">
                                  Store Manager Response to Customer
                                </label>
                                <textarea
                                  rows={2}
                                  maxLength={600}
                                  value={replyValue}
                                  onChange={(e) =>
                                    setTicketReplyDrafts((prev) => ({
                                      ...prev,
                                      [ticket.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="e.g. Approved for free remake or GCash refund sent — Ref #..."
                                  className="w-full rounded-xl border border-[#DECDBE] bg-white px-3 py-2 text-xs text-[#2C1810] resize-none"
                                />
                              </div>

                              <div className="flex flex-wrap gap-1.5">
                                {(
                                  [
                                    { st: 'reviewing', label: 'Mark Reviewing' },
                                    { st: 'approved_remake', label: 'Approve Remake' },
                                    { st: 'refunded', label: 'Mark Refunded' },
                                    { st: 'resolved', label: 'Resolve & Close' },
                                    { st: 'declined', label: 'Decline' },
                                  ] as const
                                ).map((btn) => (
                                  <button
                                    key={btn.st}
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleUpdateSupportTicket(ticket, btn.st)}
                                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                                      btn.st === 'declined'
                                        ? 'border border-red-200 bg-white hover:bg-red-50 text-red-700'
                                        : btn.st === 'resolved'
                                        ? 'bg-[#3D2517] hover:bg-[#2C1810] text-white'
                                        : 'bg-[#8C5332] hover:bg-[#6F3E22] text-white'
                                    }`}
                                  >
                                    {btn.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 6: STORE SETTINGS, CO-ADMIN TEAM & AUDIT LOGS               */}
          {/* =============================================================== */}
          {activeTab === 'settings' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {/* Store Operations Form */}
                <form
                  onSubmit={handleSaveStoreSettings}
                  className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-4 sm:p-6 space-y-4"
                >
                  <div className="border-b border-[#DECDBE] pb-3">
                    <h2 className="font-serif-cafe text-lg font-bold text-[#2C1810]">
                      Store Operations & Delivery Controls
                    </h2>
                    <p className="text-xs text-[#7C6656]">
                      Changes sync live to customer storefront banners and Quezon City delivery checkout.
                    </p>
                  </div>

                  {/* Store Open Toggle */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 rounded-xl border border-[#DECDBE] bg-white p-3.5">
                    <div>
                      <span className="text-xs font-bold text-[#2C1810] block">
                        Accepting Customer Orders
                      </span>
                      <span className="text-[11px] text-[#7C6656]">
                        Turn off to temporarily pause checkout when closing or sold out.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftSettings((prev) => ({ ...prev, isStoreOpen: !prev.isStoreOpen }))
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        draftSettings.isStoreOpen
                          ? 'bg-emerald-600 text-white'
                          : 'bg-red-600 text-white'
                      }`}
                    >
                      {draftSettings.isStoreOpen ? 'Store Open' : 'Store Closed'}
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#4A2E1B] mb-1">
                      Store Closure Notice Message
                    </label>
                    <input
                      type="text"
                      maxLength={300}
                      value={draftSettings.closureMessage}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({ ...prev, closureMessage: e.target.value }))
                      }
                      className="w-full rounded-xl border border-[#DECDBE] bg-white px-3.5 py-2 text-xs text-[#2C1810]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                    <div>
                      <label className="block text-xs font-semibold text-[#4A2E1B] mb-1">
                        Delivery Fee (₱) — Quezon City Only
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={5000}
                        value={draftSettings.deliveryFee}
                        onChange={(e) =>
                          setDraftSettings((prev) => ({
                            ...prev,
                            deliveryFee: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-full rounded-xl border border-[#DECDBE] bg-white px-3 py-2 text-xs font-bold tabular-nums text-[#2C1810]"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setDraftSettings((prev) => ({
                          ...prev,
                          autoAdvanceOrders: !prev.autoAdvanceOrders,
                        }))
                      }
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold cursor-pointer ${
                        draftSettings.autoAdvanceOrders
                          ? 'border-amber-300 bg-amber-50 text-amber-900'
                          : 'border-[#DECDBE] bg-white text-[#7C6656]'
                      }`}
                    >
                      <span>Auto-Advance Demo Orders</span>
                      <span className="font-bold">
                        {draftSettings.autoAdvanceOrders ? 'AUTO' : 'MANUAL'}
                      </span>
                    </button>
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-[#DECDBE]">
                    <span className="block text-xs font-bold text-[#4A2E1B]">
                      Official Social Media Links
                    </span>
                    <input
                      type="url"
                      value={draftSettings.socials.facebook}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({
                          ...prev,
                          socials: { ...prev.socials, facebook: e.target.value },
                        }))
                      }
                      placeholder="Facebook URL"
                      className="w-full rounded-xl border border-[#DECDBE] bg-white px-3 py-1.5 text-xs text-[#2C1810]"
                    />
                    <input
                      type="url"
                      value={draftSettings.socials.instagram}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({
                          ...prev,
                          socials: { ...prev.socials, instagram: e.target.value },
                        }))
                      }
                      placeholder="Instagram URL"
                      className="w-full rounded-xl border border-[#DECDBE] bg-white px-3 py-1.5 text-xs text-[#2C1810]"
                    />
                    <input
                      type="url"
                      value={draftSettings.socials.tiktok}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({
                          ...prev,
                          socials: { ...prev.socials, tiktok: e.target.value },
                        }))
                      }
                      placeholder="TikTok URL"
                      className="w-full rounded-xl border border-[#DECDBE] bg-white px-3 py-1.5 text-xs text-[#2C1810]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSavingSettings}
                    className="w-full rounded-xl bg-[#3D2517] hover:bg-[#2C1810] disabled:opacity-60 text-white py-2.5 px-4 text-xs font-bold transition-colors cursor-pointer"
                  >
                    {isSavingSettings ? 'Saving Settings...' : 'Save Store Settings to Cloud'}
                  </button>
                </form>

                {/* Co-Admin Team RBAC Management */}
                <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-4 sm:p-6 space-y-4">
                  <div className="border-b border-[#DECDBE] pb-3">
                    <h2 className="font-serif-cafe text-lg font-bold text-[#2C1810]">
                      Admin & Barista Team Access
                    </h2>
                    <p className="text-xs text-[#7C6656]">
                      Grant co-admin or barista access to team members who sign in with Google.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-amber-950 block">
                          Store Owners (Bootstrapped Super Admins)
                        </span>
                        <span className="text-[11px] font-mono text-amber-900 break-all block">
                          {BOOTSTRAPPED_ADMIN_EMAILS.join(' · ')}
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-amber-200 text-amber-950 text-[10px] font-bold uppercase shrink-0">
                        Owner
                      </span>
                    </div>

                    {adminsList.map((adm) => (
                      <div
                        key={adm.uid}
                        className="rounded-xl border border-[#DECDBE] bg-white p-3 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-[#2C1810] block truncate">
                            {adm.name}
                          </span>
                          <span className="text-[11px] text-[#7C6656] block truncate">
                            {adm.email} · {adm.role}
                          </span>
                        </div>
                        {adm.uid !== firebaseUser.uid && (
                          <button
                            type="button"
                            onClick={() => handleRemoveCoAdmin(adm)}
                            className="px-2.5 py-1 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-[11px] font-semibold cursor-pointer shrink-0"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <form
                    onSubmit={handlePromoteCoAdmin}
                    className="pt-3 border-t border-[#DECDBE] space-y-2.5"
                  >
                    <span className="block text-xs font-bold text-[#2C1810]">
                      Add Co-Admin / Barista Staff
                    </span>

                    {customers.length > 0 && (
                      <select
                        value=""
                        onChange={(e) => {
                          const picked = customers.find((c) => c.uid === e.target.value);
                          if (picked) {
                            setNewAdminUid(picked.uid);
                            setNewAdminEmail(picked.email || '');
                            setNewAdminName(picked.displayName);
                          }
                        }}
                        className="w-full rounded-xl border border-[#DECDBE] bg-white px-3 py-2 text-xs text-[#2C1810]"
                      >
                        <option value="">Quick-fill from registered Google users...</option>
                        {customers.map((c) => (
                          <option key={c.uid} value={c.uid}>
                            {c.displayName} ({c.email || c.uid})
                          </option>
                        ))}
                      </select>
                    )}

                    <input
                      type="text"
                      required
                      value={newAdminUid}
                      onChange={(e) => setNewAdminUid(e.target.value)}
                      placeholder="Google User UID"
                      className="w-full rounded-xl border border-[#DECDBE] bg-white px-3 py-2 text-xs font-mono text-[#2C1810]"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="email"
                        required
                        value={newAdminEmail}
                        onChange={(e) => setNewAdminEmail(e.target.value)}
                        placeholder="Staff Google Email"
                        className="w-full rounded-xl border border-[#DECDBE] bg-white px-3 py-2 text-xs text-[#2C1810]"
                      />
                      <select
                        value={newAdminRole}
                        onChange={(e) => setNewAdminRole(e.target.value as 'admin' | 'staff')}
                        className="w-full rounded-xl border border-[#DECDBE] bg-white px-3 py-2 text-xs font-semibold text-[#2C1810]"
                      >
                        <option value="staff">Staff / Barista</option>
                        <option value="admin">Co-Admin</option>
                      </select>
                    </div>
                    <input
                      type="text"
                      value={newAdminName}
                      onChange={(e) => setNewAdminName(e.target.value)}
                      placeholder="Display Name (e.g. Barista Mia)"
                      className="w-full rounded-xl border border-[#DECDBE] bg-white px-3 py-2 text-xs text-[#2C1810]"
                    />

                    <button
                      type="submit"
                      disabled={isAddingAdmin}
                      className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-[#8C5332] hover:bg-[#6F3E22] disabled:opacity-60 text-white py-2.5 px-4 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>{isAddingAdmin ? 'Granting Access...' : 'Grant Admin Access'}</span>
                    </button>
                  </form>
                </div>
              </div>

              {/* Immutable Audit Trail */}
              <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] overflow-hidden">
                <div className="px-4 sm:px-6 py-4 border-b border-[#DECDBE] flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-serif-cafe text-lg font-bold text-[#2C1810]">
                      Administrative Audit Trail
                    </h2>
                    <p className="text-xs text-[#7C6656]">
                      Immutable record of orders, menu changes, loyalty updates, and configuration edits.
                    </p>
                  </div>
                  <FileText className="w-4 h-4 text-[#8C5332]" />
                </div>

                {auditLogs.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#7C6656]">
                    No audit entries yet. Actions taken in this console are logged automatically.
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-80 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#EFE7DD]/80 text-[#5D4037] uppercase text-[10px] font-bold tracking-wider border-b border-[#DECDBE] sticky top-0">
                        <tr>
                          <th className="px-4 py-2.5">Timestamp</th>
                          <th className="px-4 py-2.5">Admin</th>
                          <th className="px-4 py-2.5">Module</th>
                          <th className="px-4 py-2.5">Action Recorded</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DECDBE]">
                        {auditLogs.slice(0, 40).map((log) => (
                          <tr key={log.id} className="hover:bg-white/60">
                            <td className="px-4 py-2.5 whitespace-nowrap text-[#7C6656] tabular-nums">
                              {log.createdAtDisplay}
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap font-medium text-[#2C1810]">
                              {log.adminEmail}
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded bg-[#EFE7DD] text-[#5D4037] text-[10px] font-bold uppercase">
                                {log.targetType}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-[#3D2517]">{log.action}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* =================================================================== */}
      {/* MODAL 1: ORDER DETAIL / TICKET RECEIPT                              */}
      {/* =================================================================== */}
      {selectedOrderDetail && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-t-2xl sm:rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
            <div className="shrink-0 bg-[#2C1810] text-white px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-serif-cafe text-lg font-bold truncate">
                  Ticket {selectedOrderDetail.orderNumber}
                </h3>
                <p className="text-[11px] text-[#DECDBE] truncate">
                  Placed {selectedOrderDetail.createdAt} · {selectedOrderDetail.customerName}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  title="Print Order Ticket"
                >
                  <Printer className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrderDetail(null)}
                  className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-5 space-y-4 flex-1 overflow-y-auto text-xs">
              {/* Status Selector */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#DECDBE]">
                <span className="font-bold uppercase tracking-wider text-[10px] text-[#7C6656]">
                  Kitchen Status
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(['received', 'preparing', 'ready', 'completed'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => handleSetOrderStatus(selectedOrderDetail, st)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold capitalize cursor-pointer border ${
                        selectedOrderDetail.status === st
                          ? 'bg-[#3D2517] text-white border-[#3D2517]'
                          : 'bg-white text-[#5D4037] border-[#DECDBE] hover:bg-[#EFE7DD]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {/* Fulfillment & Contact */}
              <div className="rounded-xl border border-[#DECDBE] bg-white p-3.5 space-y-1.5">
                <div className="flex flex-wrap justify-between gap-1">
                  <span className="text-[#7C6656]">Customer:</span>
                  <span className="font-bold text-[#2C1810] text-right">
                    {selectedOrderDetail.customerName} ({selectedOrderDetail.contactNumber})
                  </span>
                </div>
                <div className="flex flex-wrap justify-between gap-1">
                  <span className="text-[#7C6656]">Order Type:</span>
                  <span className="font-bold capitalize text-[#2C1810] text-right">
                    {selectedOrderDetail.orderType === 'in_store'
                      ? `Dine-In (${selectedOrderDetail.tableNumber || 'Table'})`
                      : selectedOrderDetail.orderType}
                  </span>
                </div>
                {selectedOrderDetail.deliveryDetails && (
                  <div className="pt-1 border-t border-[#EFE7DD]">
                    <span className="text-[#7C6656] block">Delivery Address:</span>
                    <span className="font-semibold text-[#2C1810]">
                      {selectedOrderDetail.deliveryDetails.formattedAddress}
                    </span>
                    {selectedOrderDetail.deliveryDetails.riderNotes && (
                      <span className="block text-[11px] text-[#8C5332] mt-0.5">
                        Rider Note: {selectedOrderDetail.deliveryDetails.riderNotes}
                      </span>
                    )}
                  </div>
                )}
                {selectedOrderDetail.specialInstructions && (
                  <div className="pt-1 border-t border-[#EFE7DD]">
                    <span className="text-[#7C6656] block">Dietary / Barista Notes:</span>
                    <span className="font-semibold text-[#8C5332]">
                      {selectedOrderDetail.specialInstructions}
                    </span>
                  </div>
                )}
                <div className="flex flex-wrap justify-between gap-1 pt-1 border-t border-[#EFE7DD]">
                  <span className="text-[#7C6656]">Payment:</span>
                  <span className="font-bold uppercase text-[#2C1810] text-right">
                    {selectedOrderDetail.paymentMethod}
                    {selectedOrderDetail.paymentDetails?.gcashReference &&
                      ` (Ref: ${selectedOrderDetail.paymentDetails.gcashReference})`}
                    {selectedOrderDetail.paymentDetails?.cashTendered !== undefined &&
                      selectedOrderDetail.paymentDetails?.cashTendered > 0
                      ? ` (Tendered ₱${formatPrice(selectedOrderDetail.paymentDetails.cashTendered)})`
                      : ''}
                  </span>
                </div>
              </div>

              {/* Items List */}
              <div className="space-y-2">
                <span className="font-bold uppercase tracking-wider text-[10px] text-[#7C6656] block">
                  Order Items
                </span>
                {selectedOrderDetail.items.map((ci, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-[#DECDBE] bg-white p-3 flex items-start justify-between gap-2"
                  >
                    <div>
                      <span className="font-bold text-[#2C1810] block">
                        {ci.quantity}× {ci.menuItem.name}
                      </span>
                      <span className="text-[11px] text-[#7C6656] block">
                        {ci.customization.temperature} · {formatPesoText(ci.customization.size)} · Sugar{' '}
                        {ci.customization.sweetness} · {formatPesoText(ci.customization.milkType)}
                      </span>
                      {ci.customization.addOns.length > 0 && (
                        <span className="text-[11px] text-[#8C5332] block">
                          Add-ons: {formatPesoText(ci.customization.addOns.join(', '))}
                        </span>
                      )}
                    </div>
                    <span className="font-bold tabular-nums text-[#8C5332] shrink-0">
                      ₱{formatPrice(ci.totalPrice)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Totals */}
              <div className="rounded-xl border border-[#DECDBE] bg-[#EFE7DD]/60 p-3.5 space-y-1">
                <div className="flex justify-between text-[#5D4037]">
                  <span>Subtotal</span>
                  <span className="tabular-nums">₱{formatPrice(selectedOrderDetail.subtotal)}</span>
                </div>
                {(selectedOrderDetail.deliveryFee || 0) > 0 && (
                  <div className="flex justify-between text-[#5D4037]">
                    <span>Delivery Fee</span>
                    <span className="tabular-nums">₱{formatPrice(selectedOrderDetail.deliveryFee)}</span>
                  </div>
                )}
                {(selectedOrderDetail.loyaltyDiscount || 0) > 0 && (
                  <div className="flex justify-between text-[#8C5332]">
                    <span>Loyalty Free Drink</span>
                    <span className="tabular-nums">-₱{formatPrice(selectedOrderDetail.loyaltyDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-sm text-[#2C1810] pt-1.5 border-t border-[#DECDBE]">
                  <span>Total Paid / Due</span>
                  <span className="tabular-nums text-[#8C5332]">₱{formatPrice(selectedOrderDetail.total)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 2: ADD / EDIT MENU ITEM                                       */}
      {/* =================================================================== */}
      {(isNewMenuItemModal || editingMenuItem) && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-t-2xl sm:rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
            <div className="shrink-0 bg-[#2C1810] text-white px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-2">
              <h3 className="font-serif-cafe text-lg font-bold truncate">
                {isNewMenuItemModal ? 'Add New Menu Item' : `Edit ${editingMenuItem?.name}`}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsNewMenuItemModal(false);
                  setEditingMenuItem(null);
                }}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMenuForm} className="p-4 sm:p-5 space-y-3.5 flex-1 overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-[#4A2E1B] mb-1">Item Name *</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={menuForm.name}
                    onChange={(e) => setMenuForm((f) => ({ ...f, name: e.target.value }))}
                    className="w-full rounded-xl border border-[#DECDBE] bg-white px-3 py-2 text-[#2C1810]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#4A2E1B] mb-1">Price (₱) *</label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={50000}
                    value={menuForm.price}
                    onChange={(e) => setMenuForm((f) => ({ ...f, price: e.target.value }))}
                    className="w-full rounded-xl border border-[#DECDBE] bg-white px-3 py-2 font-bold tabular-nums text-[#2C1810]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#4A2E1B] mb-1">Category *</label>
                <select
                  value={menuForm.category}
                  onChange={(e) =>
                    setMenuForm((f) => ({
                      ...f,
                      category: e.target.value as Exclude<Category, 'All' | 'My Usuals'>,
                    }))
                  }
                  className="w-full rounded-xl border border-[#DECDBE] bg-white px-3 py-2 font-semibold text-[#2C1810]"
                >
                  {MENU_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#4A2E1B] mb-1">Description *</label>
                <textarea
                  required
                  rows={2}
                  maxLength={600}
                  value={menuForm.description}
                  onChange={(e) => setMenuForm((f) => ({ ...f, description: e.target.value }))}
                  className="w-full rounded-xl border border-[#DECDBE] bg-white px-3 py-2 text-[#2C1810]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#4A2E1B] mb-1">
                  Image URL / Asset Path *
                </label>
                <div className="flex items-center gap-2">
                  <img
                    src={menuForm.image}
                    alt="Preview"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = PRESET_CAFE_IMAGES[1].url;
                    }}
                    className="w-10 h-10 rounded-lg object-cover border border-[#DECDBE] shrink-0"
                  />
                  <input
                    type="text"
                    required
                    value={menuForm.image}
                    onChange={(e) => setMenuForm((f) => ({ ...f, image: e.target.value }))}
                    className="flex-1 rounded-xl border border-[#DECDBE] bg-white px-3 py-2 text-[#2C1810]"
                  />
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {PRESET_CAFE_IMAGES.slice(0, 6).map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setMenuForm((f) => ({ ...f, image: preset.url }))}
                      className="px-2 py-1 rounded-lg border border-[#DECDBE] bg-white hover:bg-[#EFE7DD] text-[10px] font-semibold text-[#5D4037] cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#4A2E1B] mb-1">
                  Tags (comma-separated)
                </label>
                <input
                  type="text"
                  value={menuForm.tagsText}
                  onChange={(e) => setMenuForm((f) => ({ ...f, tagsText: e.target.value }))}
                  placeholder="Small · Medium · Large, Hot or Iced, Best Seller"
                  className="w-full rounded-xl border border-[#DECDBE] bg-white px-3 py-2 text-[#2C1810]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <label className="flex items-center gap-2 rounded-xl border border-[#DECDBE] bg-white p-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={menuForm.isAvailable}
                    onChange={(e) => setMenuForm((f) => ({ ...f, isAvailable: e.target.checked }))}
                  />
                  <span className="font-semibold">In Stock</span>
                </label>
                <label className="flex items-center gap-2 rounded-xl border border-[#DECDBE] bg-white p-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={menuForm.isBestSeller}
                    onChange={(e) =>
                      setMenuForm((f) => ({ ...f, isBestSeller: e.target.checked }))
                    }
                  />
                  <span className="font-semibold">Best Seller</span>
                </label>
                <label className="flex items-center gap-2 rounded-xl border border-[#DECDBE] bg-white p-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={menuForm.canCustomize}
                    onChange={(e) =>
                      setMenuForm((f) => ({ ...f, canCustomize: e.target.checked }))
                    }
                  />
                  <span className="font-semibold">Customizable</span>
                </label>
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsNewMenuItemModal(false);
                    setEditingMenuItem(null);
                  }}
                  className="px-4 py-2 min-h-[40px] rounded-xl border border-[#DECDBE] bg-white hover:bg-[#EFE7DD] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingMenuItem}
                  className="px-5 py-2 min-h-[40px] rounded-xl bg-[#3D2517] hover:bg-[#2C1810] disabled:opacity-60 text-white font-bold cursor-pointer"
                >
                  {isSavingMenuItem ? 'Saving...' : 'Save Menu Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 3: CONFIRM DELETE MENU ITEM                                   */}
      {/* =================================================================== */}
      {confirmDeleteMenu && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-t-2xl sm:rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-5 sm:p-6 shadow-2xl space-y-4">
            <h3 className="font-serif-cafe text-lg font-bold text-[#2C1810]">
              Delete "{confirmDeleteMenu.name}"?
            </h3>
            <p className="text-xs text-[#6F4E37] leading-relaxed">
              This removes the item from the live White Haven menu immediately.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteMenu(null)}
                className="px-4 py-2 min-h-[40px] rounded-xl border border-[#DECDBE] bg-white text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteMenu}
                className="px-4 py-2 min-h-[40px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
              >
                Delete Item
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 4: CONFIRM DELETE ORDER                                       */}
      {/* =================================================================== */}
      {confirmDeleteOrder && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-t-2xl sm:rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-5 sm:p-6 shadow-2xl space-y-4">
            <h3 className="font-serif-cafe text-lg font-bold text-[#2C1810]">
              Remove Order {confirmDeleteOrder.orderNumber}?
            </h3>
            <p className="text-xs text-[#6F4E37] leading-relaxed">
              This permanently removes this test or cancelled order ticket from Cloud Firestore.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteOrder(null)}
                className="px-4 py-2 min-h-[40px] rounded-xl border border-[#DECDBE] bg-white text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteOrder(confirmDeleteOrder)}
                className="px-4 py-2 min-h-[40px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
              >
                Delete Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 5: SUPPORT TICKET PHOTO EVIDENCE LIGHTBOX                     */}
      {/* =================================================================== */}
      {ticketImagePreviewUrl && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          onClick={() => setTicketImagePreviewUrl(null)}
        >
          <div
            className="w-full max-w-xl rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#2C1810] text-white flex items-center justify-between">
              <span className="font-serif-cafe text-sm font-bold">
                Customer Uploaded Photo Proof
              </span>
              <button
                type="button"
                onClick={() => setTicketImagePreviewUrl(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-black/5 flex items-center justify-center">
              <img
                src={ticketImagePreviewUrl}
                alt="Customer submitted order fault photo"
                className="max-h-[78dvh] w-auto rounded-xl object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
