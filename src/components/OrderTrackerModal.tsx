import React from 'react';
import { Order } from '../types/cafe';
import { formatPrice } from '../utils/formatPrice';
import { X, CheckCircle2, Clock, Coffee, Printer, Store, ShoppingBag, Award, Gift, Check, Bike, MapPin } from 'lucide-react';

interface OrderTrackerModalProps {
  order: Order | null;
  isOpen: boolean;
  onClose: () => void;
  onOrderAgain: () => void;
}

export const OrderTrackerModal: React.FC<OrderTrackerModalProps> = ({
  order,
  isOpen,
  onClose,
  onOrderAgain,
}) => {
  if (!isOpen || !order) return null;

  const steps = [
    { key: 'received', title: 'Order Received', desc: 'Queued in the cafe kitchen' },
    {
      key: 'preparing',
      title: order.orderType === 'delivery' ? 'Brewing & Packing' : 'Brewing & Crafting',
      desc: order.orderType === 'delivery' ? 'Handcrafted & securely packed with cup carriers' : 'Barista is handcrafting your drinks',
    },
    {
      key: 'ready',
      title:
        order.orderType === 'delivery'
          ? 'Out for Delivery'
          : order.orderType === 'pickup'
          ? 'Ready for Pick-up'
          : 'Serving to Table',
      desc:
        order.orderType === 'delivery'
          ? `Rider is on the way to ${order.deliveryDetails?.street || 'your address'}`
          : order.orderType === 'pickup'
          ? 'Available at the pick-up counter'
          : `Barista is heading to ${order.tableNumber || 'your table'}`,
    },
    {
      key: 'completed',
      title: order.orderType === 'delivery' ? 'Delivered & Enjoy!' : 'Order Completed',
      desc: order.orderType === 'delivery' ? 'Delivered to your doorstep. Enjoy!' : 'Served & ready to enjoy!',
    },
  ];

  const getStepIndex = (status: Order['status']) => {
    switch (status) {
      case 'received': return 0;
      case 'preparing': return 1;
      case 'ready': return 2;
      case 'completed': return 3;
      default: return 0;
    }
  };

  const currentStep = getStepIndex(order.status);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm">
      <div className="relative w-full max-w-lg flex flex-col max-h-[92dvh] rounded-t-3xl sm:rounded-3xl bg-[#FAF7F2] shadow-2xl border border-[#D8C7B6] overflow-hidden">
        {/* Header */}
        <div className="bg-[#3D2517] text-[#FAF7F2] p-5 sm:p-6 text-center relative shrink-0">
          <button
            onClick={onClose}
            className="absolute top-3.5 right-3.5 sm:top-4 sm:right-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="mx-auto flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-full bg-[#8C5332] text-white shadow-inner mb-2 animate-bounce">
            <Coffee className="w-6 h-6 sm:w-7 sm:h-7" />
          </div>

          <span className="inline-block rounded-full bg-[#8C5332]/60 px-3 py-1 text-xs font-bold tracking-widest uppercase text-amber-200 mb-1">
            Order {order.orderNumber}
          </span>
          <h2 className="font-serif-cafe text-xl sm:text-2xl font-bold tracking-tight">
            Thank You, {order.customerName}!
          </h2>
          <p className="text-xs text-[#E8DCCF]/90 mt-1">
            Your White Haven order has been successfully placed.
          </p>
        </div>

        {/* Scrollable Body: Stepper + Order Details */}
        <div className="flex-1 overflow-y-auto">
        {/* Live Status Progress Stepper */}
        <div className="p-4 sm:p-6 bg-[#F5ECE2] border-b border-[#DECDBE]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#5D4037] block">
                Live Order Tracker • Stage {currentStep + 1} of 4
              </span>
              <span className="text-[11px] text-[#7C6656]">
                {order.status === 'received' && 'Step 1/4: Order received and placed in kitchen queue'}
                {order.status === 'preparing' && (order.orderType === 'delivery' ? 'Step 2/4: Barista is crafting drinks & packing securely with cup carriers' : 'Step 2/4: Barista is brewing espresso & blending drinks')}
                {order.status === 'ready' && (order.orderType === 'delivery' ? 'Step 3/4: Rider is en route to your doorstep' : 'Step 3/4: Freshly prepared & ready for collection/table')}
                {order.status === 'completed' && (order.orderType === 'delivery' ? 'Step 4/4: Successfully delivered to your location!' : 'Step 4/4: Successfully completed & served!')}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold shadow-xs ${
                  order.status === 'completed'
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    : order.status === 'ready'
                    ? 'bg-amber-100 text-amber-900 border border-amber-300 animate-pulse'
                    : 'bg-[#FAF7F2] text-[#8C5332] border border-[#DECDBE]'
                }`}
              >
                {order.status !== 'completed' ? (
                  <Clock className="w-3.5 h-3.5 animate-spin text-[#8C5332]" />
                ) : (
                  <Award className="w-3.5 h-3.5 text-emerald-600" />
                )}
                <span className="capitalize">{order.status}</span>
              </span>
            </div>
          </div>

          {/* Live Kitchen Progress Tracker */}
          <div className="mb-4 bg-white/70 rounded-2xl p-2.5 border border-[#DECDBE]/80 shadow-xs">
            <div className="flex items-center justify-between text-[11px] font-medium text-[#7C6656] mb-1.5">
              <span className="flex items-center gap-1.5">
                <span className={`inline-block w-2 h-2 rounded-full ${order.status === 'completed' ? 'bg-emerald-500' : 'bg-[#8C5332] animate-ping'}`} />
                <span className="font-semibold text-[#3D2517]">
                  {order.status === 'completed' ? (order.orderType === 'delivery' ? 'Delivered' : 'Order Completed') : 'Live Kitchen Sync'}
                </span>
              </span>
              <span className="text-[10px] text-[#8C5332] font-semibold">
                {order.status === 'received' && 'Waiting for barista acceptance...'}
                {order.status === 'preparing' && (order.orderType === 'delivery' ? 'Barista is brewing & packing...' : 'Barista is crafting your order...')}
                {order.status === 'ready' && (order.orderType === 'delivery' ? 'Rider is en route...' : 'Ready at counter / table...')}
                {order.status === 'completed' && 'All 4 stages completed'}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-[#E5D7C7] overflow-hidden">
              <div
                className="h-full transition-all duration-700 ease-out rounded-full"
                style={{
                  width:
                    order.status === 'received'
                      ? '25%'
                      : order.status === 'preparing'
                      ? '50%'
                      : order.status === 'ready'
                      ? '75%'
                      : '100%',
                  backgroundColor: order.status === 'completed' ? '#059669' : '#8C5332',
                }}
              />
            </div>
          </div>

          {/* If completed, show celebratory message */}
          {order.status === 'completed' && (
            <div className="mb-4 p-3 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-2.5 text-xs text-emerald-900">
              <div className="h-8 w-8 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                <Check className="w-4 h-4 stroke-[3]" />
              </div>
              <div>
                <p className="font-bold">
                  {order.orderType === 'delivery' ? 'Order Delivered to Doorstep!' : 'Order Fulfilled & Complete!'}
                </p>
                <p className="text-[11px] text-emerald-700">
                  {order.orderType === 'delivery'
                    ? 'Your White Haven order has arrived. Enjoy your specialty drinks!'
                    : 'Thank you for dining with White Haven Café Novaliches. Have a wonderful day!'}
                </p>
              </div>
            </div>
          )}

          <div className="space-y-4">
            {steps.map((step, idx) => {
              const isPast = idx < currentStep;
              const isCurrent = idx === currentStep;
              const isCompletedAll = order.status === 'completed';
              return (
                <div key={step.key} className="flex items-start gap-3 relative">
                  {idx < steps.length - 1 && (
                    <div
                      className={`absolute left-3.5 top-7 bottom-0 w-0.5 -ml-[1px] transition-colors ${
                        idx < currentStep ? 'bg-[#8C5332]' : 'bg-[#D8C7B6]'
                      }`}
                    />
                  )}
                  <div
                    className={`flex h-7 w-7 items-center justify-center rounded-full z-10 transition-all ${
                      isPast || (isCurrent && isCompletedAll)
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : isCurrent
                        ? 'bg-[#3D2517] text-white ring-4 ring-[#8C5332]/30 scale-105'
                        : 'bg-[#D8C7B6] text-white'
                    }`}
                  >
                    {isPast || (isCurrent && isCompletedAll) ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <span className="text-xs font-bold">{idx + 1}</span>
                    )}
                  </div>
                  <div>
                    <h4
                      className={`text-xs font-bold ${
                        isCurrent
                          ? 'text-[#2C1810] text-sm font-black'
                          : isPast
                          ? 'text-[#5D4037]'
                          : 'text-[#9E8B7A]'
                      }`}
                    >
                      {step.title}
                    </h4>
                    <p className="text-[11px] text-[#7C6656]">{step.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Order Details & Summary Receipt */}
        <div className="p-4 sm:p-6 space-y-4">
          {/* Order Info Chips */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-white p-3 border border-[#DECDBE]">
              <span className="text-[#7C6656] block text-[10px] uppercase font-semibold">
                Fulfillment Type
              </span>
              <div className="flex items-center gap-1.5 font-bold text-[#2C1810] mt-0.5">
                {order.orderType === 'delivery' ? (
                  <>
                    <Bike className="w-4 h-4 text-[#8C5332]" />
                    <span>Doorstep Delivery (30-45m)</span>
                  </>
                ) : order.orderType === 'pickup' ? (
                  <>
                    <ShoppingBag className="w-4 h-4 text-[#8C5332]" />
                    <span>Pick-up ({order.pickupTime?.split(' ')[0] || 'ASAP'})</span>
                  </>
                ) : (
                  <>
                    <Store className="w-4 h-4 text-[#8C5332]" />
                    <span>In-Store ({order.tableNumber})</span>
                  </>
                )}
              </div>
            </div>

            <div className="rounded-xl bg-white p-3 border border-[#DECDBE]">
              <span className="text-[#7C6656] block text-[10px] uppercase font-semibold">
                Payment Method
              </span>
              <div className="font-bold text-[#2C1810] mt-0.5 uppercase">
                {order.paymentMethod} •{' '}
                <span className="text-emerald-700">
                  {order.paymentMethod === 'cash' ? 'Cash on Hand' : 'Confirmed'}
                </span>
              </div>
            </div>
          </div>

          {/* Delivery Destination Address Box */}
          {order.orderType === 'delivery' && order.deliveryDetails && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50/80 p-3.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-bold text-[#8C5332]">
                  <MapPin className="w-4 h-4 text-[#8C5332]" />
                  <span>Delivery Destination</span>
                </span>
                <span className="text-[10px] font-bold text-amber-900 bg-amber-200/80 px-2 py-0.5 rounded-full">
                  White Haven Express
                </span>
              </div>
              <p className="font-bold text-[#2C1810] pl-5 leading-snug">
                {order.deliveryDetails.formattedAddress}
              </p>
              {order.deliveryDetails.landmark && (
                <p className="text-[11px] text-[#5D4037] pl-5">
                  <strong>Landmark:</strong> {order.deliveryDetails.landmark}
                </p>
              )}
              {order.deliveryDetails.riderNotes && (
                <p className="text-[11px] text-[#8C5332] pl-5 italic font-medium">
                  <strong>Rider Notes:</strong> &ldquo;{order.deliveryDetails.riderNotes}&rdquo;
                </p>
              )}
            </div>
          )}

          {/* Loyalty Reward Badge */}
          {order.claimedFreeDrink && (
            <div className="rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-300 p-3 flex items-center gap-2.5 text-xs text-[#8C5332] font-bold">
              <div className="h-7 w-7 rounded-full bg-[#8C5332] text-amber-200 flex items-center justify-center shrink-0">
                <Gift className="w-4 h-4 text-amber-200" />
              </div>
              <div>
                <span>Loyalty Reward Applied: 1 Free Drink Claimed!</span>
                <p className="text-[10px] text-[#7C6656] font-normal">
                  8 stamps successfully redeemed for your handcrafted beverage.
                </p>
              </div>
            </div>
          )}

          {/* Receipt Items */}
          <div className="rounded-2xl border border-[#DECDBE] bg-white p-4">
            <div className="text-xs font-bold text-[#5D4037] uppercase tracking-wider mb-3 flex items-center justify-between">
              <span>Your Coffee Order</span>
              <span className="text-[11px] text-[#8C5332] font-semibold">{order.items.length} items</span>
            </div>
            <div className="space-y-3 divide-y divide-[#F5ECE2]">
              {order.items.map((item) => (
                <div key={item.cartItemId} className="pt-3 first:pt-0 flex items-start sm:items-center gap-3.5">
                  {/* Generous Coffee View */}
                  <div className="relative shrink-0">
                    <img
                      src={item.menuItem.image}
                      alt={item.menuItem.name}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = '/assets/menu/spanish_latte.jpg';
                      }}
                      className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover shrink-0 border-2 border-[#D8C7B6] shadow-2xs bg-[#FAF7F2]"
                    />
                    <span className="absolute -bottom-1 -right-1 bg-[#3D2517] text-amber-200 border border-[#C29B63]/60 text-[10px] font-bold px-1.5 py-0.2 rounded-full shadow-xs">
                      {item.quantity}x
                    </span>
                  </div>

                  {/* Coffee Details */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-serif-cafe font-bold text-sm sm:text-base text-[#2C1810]">
                        {item.menuItem.name}
                      </h4>
                      <span className="text-sm font-black text-[#8C5332] shrink-0 tabular-nums">₱{formatPrice(item.totalPrice)}</span>
                    </div>

                    {/* Customization Chips */}
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      <span className="bg-[#FAF7F2] border border-[#DECDBE] text-[#5D4037] text-[10px] font-medium px-2 py-0.5 rounded-md">
                        {item.customization?.temperature === 'Hot' ? '☕ Hot' : '🧊 Iced'}
                      </span>
                      <span className="bg-[#FAF7F2] border border-[#DECDBE] text-[#5D4037] text-[10px] font-medium px-2 py-0.5 rounded-md">
                        {item.customization?.size ? item.customization.size.split(' ')[0] : '16oz'}
                      </span>
                      {item.customization?.sweetness && (
                        <span className="bg-[#FAF7F2] border border-[#DECDBE] text-[#5D4037] text-[10px] font-medium px-2 py-0.5 rounded-md">
                          {item.customization.sweetness} Sugar
                        </span>
                      )}
                      {item.customization?.milkType && item.customization.milkType !== 'Whole Milk' && (
                        <span className="bg-[#FAF7F2] border border-[#DECDBE] text-[#5D4037] text-[10px] font-medium px-2 py-0.5 rounded-md">
                          {item.customization.milkType.split(' ')[0]}
                        </span>
                      )}
                      {item.customization?.addOns && item.customization.addOns.length > 0 && (
                        <span className="bg-amber-100/70 border border-amber-300 text-[#8C5332] text-[10px] font-semibold px-2 py-0.5 rounded-md">
                          +{item.customization.addOns.map((a) => a.split(' (')[0]).join(', ')}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-3 border-t border-[#DECDBE] pt-2 space-y-1 text-xs">
              <div className="flex justify-between text-[#7C6656]">
                <span>Subtotal</span>
                <span className="tabular-nums">₱{formatPrice(order.subtotal)}</span>
              </div>
              {order.orderType === 'delivery' && (
                <div className="flex justify-between text-[#8C5332] font-semibold">
                  <span className="flex items-center gap-1">
                    <Bike className="w-3.5 h-3.5" />
                    <span>Doorstep Delivery Fee</span>
                  </span>
                  <span className="tabular-nums">₱{formatPrice(order.deliveryFee ?? 49)}</span>
                </div>
              )}
              {order.discount > 0 && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>Voucher Discount</span>
                  <span className="tabular-nums">-₱{formatPrice(order.discount)}</span>
                </div>
              )}
              {order.loyaltyDiscount && order.loyaltyDiscount > 0 ? (
                <div className="flex justify-between text-[#8C5332] font-bold bg-amber-50 px-2 py-1 rounded border border-amber-200">
                  <span className="flex items-center gap-1">
                    <Gift className="w-3.5 h-3.5 text-amber-600" />
                    <span>8 Stamps Reward: 1 Free Drink</span>
                  </span>
                  <span className="tabular-nums">-₱{formatPrice(order.loyaltyDiscount)}</span>
                </div>
              ) : null}
              <div className="flex justify-between text-sm font-bold text-[#2C1810] pt-1 border-t border-[#DECDBE]">
                <span>Total Paid</span>
                <span className="text-[#8C5332] text-base tabular-nums">₱{formatPrice(order.total)}</span>
              </div>
            </div>
          </div>


          <div className="text-center text-[11px] text-[#7C6656]">
            📍 White Haven Café • 22 Midway St., Foresthill Subd., Novaliches, Quezon City
          </div>
        </div>
        </div>

        {/* Modal Bottom Buttons */}
        <div className="p-4 bg-[#EFE7DD] border-t border-[#DECDBE] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[40px] flex items-center gap-1.5 rounded-full border border-[#D8C7B6] bg-white px-3.5 py-2 text-xs font-semibold text-[#5D4037] hover:bg-[#FAF7F2] transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] flex items-center gap-1.5 rounded-full border border-[#D8C7B6] bg-white px-4 py-2 text-xs font-bold text-[#5D4037] hover:bg-[#FAF7F2] hover:text-[#3D2517] transition-all cursor-pointer shadow-xs active:scale-95"
            >
              <X className="w-3.5 h-3.5" />
              <span>Close</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOrderAgain();
            }}
            className="flex-1 min-w-[140px] min-h-[40px] rounded-full bg-[#3D2517] hover:bg-[#2C1810] py-2 px-4 text-xs font-bold text-[#FAF7F2] shadow transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
          >
            <Coffee className="w-3.5 h-3.5 text-amber-300" />
            <span>Order Another</span>
          </button>
        </div>
      </div>
    </div>
  );
};
