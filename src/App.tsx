/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { StoreProvider, useStore } from './context/StoreContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { CartProvider, useCart } from './context/CartContext';
import { Navbar } from './components/Navbar';
import { HomeHero } from './components/HomeHero';
import { MenuSection } from './components/MenuSection';
import { AboutUsSection } from './components/AboutUsSection';
import { Footer } from './components/Footer';
import { DrinkCustomizerModal } from './components/DrinkCustomizerModal';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { AuthModal } from './components/AuthModal';
import { MyAccountModal } from './components/MyAccountModal';
import { OrderTrackerModal } from './components/OrderTrackerModal';
import { OrdersHistoryModal } from './components/OrdersHistoryModal';
import { SocialLinksModal } from './components/SocialLinksModal';
import { LoyaltyStampBanner } from './components/LoyaltyStampBanner';
import { FreeDrinkRewardModal } from './components/FreeDrinkRewardModal';
import { AdminDashboard } from './components/AdminDashboard';
import { SupportRefundSection } from './components/SupportRefundSection';
import { ErrorBoundary } from './components/ErrorBoundary';

import { MenuItem, Order } from './types/cafe';
import { CAFE_INFO } from './data/menuData';
import { formatPrice } from './utils/formatPrice';
import { ShoppingBag, ArrowRight, Lock, X, Bell, CheckCircle2, Award, Coffee } from 'lucide-react';

const SOCIALS_STORAGE_KEY = 'white_haven_social_links';

