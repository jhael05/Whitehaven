import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  query,
  orderBy,
} from 'firebase/firestore';
import {
  db,
  auth,
  serverTimestamp,
  OperationType,
  handleFirestoreError,
  stripUndefined,
} from '../firebase';
import { MENU_ITEMS, CAFE_INFO } from '../data/menuData';
import { MenuItem, StoreSettings, AuditLogRecord } from '../types/cafe';
import { formatPrice } from '../utils/formatPrice';

const DEFAULT_STORE_SETTINGS: StoreSettings = {
  isStoreOpen: true,
  closureMessage: 'White Haven Café is currently closed. Pre-orders resume at 3:00 PM!',
  deliveryFee: 49,
  autoAdvanceOrders: false,
  promoCode: 'WHITEHAVEN10',
  promoDiscountPercent: 10,
  isPromoActive: true,
  socials: CAFE_INFO.socials,
};

interface StoreContextType {
  menuItems: MenuItem[];
  isMenuSyncedWithCloud: boolean;
  isLoadingStore: boolean;
  storeSettings: StoreSettings;
  seedDefaultMenuToCloud: () => Promise<number>;
  upsertMenuItem: (item: MenuItem, isNew?: boolean) => Promise<void>;
  toggleMenuItemAvailability: (item: MenuItem) => Promise<void>;
  toggleMenuItemBestSeller: (item: MenuItem) => Promise<void>;
  deleteMenuItem: (itemId: string) => Promise<void>;
  updateStoreSettings: (updates: Partial<StoreSettings>) => Promise<void>;
  logAdminAction: (
    action: string,
    targetType: AuditLogRecord['targetType'],
    targetId: string
  ) => Promise<void>;
}

const StoreContext = createContext<StoreContextType | undefined>(undefined);

