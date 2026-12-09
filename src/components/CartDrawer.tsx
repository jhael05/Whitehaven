import React, { useState } from 'react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { AVAILABLE_VOUCHERS } from '../types/cafe';
import { formatPrice } from '../utils/formatPrice';
import {
  X,
  Trash2,
  Plus,
  Minus,
  Tag,
  ArrowRight,
  ShoppingBag,
  Lock,
  Gift,
  Award,
  CheckCircle2,
  Check,
  Sparkles,
} from 'lucide-react';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onProceedToCheckout: () => void;
  onOpenFreeDrinkPicker?: () => void;
  onCancelOrder?: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  onProceedToCheckout,
  onOpenFreeDrinkPicker,
  onCancelOrder,
}) => {
  const { user, isAuthenticated } = useAuth();
  const { storeSettings } = useStore();
  const {
    items,
    updateQuantity,
    removeFromCart,
    clearCart,
    subtotal,
    discount,
    total,
    promoCode,
    applyPromoCode,
    removePromoCode,
    orderType,
    setOrderType,
    deliveryFee,
    isFreeDrinkClaimed,
    toggleFreeDrinkClaim,
    freeDrinkValue,
    loyaltyDiscount,
  } = useCart();

  const [inputCode, setInputCode] = useState('');
  const [promoMessage, setPromoMessage] = useState<{ success: boolean; text: string } | null>(null);
  const [stampNotice, setStampNotice] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleApplyPromo = (codeToApply?: string) => {
    const target = (codeToApply || inputCode).trim();
    if (!target) return;
    const res = applyPromoCode(target);
    setPromoMessage({ success: res.success, text: res.message });
    if (res.success) {
      setInputCode(target.toUpperCase());
    }
  };

  const handleClaimReward = () => {
    if (items.length === 0 && onOpenFreeDrinkPicker) {
      onClose();
      onOpenFreeDrinkPicker();
      return;
    }
    const res = toggleFreeDrinkClaim(user?.stampsCount || 0);
    setStampNotice(res.message);
    setTimeout(() => setStampNotice(null), 4000);
  };

  const handleClearOrder = () => {
    clearCart();
    setInputCode('');
    setPromoMessage(null);
    setStampNotice(null);
    onClose();
    if (onCancelOrder) {
      onCancelOrder();
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-black/50 backdrop-blur-sm transition-opacity">
      <div className="fixed inset-y-0 right-0 flex max-w-full pl-0 sm:pl-10">
        <div className="w-screen max-w-md bg-[#FAF7F2] shadow-2xl flex flex-col border-l border-[#DECDBE] h-[100dvh]">
          {/* Header */}
          <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[#DECDBE] bg-[#EFE7DD] shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#3D2517] text-white shadow-xs shrink-0">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-serif-cafe text-lg font-bold text-[#2C1810] truncate">
                  Your Coffee Order
                </h2>
                <span className="text-xs text-[#7C6656] tabular-nums">
                  {items.length} {items.length === 1 ? 'item' : 'items'} in cart
                </span>
              </div>
            </div>
            <button
              onClick={onClose}
              className="rounded-full p-2 text-[#5D4037] hover:bg-[#DECDBE] transition-colors cursor-pointer shrink-0"
              aria-label="Close cart"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Dining Type Switcher Bar */}
          <div className="p-3 bg-[#F5ECE2] border-b border-[#DECDBE] shrink-0">
            <div className="grid grid-cols-3 p-1 bg-white/70 rounded-xl border border-[#DECDBE] gap-1">
              <button
                type="button"
                onClick={() => setOrderType('delivery')}
                className={`min-h-[38px] py-1.5 px-1.5 sm:px-2 text-[11px] sm:text-xs font-bold rounded-lg transition-all text-center whitespace-nowrap cursor-pointer ${
                  orderType === 'delivery'
                    ? 'bg-[#8C5332] text-white shadow-sm'
                    : 'text-[#5D4037] hover:text-black'
                }`}
              >
                🛵 Delivery
              </button>
              <button
                type="button"
                onClick={() => setOrderType('pickup')}
                className={`min-h-[38px] py-1.5 px-1.5 sm:px-2 text-[11px] sm:text-xs font-bold rounded-lg transition-all text-center whitespace-nowrap cursor-pointer ${
                  orderType === 'pickup'
                    ? 'bg-[#3D2517] text-white shadow-sm'
                    : 'text-[#5D4037] hover:text-black'
                }`}
              >
                🛍️ Pick-up
              </button>
              <button
                type="button"
                onClick={() => setOrderType('in_store')}
                className={`min-h-[38px] py-1.5 px-1.5 sm:px-2 text-[11px] sm:text-xs font-bold rounded-lg transition-all text-center whitespace-nowrap cursor-pointer ${
                  orderType === 'in_store'
                    ? 'bg-[#3D2517] text-white shadow-sm'
                    : 'text-[#5D4037] hover:text-black'
                }`}
              >
                ☕ Dine-in
              </button>
            </div>
            {orderType === 'delivery' && (
              <p className="mt-1 text-[11px] text-[#8C5332] text-center font-medium">
                🛵 Doorstep Delivery • ₱{formatPrice(storeSettings.deliveryFee)} flat rate in Novaliches / QC
              </p>
            )}
          </div>

          {/* Cart Items List */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {items.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center py-12">
                <div className="w-16 h-16 rounded-full bg-[#EFE7DD] flex items-center justify-center text-[#8C5332] mb-3">
                  <ShoppingBag className="w-8 h-8 opacity-60" />
                </div>
                <h3 className="font-serif-cafe text-lg font-bold text-[#3D2517]">
                  Your cart is empty
                </h3>
                <p className="text-xs text-[#7C6656] max-w-xs mt-1">
                  Discover our freshly brewed specialty coffees, Matcha Latte, Dark Mocha, and pastries!
                </p>

                {/* If user has 8 stamps, show prominent Free Drink Claim CTA in empty cart */}
                {(user?.stampsCount || 0) >= 8 ? (
                  <div className="mt-4 p-4 rounded-2xl bg-gradient-to-br from-amber-100 to-orange-100 border-2 border-amber-400 w-full max-w-xs text-center space-y-2 shadow-sm animate-fade-in">
                    <div className="flex items-center justify-center gap-1.5 text-xs font-black text-amber-900">
                      <Gift className="w-4 h-4 text-[#8C5332]" />
                      <span>8 Stamps Unlocked!</span>
                    </div>
                    <p className="text-[11px] text-[#6F4E37]">
                      You have 8 stamps! Pick any handcrafted drink for ₱0.00 (100% Free).
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        if (onOpenFreeDrinkPicker) onOpenFreeDrinkPicker();
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-[#8C5332] hover:bg-[#6F3E22] active:scale-95 text-amber-100 hover:text-white text-xs font-bold shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      <span>Pick Free Drink Now (₱0.00)</span>
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={onClose}
                    className="mt-5 rounded-full bg-[#3D2517] text-[#FAF7F2] px-6 py-2.5 text-xs font-semibold hover:bg-[#2C1810] transition-colors cursor-pointer"
                  >
                    Browse Menu
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#7C6656]">
                  <span>Ordered Drinks & Items</span>
                  <span>{items.length} {items.length === 1 ? 'item' : 'items'}</span>
                </div>

                <div className="space-y-3">
                  {items.map((item) => (
                    <div
                      key={item.cartItemId}
                      className={`rounded-2xl border p-3.5 shadow-xs transition-colors ${
                        item.isComplimentaryReward
                          ? 'border-emerald-400 bg-emerald-50/40'
                          : 'border-[#DECDBE] bg-white hover:border-[#8C5332]'
                      }`}
                    >
                      <div className="flex gap-3.5 items-start">
                        {/* Generous Coffee Image */}
                        <div className="relative shrink-0">
                          <img
                            src={item.menuItem.image}
                            alt={item.menuItem.name}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = '/assets/menu/spanish_latte.jpg';
                            }}
                            className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl sm:rounded-2xl object-cover shrink-0 border-2 border-[#D8C7B6] shadow-2xs bg-[#FAF7F2]"
                          />
                          {item.isComplimentaryReward && (
                            <span className="absolute -top-1.5 -left-1.5 px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[8px] font-black uppercase tracking-wider shadow-xs">
                              FREE
                            </span>
                          )}
                        </div>

                        {/* Item Details */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h4 className="font-serif-cafe font-bold text-sm sm:text-base text-[#2C1810] truncate">
                                {item.menuItem.name}
                              </h4>
                              {item.isComplimentaryReward && (
                                <span className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-800 bg-emerald-100/90 px-1.5 py-0.2 rounded mt-0.5">
                                  <Gift className="w-2.5 h-2.5 text-emerald-600" />
                                  <span>8-Stamps Reward</span>
                                </span>
                              )}
                            </div>
                            <div className="text-right shrink-0 tabular-nums">
                              {item.isComplimentaryReward ? (
                                <div>
                                  <span className="text-[10px] text-gray-400 line-through block leading-none">
                                    ₱{formatPrice(item.menuItem.price)}
                                  </span>
                                  <span className="font-bold text-xs text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                                    ₱0.00 FREE
                                  </span>
                                </div>
                              ) : (
                                <span className="font-bold text-sm sm:text-base text-[#8C5332]">
                                  ₱{formatPrice(item.totalPrice)}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Customization Chips */}
                          <div className="mt-1.5 flex flex-wrap gap-1 text-[10px] text-[#7C6656]">
                            <span className="bg-[#FAF7F2] border border-[#DECDBE] px-2 py-0.5 rounded-md font-medium">
                              {item.customization?.temperature === 'Hot' ? '☕ Hot' : '🧊 Iced'}
                            </span>
                            <span className="bg-[#FAF7F2] border border-[#DECDBE] px-2 py-0.5 rounded-md font-medium">
                              {item.customization?.size ? item.customization.size.split(' ')[0] : '16oz'}
                            </span>
                            {item.customization?.sweetness && (
                              <span className="bg-[#FAF7F2] border border-[#DECDBE] px-2 py-0.5 rounded-md font-medium">
                                {item.customization.sweetness} Sugar
                              </span>
                            )}
                            {item.customization?.milkType && item.customization.milkType !== 'Whole Milk' && (
                              <span className="bg-[#FAF7F2] border border-[#DECDBE] px-2 py-0.5 rounded-md font-medium">
                                {item.customization.milkType.split(' ')[0]}
                              </span>
                            )}
                            {item.customization?.addOns && item.customization.addOns.length > 0 && (
                              <span className="bg-amber-100/70 border border-amber-300 text-[#8C5332] px-2 py-0.5 rounded-md font-semibold">
                                +{item.customization.addOns.map((a) => a.split(' (')[0]).join(', ')}
                              </span>
                            )}
                          </div>

                          {item.customization.notes && (
                            <p className="mt-1 text-[10px] italic text-[#8C5332]">
                              &ldquo;{item.customization.notes}&rdquo;
                            </p>
                          )}

                          {/* Stepper & Remove */}
                          <div className="mt-2.5 flex items-center justify-between">
                            <div className="flex items-center rounded-lg border border-[#DECDBE] bg-[#FAF7F2] p-0.5">
                              <button
                                type="button"
                                onClick={() => updateQuantity(item.cartItemId, Math.max(1, item.quantity - 1))}
                                disabled={item.quantity <= 1}
                                className="h-8 w-8 sm:h-7 sm:w-7 rounded flex items-center justify-center text-[#5D4037] hover:bg-white disabled:opacity-30 transition-colors cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-7 text-center text-xs font-bold text-[#2C1810] tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateQuantity(item.cartItemId, item.quantity + 1)}
                                className="h-8 w-8 sm:h-7 sm:w-7 rounded flex items-center justify-center text-[#5D4037] hover:bg-white transition-colors cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => removeFromCart(item.cartItemId)}
                              className="text-xs text-red-600 hover:text-red-800 p-1 flex items-center gap-1 cursor-pointer"
                              title="Remove item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span className="text-[11px] font-medium">Remove</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                {/* Loyalty Stamp Reward Card (In Scrollable Stream) */}
                <div className="rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 p-3.5 border border-amber-200 space-y-2 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#3D2517]">
                      <Gift className="w-4 h-4 text-[#8C5332]" />
                      <span>Loyalty Stamps ({user?.stampsCount || 0}/8)</span>
                    </div>
                    <span className="text-[10px] font-bold text-[#8C5332] bg-white/80 px-2 py-0.5 rounded-full border border-amber-300">
                      {(user?.stampsCount || 0) >= 8 ? '🎉 Free Drink Ready' : `${8 - (user?.stampsCount || 0)} more to Free Drink`}
                    </span>
                  </div>

                  {(user?.stampsCount || 0) >= 8 ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-[#7C6656]">
                        <span className="font-bold text-amber-900 flex items-center gap-1">
                          <Award className="w-3.5 h-3.5 text-amber-600" />
                          8 of 8 Stamps Completed!
                        </span>
                        <span className="text-emerald-700 font-bold">1 Free Drink (₱{formatPrice(freeDrinkValue)})</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleClaimReward}
                        className={`w-full py-2 px-3 rounded-xl text-xs font-bold shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                          isFreeDrinkClaimed
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-[#8C5332] hover:bg-[#6F3E22] text-amber-100 animate-pulse'
                        }`}
                      >
                        {isFreeDrinkClaimed ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                            <span>✓ Free Drink Claimed (-₱{formatPrice(freeDrinkValue)}) • Tap to Remove</span>
                          </>
                        ) : (
                          <>
                            <Gift className="w-3.5 h-3.5 text-amber-300" />
                            <span>🎁 Claim 1 Free Drink (8 Stamps)</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          if (onOpenFreeDrinkPicker) onOpenFreeDrinkPicker();
                        }}
                        className="w-full py-1.5 px-3 rounded-xl text-xs font-semibold text-[#8C5332] bg-white hover:bg-amber-50 border border-amber-300 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                        <span>{isFreeDrinkClaimed ? '✨ Swap / Choose Different Free Drink (₱0.00)' : '✨ Pick Free Beverage from Menu (₱0.00)'}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="w-full bg-[#E5D7C7] h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-gradient-to-r from-[#8C5332] to-[#C29B63] h-full rounded-full transition-all duration-300"
                          style={{ width: `${Math.min(100, ((user?.stampsCount || 0) / 8) * 100)}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-[#7C6656]">
                        Collect {8 - (user?.stampsCount || 0)} more stamp{8 - (user?.stampsCount || 0) > 1 ? 's' : ''} to claim 1 Free Drink of your choice!
                      </p>
                    </div>
                  )}

                  {stampNotice && (
                    <p className="text-[10px] text-[#8C5332] font-semibold bg-white/70 p-1 rounded border border-amber-200">
                      {stampNotice}
                    </p>
                  )}
                </div>

                {/* Promo Code & Vouchers (In Scrollable Stream) */}
                <div className="rounded-2xl bg-white p-3.5 border border-[#DECDBE] space-y-2.5 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#3D2517]">
                      <Tag className="w-3.5 h-3.5 text-[#8C5332]" />
                      <span>Promo Code & Vouchers</span>
                    </div>
                    {promoCode && (
                      <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-md">
                        Code Active
                      </span>
                    )}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleApplyPromo();
                    }}
                    className="flex flex-wrap sm:flex-nowrap gap-2"
                  >
                    <div className="relative min-w-0 flex-1">
                      <Tag className="absolute left-3 top-3 w-3.5 h-3.5 text-[#8C5332]" />
                      <input
                        type="text"
                        placeholder="Promo code (e.g. WHITEHAVEN10)"
                        value={inputCode}
                        onChange={(e) => setInputCode(e.target.value)}
                        className="w-full min-h-[40px] rounded-xl border border-[#D8C7B6] bg-[#FAF7F2] pl-8 pr-3 py-2 text-xs uppercase font-medium text-[#2C1810] focus:outline-none focus:ring-1 focus:ring-[#8C5332]"
                      />
                    </div>
                    <button
                      type="submit"
                      className="min-h-[40px] rounded-xl bg-[#5D4037] px-4 py-2 text-xs font-bold text-white hover:bg-[#3D2517] transition-colors cursor-pointer shrink-0"
                    >
                      Apply
                    </button>
                  </form>

                  {promoMessage && (
                    <p
                      className={`text-xs font-medium ${
                        promoMessage.success ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {promoMessage.text}
                    </p>
                  )}

                  {promoCode && (
                    <div className="flex items-center justify-between rounded-lg bg-emerald-100/80 px-2.5 py-1 text-xs text-emerald-800">
                      <span>Applied: <strong>{promoCode}</strong></span>
                      <button
                        type="button"
                        onClick={() => {
                          removePromoCode();
                          setInputCode('');
                        }}
                        className="text-emerald-900 font-bold hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  )}

                  {/* Available Voucher Chips */}
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[#7C6656] mb-1">
                      Tap to apply voucher:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {AVAILABLE_VOUCHERS.map((v) => (
                        <button
                          key={v.code}
                          type="button"
                          onClick={() => handleApplyPromo(v.code)}
                          className={`text-[10px] px-2.5 py-1 rounded-lg border font-mono transition-all cursor-pointer ${
                            promoCode === v.code
                              ? 'bg-emerald-100 border-emerald-400 text-emerald-900 font-bold'
                              : 'bg-[#FAF7F2] border-[#D8C7B6] text-[#8C5332] hover:bg-white'
                          }`}
                        >
                          {v.code} ({v.discountDisplay})
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Sticky Compact Checkout Footer */}
          {items.length > 0 && (
            <div className="border-t border-[#DECDBE] bg-[#EFE7DD] px-4 py-3 sm:px-5 sm:py-3.5 shrink-0 shadow-lg space-y-2.5">
              {/* Price Breakdown */}
              <div className="space-y-1 text-xs">
                <div className="flex justify-between text-[#7C6656]">
                  <span>Subtotal ({items.reduce((sum, item) => sum + item.quantity, 0)} items)</span>
                  <span className="tabular-nums">₱{formatPrice(subtotal)}</span>
                </div>
                {orderType === 'delivery' && (
                  <div className="flex justify-between text-[#8C5332] font-semibold">
                    <span>🛵 Delivery Fee</span>
                    <span className="tabular-nums">₱{formatPrice(deliveryFee)}</span>
                  </div>
                )}
                {discount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Voucher ({promoCode})</span>
                    <span className="tabular-nums">-₱{formatPrice(discount)}</span>
                  </div>
                )}
                {loyaltyDiscount > 0 && (
                  <div className="flex justify-between text-[#8C5332] font-bold bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                    <span>🎁 8 Stamps Free Drink</span>
                    <span className="tabular-nums">-₱{formatPrice(loyaltyDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between items-baseline pt-1.5 border-t border-[#DECDBE]">
                  <span className="font-bold text-sm text-[#2C1810]">Total</span>
                  <span className="text-[#8C5332] text-xl font-black font-serif-cafe tabular-nums">₱{formatPrice(total)}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2">
                {!isAuthenticated && (
                  <div className="rounded-xl bg-amber-50 border border-amber-300/80 p-2 text-center text-xs text-[#6F4E37] flex items-center justify-center gap-1.5 shadow-xs">
                    <Lock className="w-3.5 h-3.5 text-[#8C5332] shrink-0" />
                    <span><strong>Account Required:</strong> Please log in to order</span>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleClearOrder}
                    className="rounded-full border border-[#D8C7B6] bg-white hover:bg-red-50 hover:border-red-300 hover:text-red-700 active:scale-[0.99] py-3 px-4 text-xs font-bold text-[#5D4037] transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                    <span>Cancel Order</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onProceedToCheckout();
                    }}
                    className="flex-1 rounded-full bg-[#3D2517] hover:bg-[#2C1810] active:scale-[0.99] py-3 px-4 text-xs sm:text-sm font-semibold text-[#FAF7F2] shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {!isAuthenticated ? (
                      <>
                        <Lock className="w-4 h-4 text-amber-300 shrink-0" />
                        <span>Log In to Order</span>
                      </>
                    ) : (
                      <>
                        <span>Proceed to Checkout</span>
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-end text-xs pt-0.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="text-[11px] font-bold text-[#5D4037] hover:text-[#2C1810] transition-colors py-0.5 flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Close Cart</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