const MainAppContent: React.FC = () => {
  const {
    totalCount,
    total,
    items,
    activeOrderModal,
    setActiveOrderModal,
    orders,
    orderNotification,
    dismissOrderNotification,
    clearCart,
  } = useCart();
  const { isAuthenticated, isAdmin, user } = useAuth();
  const { storeSettings, updateStoreSettings } = useStore();
  const { themeConfig } = useTheme();

  // Navigation section
  const [activeSection, setActiveSection] = useState<'home' | 'menu' | 'rewards' | 'about' | 'support' | 'admin'>('home');

  // Modals state
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [authNoticeMessage, setAuthNoticeMessage] = useState<string>('');
  const [proceedToCheckoutAfterAuth, setProceedToCheckoutAfterAuth] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isOrdersHistoryOpen, setIsOrdersHistoryOpen] = useState(false);
  const [isMyAccountOpen, setIsMyAccountOpen] = useState(false);
  const [isSocialModalOpen, setIsSocialModalOpen] = useState(false);
  const [isFreeDrinkRewardModalOpen, setIsFreeDrinkRewardModalOpen] = useState(false);
  const [isProceedConfirmOpen, setIsProceedConfirmOpen] = useState(false);

  const [selectedMenuItem, setSelectedMenuItem] = useState<MenuItem | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((current) => (current === msg ? null : current));
    }, 3200);
  };

  const handleProceedToCheckout = () => {
    if (!isAuthenticated || !user) {
      setIsCartOpen(false);
      setIsProceedConfirmOpen(false);
      setAuthNoticeMessage('Please log in or create a registered account to complete your order at White Haven Café.');
      setAuthInitialMode('login');
      setProceedToCheckoutAfterAuth(true);
      setIsAuthOpen(true);
      return;
    }
    setAuthNoticeMessage('');
    setIsProceedConfirmOpen(true);
  };

  const handleAuthSuccess = () => {
    if (proceedToCheckoutAfterAuth && items.length > 0) {
      setProceedToCheckoutAfterAuth(false);
      setAuthNoticeMessage('');
      setIsCheckoutOpen(true);
    }
  };

  // Social links state with localStorage persistence & automatic migration to canonical URLs
  const [socials, setSocials] = useState(() => {
    try {
      const saved = localStorage.getItem(SOCIALS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        // If stored links contain old non-working placeholders, upgrade to real official ones
        if (
          parsed.facebook?.includes('facebook.com/whitehavencafe') ||
          parsed.tiktok?.includes('@white_havencafe')
        ) {
          localStorage.setItem(SOCIALS_STORAGE_KEY, JSON.stringify(CAFE_INFO.socials));
          return CAFE_INFO.socials;
        }
        return parsed;
      }
    } catch {
      // fallback
    }
    return CAFE_INFO.socials;
  });

  const handleUpdateSocials = (updated: { facebook: string; instagram: string; tiktok: string }) => {
    setSocials(updated);
    localStorage.setItem(SOCIALS_STORAGE_KEY, JSON.stringify(updated));
    if (isAdmin) {
      void updateStoreSettings({ socials: updated });
    }
  };

  useEffect(() => {
    if (storeSettings?.socials) {
      setSocials(storeSettings.socials);
    }
  }, [storeSettings]);

  const handleNavigate = (sectionId: string) => {
    if (
      sectionId === 'home' ||
      sectionId === 'menu' ||
      sectionId === 'rewards' ||
      sectionId === 'about' ||
      sectionId === 'support' ||
      sectionId === 'admin'
    ) {
      setActiveSection(sectionId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const hasFloatingCartBar =
    activeSection !== 'admin' && totalCount > 0 && !isCartOpen && !isCheckoutOpen;

  return (
    <div
      className="min-h-[100dvh] flex flex-col overflow-x-clip selection:bg-[#B38760] selection:text-white transition-colors duration-300"
      style={{ backgroundColor: themeConfig.bgHex }}
    >

      {/* Global Notification Toast */}
      {toastMessage && (
        <div className="fixed top-20 sm:top-24 left-1/2 -translate-x-1/2 z-[9999] w-[calc(100%-2rem)] max-w-md flex justify-center animate-fade-in pointer-events-none">
          <div className="rounded-full bg-[#2C1810] text-[#FAF7F2] px-4 sm:px-5 py-2.5 text-xs font-bold shadow-2xl border border-white/20 flex items-center gap-2 pointer-events-auto text-center">
            <span className="shrink-0">☕</span>
            <span className="line-clamp-2">{toastMessage}</span>
          </div>
        </div>
      )}

      {/* Real-time Live Order Progress In-App Notification Banner (stays until completed) */}
      {orderNotification && (
        <aside
          role="status"
          aria-live="polite"
          className={`fixed right-3 sm:right-6 z-40 max-w-sm w-[calc(100%-1.5rem)] sm:w-[calc(100%-3rem)] bg-[#FAF7F2] border-2 border-[#8C5332] rounded-3xl shadow-2xl p-4 animate-slide-up ${
            hasFloatingCartBar ? 'bottom-24 lg:bottom-6' : 'bottom-4 sm:bottom-6'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className={`flex h-2.5 w-2.5 rounded-full ${
                  orderNotification.status === 'completed'
                    ? 'bg-emerald-500'
                    : 'bg-emerald-500 animate-ping'
                }`}
              />
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#8C5332]">
                Order Update • {orderNotification.orderNumber}
              </span>
            </div>
            <button
              type="button"
              onClick={dismissOrderNotification}
              className="text-[#7C6656] hover:text-[#2C1810] p-1 -mr-1 -mt-1 cursor-pointer transition-colors"
              title="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-1 flex items-start gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#3D2517] text-white shrink-0 mt-0.5">
              {orderNotification.status === 'completed' ? (
                <Award className="w-5 h-5 text-amber-300" />
              ) : orderNotification.status === 'ready' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              ) : (
                <Coffee className="w-5 h-5 text-amber-300" />
              )}
            </div>
            <div className="flex-1">
              <h4 className="font-serif-cafe text-sm font-bold text-[#2C1810]">
                {orderNotification.title}
              </h4>
              <p className="text-xs text-[#5D4037] mt-0.5 leading-snug">
                {orderNotification.message}
              </p>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between pt-2.5 border-t border-[#DECDBE]">
            <span className="text-[10px] text-[#7C6656] font-medium">
              {orderNotification.status === 'completed'
                ? orderNotification.timestamp
                : `${orderNotification.timestamp} • Live Progress`}
            </span>
            <button
              type="button"
              onClick={() => {
                const target = orders.find(o => o.orderNumber === orderNotification.orderNumber);
                if (target) {
                  setActiveOrderModal(target);
                }
                if (orderNotification.status === 'completed') {
                  dismissOrderNotification();
                }
              }}
              className="inline-flex items-center gap-1 rounded-full bg-[#3D2517] hover:bg-[#2C1810] text-[#FAF7F2] px-3 py-1 text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-95"
            >
              <span>View Tracker</span>
              <ArrowRight className="w-3 h-3 text-amber-300" />
            </button>
          </div>
        </aside>
      )}

      {/* Main Navbar (hidden inside full-screen Admin Console) */}
      {activeSection !== 'admin' && (
        <Navbar
          onOpenAuth={() => {
            setAuthInitialMode('login');
            setIsAuthOpen(true);
          }}
          onOpenCart={() => setIsCartOpen(true)}
          onOpenOrders={() => setIsOrdersHistoryOpen(true)}
          onOpenMyAccount={() => setIsMyAccountOpen(true)}
          activeSection={activeSection}
          onNavigate={handleNavigate}
          onShowToast={showToast}
        />
      )}

      <main className={`flex-1 flex flex-col ${hasFloatingCartBar ? 'pb-24' : ''}`}>
        {activeSection === 'admin' && (
          <AdminDashboard
            onReturnStorefront={() => handleNavigate('home')}
            onShowToast={showToast}
          />
        )}
        {activeSection === 'home' && (
          <HomeHero
            onExploreMenu={() => handleNavigate('menu')}
            onOpenDelivery={() => handleNavigate('menu')}
            onOpenPickUp={() => handleNavigate('menu')}
            onOpenInStore={() => handleNavigate('menu')}
            onOpenSocialModal={() => setIsSocialModalOpen(true)}
            onVisitUs={() => handleNavigate('about')}
            socials={socials}
          />
        )}

        {activeSection === 'menu' && (
          <MenuSection
            onSelectItem={(item) => setSelectedMenuItem(item)}
            onOpenOrders={() => setIsOrdersHistoryOpen(true)}
          />
        )}

        {activeSection === 'rewards' && (
          <section className="py-8 sm:py-12 md:py-16 flex-1">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-8">
              <div className="text-center max-w-2xl mx-auto space-y-2">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E8DCCF] border border-[#DECDBE] px-3.5 py-1 text-xs font-semibold uppercase tracking-widest text-[#8C5332]">
                  <Award className="w-3.5 h-3.5" />
                  <span>White Haven Loyalty</span>
                </div>
                <h2 className="font-serif-cafe text-3xl sm:text-5xl font-bold tracking-tight text-[#2C1810]">
                  LOYALTY REWARDS
                </h2>
                <p className="text-sm sm:text-base text-[#6F4E37]">
                  Collect a digital coffee stamp with every handcrafted beverage and redeem your 8th cup on us.
                </p>
              </div>
            </div>

            <div className="mt-8">
              <LoyaltyStampBanner
                onOpenAuth={() => {
                  setAuthInitialMode('login');
                  setIsAuthOpen(true);
                }}
                onOpenClaimReward={() => setIsFreeDrinkRewardModalOpen(true)}
                onOpenCart={() => setIsCartOpen(true)}
              />
            </div>

            <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 mt-10">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-6 space-y-2">
                  <span className="text-xs font-bold uppercase tracking-widest text-[#8C5332]">01. Order</span>
                  <h3 className="font-serif-cafe text-lg font-bold text-[#2C1810]">Sip Your Favorites</h3>
                  <p className="text-xs text-[#5D4037] leading-relaxed">
                    Every handcrafted coffee or drink order placed while logged in earns 1 digital stamp toward your card.
                  </p>
                </div>
                <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-6 space-y-2">
                  <span className="text-xs font-bold uppercase tracking-widest text-[#8C5332]">02. Collect 8</span>
                  <h3 className="font-serif-cafe text-lg font-bold text-[#2C1810]">Fill Your Card</h3>
                  <p className="text-xs text-[#5D4037] leading-relaxed">
                    Track your progress anytime on your Privilège Card or inside your account profile and cart drawer.
                  </p>
                </div>
                <div className="rounded-2xl border border-[#DECDBE] bg-[#FAF7F2] p-6 space-y-2">
                  <span className="text-xs font-bold uppercase tracking-widest text-[#8C5332]">03. Redeem</span>
                  <h3 className="font-serif-cafe text-lg font-bold text-[#2C1810]">Enjoy Free Drink</h3>
                  <p className="text-xs text-[#5D4037] leading-relaxed">
                    Once you hit 8 stamps, claim any handcrafted drink of your choice for free right at checkout.
                  </p>
                </div>
              </div>

              <div className="mt-8 text-center">
                <button
                  type="button"
                  onClick={() => handleNavigate('menu')}
                  className="inline-flex items-center gap-2 rounded-full bg-[#3D2517] hover:bg-[#2C1810] text-[#FAF7F2] px-7 py-3 text-xs font-bold uppercase tracking-wider shadow-md transition-all cursor-pointer active:scale-95"
                >
                  <span>Explore the Menu</span>
                  <ArrowRight className="w-4 h-4 text-amber-300" />
                </button>
              </div>
            </div>
          </section>
        )}

        {activeSection === 'about' && (
          <AboutUsSection
            onOpenSocialModal={() => setIsSocialModalOpen(true)}
            socials={socials}
          />
        )}

        {activeSection === 'support' && (
          <SupportRefundSection
            onOpenAuth={() => {
              setAuthInitialMode('login');
              setIsAuthOpen(true);
            }}
            onExploreMenu={() => handleNavigate('menu')}
            onShowToast={showToast}
          />
        )}
      </main>

      {/* Footer shown on secondary customer pages so Home stays Welcome page and Admin stays workspace */}
      {activeSection !== 'home' && activeSection !== 'admin' && (
        <Footer
          onNavigate={handleNavigate}
          onOpenSocialModal={() => setIsSocialModalOpen(true)}
          socials={socials}
        />
      )}

      {/* Floating Bottom Cart Bar (appears on customer pages when items are in cart) */}
      {hasFloatingCartBar && (
        <div className="fixed bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 z-30 w-full max-w-lg px-3 sm:px-4 animate-fade-in-up">
          <div className="rounded-full bg-[#2C1810]/95 backdrop-blur-md p-2 pr-2.5 sm:p-2.5 sm:pr-3.5 shadow-2xl border border-white/10 flex items-center justify-between gap-2 text-white">
            <div className="flex items-center gap-2 sm:gap-3 pl-1 sm:pl-2 min-w-0">
              <div className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-amber-400 text-[#2C1810] font-black text-xs sm:text-sm tabular-nums shrink-0">
                {totalCount}
              </div>
              <div className="text-left min-w-0">
                <div className="text-[11px] sm:text-xs font-bold leading-tight truncate">Your Order</div>
                <div className="text-[11px] sm:text-xs text-amber-200 font-bold tabular-nums">Total: ₱{formatPrice(total)}</div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  clearCart();
                  showToast('Order cancelled and reset.');
                }}
                title="Cancel and reset your current order"
                className="flex items-center gap-1 rounded-full bg-white/10 hover:bg-red-500/85 border border-white/15 px-2.5 sm:px-3 py-2 text-[11px] sm:text-xs font-semibold text-[#E8DCCF] hover:text-white transition-all active:scale-95 cursor-pointer whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5 shrink-0" />
                <span>Cancel Order</span>
              </button>

              <button
                type="button"
                onClick={handleProceedToCheckout}
                className="flex items-center gap-1 sm:gap-1.5 rounded-full bg-[#8C5332] hover:bg-[#A0633F] px-3 sm:px-4 py-2 text-[11px] sm:text-xs font-bold text-white shadow transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
              >
                {!isAuthenticated ? (
                  <>
                    <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span>Log In to Order</span>
                  </>
                ) : (
                  <>
                    <span>Checkout</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Drink Customization Modal */}
      <DrinkCustomizerModal
        item={selectedMenuItem}
        isOpen={!!selectedMenuItem}
        onClose={() => setSelectedMenuItem(null)}
      />

      {/* Cart Drawer */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        onProceedToCheckout={handleProceedToCheckout}
        onOpenFreeDrinkPicker={() => setIsFreeDrinkRewardModalOpen(true)}
        onCancelOrder={() => showToast('Order cancelled and reset.')}
      />

      {/* Checkout Modal (Pick-up vs In-Store + Cash, Card, GCash, Maya) */}
      <CheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        onRequireAuth={() => {
          setAuthNoticeMessage('Please log in or create a registered account to complete your order at White Haven Café.');
          setAuthInitialMode('login');
          setProceedToCheckoutAfterAuth(true);
          setIsAuthOpen(true);
        }}
        onOpenFreeDrinkPicker={() => setIsFreeDrinkRewardModalOpen(true)}
        onCancelOrder={() => showToast('Order cancelled and reset.')}
      />

      {/* Auth Modal (Login, Signup, Socials, 3-Step OTP Forgot Password) */}
      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => {
          setIsAuthOpen(false);
          setProceedToCheckoutAfterAuth(false);
          setAuthNoticeMessage('');
        }}
        initialMode={authInitialMode}
        noticeMessage={authNoticeMessage}
        onSuccess={handleAuthSuccess}
        onOpenAdmin={() => handleNavigate('admin')}
      />

      {/* Live Order Tracker Modal */}
      <OrderTrackerModal
        order={activeOrderModal}
        isOpen={!!activeOrderModal}
        onClose={() => setActiveOrderModal(null)}

        onOrderAgain={() => {
          setActiveOrderModal(null);
          handleNavigate('menu');
        }}
      />

      {/* Orders History Modal */}
      <OrdersHistoryModal
        isOpen={isOrdersHistoryOpen}
        onClose={() => setIsOrdersHistoryOpen(false)}
        onSelectOrder={(ord) => {
          setIsOrdersHistoryOpen(false);
          setActiveOrderModal(ord);
        }}
        onShowToast={showToast}
      />

      {/* Social Links Modal (Direct visit or paste custom links) */}
      <SocialLinksModal
        isOpen={isSocialModalOpen}
        onClose={() => setIsSocialModalOpen(false)}
        socials={socials}
        onUpdateSocials={handleUpdateSocials}
      />

      {/* My Account Modal (Photo, Stamps, Themes, Saved Address, Security) */}
      <MyAccountModal
        isOpen={isMyAccountOpen}
        onClose={() => setIsMyAccountOpen(false)}
        onShowToast={showToast}
        onOpenOrdersHistory={() => setIsOrdersHistoryOpen(true)}
        onOpenFreeDrinkClaim={() => setIsFreeDrinkRewardModalOpen(true)}
      />

      {/* 8-Stamps Free Drink Reward Claim Modal */}
      <FreeDrinkRewardModal
        isOpen={isFreeDrinkRewardModalOpen}
        onClose={() => setIsFreeDrinkRewardModalOpen(false)}
        onOpenCart={() => setIsCartOpen(true)}
      />

      {/* Are You Sure Confirmation before Proceeding to Checkout */}
      {isProceedConfirmOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-sm rounded-3xl bg-[#FAF7F2] border-2 border-[#D8C7B6] p-6 shadow-2xl space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#EFE7DD] border border-[#D8C7B6] flex items-center justify-center text-[#8C5332] mx-auto">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-serif-cafe text-xl font-bold text-[#2C1810]">
                Are you sure?
              </h3>
              <p className="text-xs text-[#6F4E37] mt-1 leading-relaxed">
                Are you sure you want to proceed to checkout with{' '}
                <strong className="text-[#2C1810]">
                  {totalCount} {totalCount === 1 ? 'item' : 'items'}
                </strong>{' '}
                totaling{' '}
                <strong className="text-[#8C5332] tabular-nums">₱{formatPrice(total)}</strong>?
              </p>
            </div>
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setIsProceedConfirmOpen(false)}
                className="flex-1 min-h-[42px] rounded-full border border-[#D8C7B6] bg-white hover:bg-[#EFE7DD] text-xs font-bold text-[#5D4037] transition cursor-pointer"
              >
                No, Go Back
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsProceedConfirmOpen(false);
                  setIsCartOpen(false);
                  setIsCheckoutOpen(true);
                }}
                className="flex-1 min-h-[42px] rounded-full bg-[#3D2517] hover:bg-[#2C1810] text-xs font-bold text-[#FAF7F2] shadow-lg transition cursor-pointer active:scale-95 flex items-center justify-center gap-1.5"
              >
                <span>Yes, Proceed</span>
                <ArrowRight className="w-3.5 h-3.5 text-amber-300" />
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <StoreProvider>
          <ThemeProvider>
            <CartProvider>
              <MainAppContent />
            </CartProvider>
          </ThemeProvider>
        </StoreProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
