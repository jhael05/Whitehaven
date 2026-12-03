import React, { useState, useRef, useEffect } from 'react';
import { CafeLogo } from './CafeLogo';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import {
  ShoppingBag,
  Clock,
  User as UserIcon,
  LogOut,
  Award,
  ChevronDown,
  X,
  Menu,
  Home,
  Coffee,
  MapPin,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';

interface NavbarProps {
  onOpenAuth: () => void;
  onOpenCart: () => void;
  onOpenOrders: () => void;
  onOpenMyAccount: () => void;
  activeSection: string;
  onNavigate: (sectionId: string) => void;
  onShowToast?: (msg: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenAuth,
  onOpenCart,
  onOpenOrders,
  onOpenMyAccount,
  activeSection,
  onNavigate,
  onShowToast,
}) => {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { totalCount, orders, setActiveOrderModal } = useCart();
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isSideMenuOpen, setIsSideMenuOpen] = useState(false);
  const [dismissedOrderIds, setDismissedOrderIds] = useState<string[]>([]);
  const userMenuRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Lock body scroll when side drawer is open
  useEffect(() => {
    if (isSideMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isSideMenuOpen]);

  const handleLogout = () => {
    logout();
    setIsUserMenuOpen(false);
    setIsSideMenuOpen(false);
    if (onShowToast) {
      onShowToast('You have been logged out.');
    }
  };

  const handleSideNavigate = (sectionId: string) => {
    setIsSideMenuOpen(false);
    onNavigate(sectionId);
  };

  // Find latest active order if any (received or preparing or ready; NOT dismissed)
  const latestActiveOrder = orders.find(
    o =>
      (o.status === 'received' || o.status === 'preparing' || o.status === 'ready') &&
      !dismissedOrderIds.includes(o.id)
  );

  const navItems = [
    {
      id: 'home',
      label: 'Home',
      subtitle: 'Welcome to White Haven',
      icon: Home,
    },
    {
      id: 'menu',
      label: 'Menu',
      subtitle: 'Coffee, Refreshers & Bites',
      icon: Coffee,
    },
    {
      id: 'rewards',
      label: 'Loyalty Rewards',
      subtitle: '8 Stamps = 1 Free Drink',
      icon: Award,
    },
    {
      id: 'about',
      label: 'About Us',
      subtitle: 'Location, Hours & Story',
      icon: MapPin,
    },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-[#EFE7DD]/95 backdrop-blur-xl border-b border-[#D8C7B6]/90 shadow-sm transition-all">
        {/* Luxury Gold Hairline Accent */}
        <div className="absolute bottom-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-[#C29B63]/40 to-transparent pointer-events-none" />

        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-2 h-16 sm:h-20">
            {/* Left: Hamburger Button + Brand Logo */}
            <div className="flex items-center gap-2 sm:gap-3.5 min-w-0">
              <button
                type="button"
                onClick={() => setIsSideMenuOpen(true)}
                aria-label="Open navigation menu"
                title="Open Menu Options"
                className="flex items-center justify-center h-9 w-9 sm:h-10 sm:w-10 rounded-xl border border-[#D8C7B6] bg-[#FAF7F2] text-[#3D2517] hover:bg-white hover:border-[#8C5332] transition-all cursor-pointer shadow-xs active:scale-95 shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>

              <button
                onClick={() => onNavigate('home')}
                className="flex items-center text-left focus:outline-none group cursor-pointer transition-transform hover:opacity-95 hover:scale-[1.01] active:scale-95 min-w-0"
              >
                <CafeLogo size="md" variant="horizontal" noBorder />
              </button>
            </div>

            {/* Center Navigation Links */}
            <nav className="hidden lg:flex items-center gap-7">
              <button
                onClick={() => onNavigate('home')}
                className={`text-xs font-serif-cafe uppercase tracking-[0.18em] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeSection === 'home'
                    ? 'text-[#2C1810] font-bold border-b-2 border-[#8C5332] pb-1'
                    : 'text-[#5D4037] hover:text-[#2C1810]'
                }`}
              >
                HOME
              </button>

              <button
                onClick={() => onNavigate('menu')}
                className={`text-xs font-serif-cafe uppercase tracking-[0.18em] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeSection === 'menu'
                    ? 'text-[#2C1810] font-bold border-b-2 border-[#8C5332] pb-1'
                    : 'text-[#5D4037] hover:text-[#2C1810]'
                }`}
              >
                MENU
              </button>

              <button
                onClick={() => onNavigate('rewards')}
                className={`text-xs font-serif-cafe uppercase tracking-[0.18em] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeSection === 'rewards'
                    ? 'text-[#2C1810] font-bold border-b-2 border-[#8C5332] pb-1'
                    : 'text-[#5D4037] hover:text-[#2C1810]'
                }`}
              >
                REWARDS
              </button>

              <button
                onClick={() => onNavigate('about')}
                className={`text-xs font-serif-cafe uppercase tracking-[0.18em] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeSection === 'about'
                    ? 'text-[#2C1810] font-bold border-b-2 border-[#8C5332] pb-1'
                    : 'text-[#5D4037] hover:text-[#2C1810]'
                }`}
              >
                ABOUT US
              </button>
            </nav>

            {/* Right Action Buttons */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 lg:gap-3 shrink-0">
            {/* Live Order Tracker Banner Button if actively brewing / preparing */}
            {latestActiveOrder && (
              <div className="hidden xl:flex items-center rounded-full bg-amber-100 border border-amber-300 pl-3 pr-1.5 py-1 text-xs font-bold text-amber-900 shadow-xs animate-pulse">
                <button
                  type="button"
                  onClick={() => setActiveOrderModal(latestActiveOrder)}
                  className="flex items-center gap-1.5 hover:text-[#8C5332] transition-colors cursor-pointer mr-1 whitespace-nowrap"
                  title="View live order progress"
                >
                  <Clock className="w-3.5 h-3.5 text-amber-700" />
                  <span>{latestActiveOrder.orderNumber} ({latestActiveOrder.status})</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDismissedOrderIds(prev => [...prev, latestActiveOrder.id]);
                  }}
                  className="p-1 rounded-full text-amber-800 hover:bg-amber-200/80 transition-colors cursor-pointer"
                  title="Dismiss status banner"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            {/* Orders History Button */}
            {orders.length > 0 && (
              <button
                onClick={onOpenOrders}
                aria-label="Order History"
                className="flex items-center gap-1.5 rounded-full border border-[#D8C7B6] bg-[#FAF7F2] px-2.5 sm:px-3.5 py-2 text-xs font-semibold text-[#5D4037] hover:bg-white transition-colors cursor-pointer shadow-xs active:scale-95 shrink-0"
                title="View order history"
              >
                <Clock className="w-4 h-4 text-[#8C5332] shrink-0" />
                <span className="hidden md:inline font-semibold text-[#5D4037] whitespace-nowrap">Order History</span>
              </button>
            )}

            {/* Cart Button with Count Badge */}
            <button
              onClick={onOpenCart}
              aria-label="Open Cart"
              className="relative flex items-center gap-1.5 sm:gap-2 rounded-full bg-[#3D2517] hover:bg-[#2C1810] text-[#FAF7F2] px-2.5 sm:px-4 py-2 text-xs font-bold shadow-md transition-all active:scale-95 cursor-pointer shrink-0"
              title="View cart"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline font-bold">Cart</span>
              {totalCount > 0 && (
                <span className="flex h-5 min-w-5 px-1 items-center justify-center rounded-full bg-gradient-to-r from-amber-400 to-amber-300 text-[#2C1810] text-[11px] font-black shadow-sm ring-2 ring-[#3D2517] tabular-nums">
                  {totalCount}
                </span>
              )}
            </button>

            {/* User Profile / Log In / Log Out Section */}
            {isAuthenticated && user ? (
              <div className="relative" ref={userMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                  className="flex items-center gap-1.5 sm:gap-2 rounded-full border border-[#D8C7B6] bg-[#FAF7F2] p-1 sm:p-1.5 pr-2 sm:pr-3 hover:bg-white transition-colors shadow-sm cursor-pointer shrink-0"
                >
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.name}
                      className="w-7 h-7 rounded-full object-cover border border-[#8C5332]"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-[#3D2517] text-[#FAF7F2] border border-[#8C5332] flex items-center justify-center shrink-0">
                      <UserIcon className="w-4 h-4 text-[#FAF7F2]" />
                    </div>
                  )}
                  <div className="hidden lg:flex flex-col text-left">
                    <span className="text-xs font-bold text-[#2C1810] max-w-[110px] truncate leading-tight">
                      {user.name}
                    </span>
                    <span className="text-[10px] text-[#8C5332] font-semibold flex items-center gap-0.5">
                      <Award className="w-2.5 h-2.5" /> {user.stampsCount}/8 stamps
                    </span>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-[#5D4037] ml-0.5" />
                </button>

                {/* Dropdown menu */}
                {isUserMenuOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-[#FAF7F2] border border-[#DECDBE] p-2 shadow-2xl z-50 animate-fade-in">
                    <div className="px-3 py-2.5 border-b border-[#DECDBE]">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-[#3D2517] text-[#FAF7F2] border border-[#8C5332] flex items-center justify-center shrink-0 overflow-hidden">
                          {user.avatarUrl ? (
                            <img src={user.avatarUrl} alt={user.name} className="w-full h-full object-cover" />
                          ) : (
                            <UserIcon className="w-4 h-4 text-[#FAF7F2]" />
                          )}
                        </div>
                        <div className="overflow-hidden">
                          <p className="text-xs font-bold text-[#2C1810] truncate">{user.name}</p>
                          <p className="text-[10px] text-[#7C6656] truncate">{user.emailOrContact}</p>
                        </div>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px] font-semibold text-[#8C5332] bg-[#F5ECE2] p-1.5 rounded-lg">
                        <span>Loyalty Stamps:</span>
                        <span className="font-bold">{user.stampsCount} / 8</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        onOpenMyAccount();
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-bold text-[#2C1810] hover:bg-[#F0E6DB] rounded-lg mt-1 cursor-pointer flex items-center gap-2"
                    >
                      <UserIcon className="w-3.5 h-3.5 text-[#8C5332]" />
                      <span>My Account & Settings</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        onOpenOrders();
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-semibold text-[#4A2E1B] hover:bg-[#F0E6DB] rounded-lg flex items-center gap-2 cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5 text-[#8C5332]" />
                      <span>Order History</span>
                    </button>

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          onNavigate('admin');
                        }}
                        className="w-full text-left px-3 py-2 text-xs font-bold text-[#8C5332] hover:bg-[#F0E6DB] rounded-lg flex items-center gap-2 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-[#8C5332]" />
                        <span>Admin Portal</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full text-left px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50 rounded-lg flex items-center gap-2 cursor-pointer mt-1 pt-1.5 border-t border-[#DECDBE]"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Log Out</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="rounded-full border border-[#5D4037] bg-transparent hover:bg-[#5D4037] hover:text-white px-3 sm:px-5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-serif-cafe font-bold tracking-widest uppercase text-[#5D4037] transition-all cursor-pointer shadow-sm whitespace-nowrap shrink-0"
              >
                LOG IN
              </button>
            )}
          </div>
        </div>
      </div>
    </header>

      {/* Slide-out Side Hamburger Navigation Drawer */}
      {isSideMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Site Navigation"
        >
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
            onClick={() => setIsSideMenuOpen(false)}
          />

          {/* Side Drawer Panel */}
          <aside className="relative z-10 w-80 max-w-[88vw] bg-[#FAF7F2] h-[100dvh] shadow-2xl border-r border-[#DECDBE] flex flex-col justify-between overflow-y-auto animate-fade-in">
            <div>
              {/* Drawer Header */}
              <div className="flex items-center justify-between px-5 py-4 border-b border-[#DECDBE] bg-[#EFE7DD]">
                <button
                  type="button"
                  onClick={() => handleSideNavigate('home')}
                  className="text-left cursor-pointer focus:outline-none"
                >
                  <CafeLogo size="sm" variant="horizontal" noBorder />
                </button>
                <button
                  type="button"
                  onClick={() => setIsSideMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-full p-2 text-[#5D4037] hover:bg-[#DECDBE] transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Main Page Options */}
              <div className="p-4 space-y-1.5">
                <p className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#7C6656]">
                  Explore White Haven
                </p>

                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSideNavigate(item.id)}
                      className={`w-full flex items-center justify-between px-3.5 py-3 rounded-2xl text-left transition-all cursor-pointer ${
                        isActive
                          ? 'bg-[#3D2517] text-[#FAF7F2] shadow-md'
                          : 'text-[#2C1810] hover:bg-[#EFE7DD]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`flex h-9 w-9 items-center justify-center rounded-xl shrink-0 ${
                            isActive
                              ? 'bg-[#8C5332] text-amber-200'
                              : 'bg-[#EFE7DD] text-[#8C5332]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <span className="block text-sm font-serif-cafe font-bold leading-tight truncate">
                            {item.label}
                          </span>
                          <span
                            className={`block text-[11px] mt-0.5 truncate ${
                              isActive ? 'text-[#E8DCCF]/85' : 'text-[#7C6656]'
                            }`}
                          >
                            {item.subtitle}
                          </span>
                        </div>
                      </div>
                      <ChevronRight
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-amber-300' : 'text-[#A8988B]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Quick Actions */}
              <div className="px-4 py-3 border-t border-[#DECDBE] space-y-1.5">
                <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[#7C6656]">
                  Orders & Account
                </p>

                <button
                  type="button"
                  onClick={() => {
                    setIsSideMenuOpen(false);
                    onOpenCart();
                  }}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#2C1810] hover:bg-[#EFE7DD] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <ShoppingBag className="w-4 h-4 text-[#8C5332]" />
                    <span>Your Coffee Cart</span>
                  </span>
                  {totalCount > 0 && (
                    <span className="text-xs font-bold text-[#8C5332] tabular-nums">
                      {totalCount} {totalCount === 1 ? 'item' : 'items'}
                    </span>
                  )}
                </button>

                {orders.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsSideMenuOpen(false);
                      onOpenOrders();
                    }}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#2C1810] hover:bg-[#EFE7DD] transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-3">
                      <Clock className="w-4 h-4 text-[#8C5332]" />
                      <span>Order History</span>
                    </span>
                    <span className="text-xs font-bold text-[#7C6656] tabular-nums">
                      {orders.length}
                    </span>
                  </button>
                )}

                {isAuthenticated && user ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setIsSideMenuOpen(false);
                        onOpenMyAccount();
                      }}
                      className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#2C1810] hover:bg-[#EFE7DD] transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-3">
                        <UserIcon className="w-4 h-4 text-[#8C5332]" />
                        <span className="truncate max-w-[160px]">{user.name}</span>
                      </span>
                      <span className="text-xs font-semibold text-[#8C5332] tabular-nums">
                        {user.stampsCount}/8
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Log Out</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setIsSideMenuOpen(false);
                      onOpenAuth();
                    }}
                    className="w-full flex items-center justify-center gap-2 mt-2 px-4 py-2.5 rounded-full bg-[#8C5332] hover:bg-[#6F3E22] text-white text-xs font-bold uppercase tracking-wider shadow-sm transition-colors cursor-pointer"
                  >
                    <UserIcon className="w-4 h-4" />
                    <span>Log In / Sign Up</span>
                  </button>
                )}
              </div>
            </div>

            {/* Staff & Admin Entry + Drawer Footer */}
            <div className="p-4 border-t border-[#DECDBE] bg-[#EFE7DD]/70 text-xs text-[#5D4037] space-y-3">
              <button
                type="button"
                onClick={() => handleSideNavigate('admin')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  activeSection === 'admin'
                    ? 'bg-[#3D2517] text-[#FAF7F2] border-[#3D2517]'
                    : 'bg-[#FAF7F2] text-[#2C1810] border-[#D8C7B6] hover:bg-white'
                }`}
              >
                <span className="flex items-center gap-2.5 font-bold text-xs">
                  <ShieldCheck className="w-4 h-4 text-[#8C5332]" />
                  <span>Admin & Staff Portal</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#8C5332]" />
              </button>

              <div className="space-y-0.5">
                <p className="font-serif-cafe font-bold text-[#2C1810]">White Haven Café</p>
                <p className="text-[11px] text-[#7C6656]">Novaliches, Quezon City · 3:00 PM – 1:00 AM</p>
              </div>
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