const DEFAULT_MENU_WITH_AVAILABILITY: MenuItem[] = MENU_ITEMS.map((item, idx) => ({
  ...item,
  isAvailable: item.isAvailable ?? true,
  sortOrder: item.sortOrder ?? idx,
}));

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [menuItems, setMenuItems] = useState<MenuItem[]>(DEFAULT_MENU_WITH_AVAILABILITY);
  const [isMenuSyncedWithCloud, setIsMenuSyncedWithCloud] = useState(false);
  const [isLoadingStore, setIsLoadingStore] = useState(true);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);

  // Subscribe to public menuItems collection
  useEffect(() => {
    const q = query(collection(db, 'menuItems'), orderBy('sortOrder', 'asc'));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        if (!snapshot.empty) {
          const cloudItems: MenuItem[] = snapshot.docs.map((d) => {
            const data = d.data();
            const itemId = String(data.id || d.id);
            const rawImage = String(data.image || '/assets/menu/spanish_latte.jpg');
            const defaultMatch = DEFAULT_MENU_WITH_AVAILABILITY.find((m) => m.id === itemId);
            const resolvedImage =
              (rawImage.startsWith('https://images.unsplash.com/') ||
                rawImage.startsWith('/assets/menu/')) &&
              defaultMatch?.image.startsWith('/assets/aistudio/')
                ? defaultMatch.image
                : rawImage;
            return {
              id: itemId,
              name: String(data.name || ''),
              description: String(data.description || ''),
              price: Number(data.price || 0),
              category: data.category,
              image: resolvedImage,
              isBestSeller: Boolean(data.isBestSeller),
              isFeatured: Boolean(data.isFeatured),
              canCustomize: data.canCustomize !== false,
              isAvailable: data.isAvailable !== false,
              sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 999,
              tags: Array.isArray(data.tags) ? data.tags.map(String) : undefined,
            };
          });
          setMenuItems(cloudItems);
          setIsMenuSyncedWithCloud(true);
        } else {
          setMenuItems(DEFAULT_MENU_WITH_AVAILABILITY);
          setIsMenuSyncedWithCloud(false);
        }
        setIsLoadingStore(false);
      },
      (error) => {
        console.warn('Menu snapshot fallback to default catalog:', error.message);
        setIsLoadingStore(false);
      }
    );
    return () => unsubscribe();
  }, []);

  // Subscribe to public /settings/store document
  useEffect(() => {
    const settingsRef = doc(db, 'settings', 'store');
    const unsubscribe = onSnapshot(
      settingsRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          setStoreSettings({
            isStoreOpen: data.isStoreOpen !== false,
            closureMessage:
              typeof data.closureMessage === 'string' && data.closureMessage.trim()
                ? data.closureMessage
                : DEFAULT_STORE_SETTINGS.closureMessage,
            deliveryFee:
              typeof data.deliveryFee === 'number'
                ? data.deliveryFee
                : DEFAULT_STORE_SETTINGS.deliveryFee,
            autoAdvanceOrders: Boolean(data.autoAdvanceOrders),
            promoCode:
              typeof data.promoCode === 'string' && data.promoCode.trim()
                ? data.promoCode.trim().toUpperCase()
                : DEFAULT_STORE_SETTINGS.promoCode,
            promoDiscountPercent:
              typeof data.promoDiscountPercent === 'number'
                ? data.promoDiscountPercent
                : DEFAULT_STORE_SETTINGS.promoDiscountPercent,
            isPromoActive: data.isPromoActive !== false,
            socials:
              data.socials && typeof data.socials === 'object'
                ? {
                    facebook: String(data.socials.facebook || CAFE_INFO.socials.facebook),
                    instagram: String(data.socials.instagram || CAFE_INFO.socials.instagram),
                    tiktok: String(data.socials.tiktok || CAFE_INFO.socials.tiktok),
                  }
                : CAFE_INFO.socials,
            updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
          });
        }
      },
      (error) => {
        console.warn('Settings snapshot using defaults:', error.message);
      }
    );
    return () => unsubscribe();
  }, []);

  const logAdminAction = useCallback(
    async (
      action: string,
      targetType: AuditLogRecord['targetType'],
      targetId: string
    ) => {
      const currentUser = auth.currentUser;
      if (!currentUser || !currentUser.emailVerified) return;
      const logId = `log_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;
      const path = `auditLogs/${logId}`;
      try {
        await setDoc(doc(db, 'auditLogs', logId), {
          id: logId,
          action: action.slice(0, 200),
          targetType,
          targetId: targetId.slice(0, 128),
          adminUid: currentUser.uid,
          adminEmail: (currentUser.email || 'admin').slice(0, 200),
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    []
  );

  const seedDefaultMenuToCloud = useCallback(async (): Promise<number> => {
    const path = 'menuItems';
    try {
      const batch = writeBatch(db);
      DEFAULT_MENU_WITH_AVAILABILITY.forEach((item, index) => {
        const payload = stripUndefined({
          id: item.id,
          name: item.name.slice(0, 120),
          description: item.description.slice(0, 600),
          price: Number(item.price),
          category: item.category,
          image: item.image.slice(0, 1000),
          isBestSeller: Boolean(item.isBestSeller),
          isFeatured: Boolean(item.isFeatured),
          canCustomize: item.canCustomize !== false,
          isAvailable: item.isAvailable !== false,
          tags: Array.isArray(item.tags)
            ? item.tags.slice(0, 8).map((t) => String(t).slice(0, 40))
            : [],
          sortOrder: index,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'menuItems', item.id), payload);
      });
      await batch.commit();
      await logAdminAction(
        `Synced ${DEFAULT_MENU_WITH_AVAILABILITY.length} default menu items to Firestore`,
        'menu',
        'catalog-seed'
      );
      return DEFAULT_MENU_WITH_AVAILABILITY.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }, [logAdminAction]);

  const upsertMenuItem = useCallback(
    async (item: MenuItem, isNew = false) => {
      const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
      const path = `menuItems/${safeId}`;
      const tags = Array.isArray(item.tags)
        ? item.tags
            .map((t) => t.trim().slice(0, 40))
            .filter(Boolean)
            .slice(0, 8)
        : [];

      try {
        if (isNew || !isMenuSyncedWithCloud) {
          const payload = stripUndefined({
            id: safeId,
            name: item.name.trim().slice(0, 120),
            description: item.description.trim().slice(0, 600),
            price: Math.max(0, Math.min(50000, Number(item.price) || 0)),
            category: item.category,
            image: (item.image.trim() || '/assets/menu/spanish_latte.jpg').slice(0, 1000),
            isBestSeller: Boolean(item.isBestSeller),
            isFeatured: Boolean(item.isFeatured),
            canCustomize: item.canCustomize !== false,
            isAvailable: item.isAvailable !== false,
            tags,
            sortOrder: typeof item.sortOrder === 'number' ? item.sortOrder : menuItems.length,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await setDoc(doc(db, 'menuItems', safeId), payload);
        } else {
          const payload = stripUndefined({
            name: item.name.trim().slice(0, 120),
            description: item.description.trim().slice(0, 600),
            price: Math.max(0, Math.min(50000, Number(item.price) || 0)),
            category: item.category,
            image: (item.image.trim() || '/assets/menu/spanish_latte.jpg').slice(0, 1000),
            isBestSeller: Boolean(item.isBestSeller),
            isFeatured: Boolean(item.isFeatured),
            canCustomize: item.canCustomize !== false,
            isAvailable: item.isAvailable !== false,
            tags,
            sortOrder: typeof item.sortOrder === 'number' ? item.sortOrder : 0,
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(db, 'menuItems', safeId), payload);
        }
        await logAdminAction(
          `${isNew ? 'Created' : 'Updated'} menu item "${item.name}" (₱${formatPrice(item.price)})`,
          'menu',
          safeId
        );
      } catch (error) {
        handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
      }
    },
    [isMenuSyncedWithCloud, logAdminAction, menuItems.length]
  );

  const toggleMenuItemAvailability = useCallback(
    async (item: MenuItem) => {
      const nextAvailable = item.isAvailable === false ? true : false;
      if (!isMenuSyncedWithCloud) {
        await seedDefaultMenuToCloud();
      }
      const path = `menuItems/${item.id}`;
      try {
        await updateDoc(doc(db, 'menuItems', item.id), {
          isAvailable: nextAvailable,
          updatedAt: serverTimestamp(),
        });
        await logAdminAction(
          `Marked "${item.name}" as ${nextAvailable ? 'In Stock' : 'Sold Out'}`,
          'menu',
          item.id
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [isMenuSyncedWithCloud, logAdminAction, seedDefaultMenuToCloud]
  );

  const toggleMenuItemBestSeller = useCallback(
    async (item: MenuItem) => {
      const nextBestSeller = !item.isBestSeller;
      if (!isMenuSyncedWithCloud) {
        await seedDefaultMenuToCloud();
      }
      const path = `menuItems/${item.id}`;
      try {
        await updateDoc(doc(db, 'menuItems', item.id), {
          isBestSeller: nextBestSeller,
          updatedAt: serverTimestamp(),
        });
        await logAdminAction(
          `${nextBestSeller ? 'Highlighted' : 'Removed'} Best Seller badge on "${item.name}"`,
          'menu',
          item.id
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [isMenuSyncedWithCloud, logAdminAction, seedDefaultMenuToCloud]
  );

  const deleteMenuItem = useCallback(
    async (itemId: string) => {
      if (!isMenuSyncedWithCloud) {
        await seedDefaultMenuToCloud();
      }
      const path = `menuItems/${itemId}`;
      try {
        await deleteDoc(doc(db, 'menuItems', itemId));
        await logAdminAction(`Deleted menu item (${itemId})`, 'menu', itemId);
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [isMenuSyncedWithCloud, logAdminAction, seedDefaultMenuToCloud]
  );

  const updateStoreSettings = useCallback(
    async (updates: Partial<StoreSettings>) => {
      const merged: StoreSettings = {
        ...storeSettings,
        ...updates,
        socials: updates.socials ? { ...storeSettings.socials, ...updates.socials } : storeSettings.socials,
      };
      const path = 'settings/store';
      try {
        await setDoc(doc(db, 'settings', 'store'), {
          isStoreOpen: Boolean(merged.isStoreOpen),
          closureMessage: merged.closureMessage.slice(0, 300),
          deliveryFee: Math.max(0, Math.min(5000, Number(merged.deliveryFee) || 0)),
          autoAdvanceOrders: Boolean(merged.autoAdvanceOrders),
          promoCode: (merged.promoCode || 'WHITEHAVEN10').trim().toUpperCase().slice(0, 32),
          promoDiscountPercent: Math.max(0, Math.min(90, Number(merged.promoDiscountPercent) || 0)),
          isPromoActive: Boolean(merged.isPromoActive),
          socials: merged.socials,
          updatedBy: (auth.currentUser?.email || 'admin').slice(0, 200),
          updatedAt: serverTimestamp(),
        });
        await logAdminAction('Updated White Haven store settings', 'settings', 'store');
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [logAdminAction, storeSettings]
  );

  return (
    <StoreContext.Provider
      value={{
        menuItems,
        isMenuSyncedWithCloud,
        isLoadingStore,
        storeSettings,
        seedDefaultMenuToCloud,
        upsertMenuItem,
        toggleMenuItemAvailability,
        toggleMenuItemBestSeller,
        deleteMenuItem,
        updateStoreSettings,
        logAdminAction,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export const useStore = () => {
  const context = useContext(StoreContext);
  if (!context) throw new Error('useStore must be used within a StoreProvider');
  return context;
};
