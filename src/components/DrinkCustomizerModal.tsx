import React, { useState, useEffect } from 'react';
import { MenuItem, Customization } from '../types/cafe';
import { useCart } from '../context/CartContext';
import { formatPrice } from '../utils/formatPrice';
import { X, Plus, Minus, Flame, Check, Sparkles, Utensils, Coffee } from 'lucide-react';

interface DrinkCustomizerModalProps {
  item: MenuItem | null;
  isOpen: boolean;
  onClose: () => void;
}

const SWEETNESS_OPTIONS: Customization['sweetness'][] = ['0%', '25%', '50%', '75%', '100%'];
const ICE_OPTIONS: Customization['iceLevel'][] = ['No Ice', 'Less Ice', 'Regular Ice', 'Extra Ice'];
const MILK_OPTIONS: Customization['milkType'][] = [
  'Whole Milk',
  'Oat Milk (+₱30)',
  'Almond Milk (+₱30)',
  'Soy Milk (+₱20)',
];

// Official White Haven Cafe Add-ons from Menu Board
const DRINK_ADDONS = [
  { label: 'Nata (+₱25)', price: 25 },
  { label: 'Coffee Jelly (+₱30)', price: 30 },
  { label: 'Espresso Shot (+₱65)', price: 65 },
  { label: 'Whipped Cream (+₱30)', price: 30 },
  { label: 'Rock Salt Cheese Foam (+₱30)', price: 30 },
  { label: 'Creamcheese (+₱30)', price: 30 },
];

const FOOD_ADDONS = [
  { label: 'Fried Egg (+₱25)', price: 25 },
  { label: 'Toast Bread (+₱15)', price: 15 },
  { label: 'Cheese Sauce (+₱25)', price: 25 },
];

export const DrinkCustomizerModal: React.FC<DrinkCustomizerModalProps> = ({
  item,
  isOpen,
  onClose,
}) => {
  const { addToCart } = useCart();

  const isFood = item?.category === 'Rice Meals & Sandwich' || item?.category === 'Pasta & Snacks';
  const isBlended = item?.category === 'Blended Frappes';
  const isSodaOrSlushie = item?.category === 'Soda & Slushies';

  const [quantity, setQuantity] = useState(1);
  const [temperature, setTemperature] = useState<'Iced' | 'Hot'>('Iced');
  const [size, setSize] = useState<
    'Small (12oz)' | 'Medium (16oz) (+₱15)' | 'Large (22oz) (+₱25)'
  >('Small (12oz)');
  const [sweetness, setSweetness] = useState<Customization['sweetness']>('50%');
  const [iceLevel, setIceLevel] = useState<Customization['iceLevel']>('Regular Ice');
  const [milkType, setMilkType] = useState<Customization['milkType']>('Whole Milk');
  const [selectedAddOns, setSelectedAddOns] = useState<string[]>([]);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (isOpen && item) {
      setQuantity(1);
      setTemperature('Iced');
      setSize('Small (12oz)');
      setSweetness('50%');
      setIceLevel('Regular Ice');
      setMilkType('Whole Milk');
      setSelectedAddOns([]);
      setNotes('');
    }
  }, [isOpen, item]);

  if (!isOpen || !item) return null;

  // Calculate live item unit price
  let unitPrice = item.price;
  if (!isFood) {
    if (size.includes('+₱15')) unitPrice += 15;
    else if (size.includes('+₱25')) unitPrice += 25;
  }
  if (!isFood && milkType.includes('+₱30')) unitPrice += 30;
  if (!isFood && milkType.includes('+₱20')) unitPrice += 20;

  selectedAddOns.forEach(addonLabel => {
    const match = addonLabel.match(/\+₱(\d+)/);
    if (match) {
      unitPrice += parseInt(match[1], 10);
    }
  });

  const totalPrice = unitPrice * quantity;

  const toggleAddon = (addonLabel: string) => {
    setSelectedAddOns(prev =>
      prev.includes(addonLabel)
        ? prev.filter(a => a !== addonLabel)
        : [...prev, addonLabel]
    );
  };

  const handleAddToCart = () => {
    const customization: Customization = {
      temperature: isFood ? 'Hot' : temperature,
      size: isFood ? 'Small (12oz)' : size,
      sweetness: isFood ? '100%' : sweetness,
      iceLevel: isFood || temperature === 'Hot' ? 'No Ice' : iceLevel,
      milkType: isFood ? 'Whole Milk' : milkType,
      addOns: selectedAddOns,
      notes: notes.trim(),
    };
    addToCart(item, customization, quantity);
    onClose();
    // reset form
    setQuantity(1);
    setSelectedAddOns([]);
    setNotes('');
  };

  const availableAddonsList = isFood ? FOOD_ADDONS : DRINK_ADDONS;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-xl flex flex-col max-h-[92dvh] rounded-t-3xl sm:rounded-3xl bg-[#FAF7F2] shadow-2xl border border-[#DECDBE] overflow-hidden">
        {/* Top Header with Image & Title */}
        <div className="relative h-44 sm:h-56 w-full bg-[#E8DCCF] overflow-hidden shrink-0">
          <img
            src={item.image}
            alt={item.name}
            referrerPolicy="no-referrer"
            onError={(e) => {
              (e.target as HTMLImageElement).src = '/assets/menu/spanish_latte.jpg';
            }}
            className="w-full h-full object-cover object-center brightness-95"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
          
          <button
            onClick={onClose}
            className="absolute top-3.5 right-3.5 sm:top-4 sm:right-4 rounded-full bg-black/50 p-2 text-white hover:bg-black/75 transition-colors backdrop-blur-md cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="absolute bottom-3 sm:bottom-4 left-4 sm:left-6 right-4 sm:right-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-amber-400 text-[#2C1810]">
                {item.category}
              </span>
              {item.isBestSeller && (
                <span className="flex items-center gap-1 rounded-full bg-amber-600/90 px-2.5 py-0.5 text-xs font-semibold text-white">
                  <Flame className="w-3 h-3 text-amber-200" /> Best Seller
                </span>
              )}
            </div>
            <h2 className="mt-1 font-serif-cafe text-xl sm:text-2xl font-bold tracking-tight text-white">
              {item.name}
            </h2>
            <p className="mt-0.5 text-xs text-white/90 line-clamp-2">
              {item.description}
            </p>
          </div>
        </div>

        {/* Scrollable Customization Controls */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {!isFood ? (
            <>
              {/* 1. Temperature: Hot or Iced (Only if not Blended and not Soda/Slushie) */}
              {!isBlended && !isSodaOrSlushie && (
                <div>
                  <label className="text-xs font-bold tracking-wider uppercase text-[#5D4037] flex items-center gap-1.5">
                    <Coffee className="w-3.5 h-3.5 text-[#8C5332]" />
                    <span>1. Temperature</span>
                  </label>
                  <div className="mt-2 grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setTemperature('Iced')}
                      className={`flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition-all border cursor-pointer ${
                        temperature === 'Iced'
                          ? 'bg-[#3D2517] text-white border-[#3D2517] shadow-sm'
                          : 'bg-[#EFE8DF] text-[#4A2E1B] border-[#D8C7B6] hover:bg-[#E5DBCF]'
                      }`}
                    >
                      <span>🧊 Iced</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTemperature('Hot')}
                      className={`flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition-all border cursor-pointer ${
                        temperature === 'Hot'
                          ? 'bg-[#3D2517] text-white border-[#3D2517] shadow-sm'
                          : 'bg-[#EFE8DF] text-[#4A2E1B] border-[#D8C7B6] hover:bg-[#E5DBCF]'
                      }`}
                    >
                      <span>☕ Hot</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 2. Cup Size (Small, Medium, Large) */}
              <div>
                <label className="text-xs font-bold tracking-wider uppercase text-[#5D4037]">
                  Cup Size
                </label>
                <div className="mt-2 grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSize('Small (12oz)')}
                    className={`flex flex-col items-center justify-center rounded-xl py-2.5 px-2 border transition-all cursor-pointer ${
                      size === 'Small (12oz)'
                        ? 'bg-[#3D2517] text-white border-[#3D2517]'
                        : 'bg-[#EFE8DF] text-[#4A2E1B] border-[#D8C7B6] hover:bg-[#E5DBCF]'
                    }`}
                  >
                    <span className="text-sm font-semibold">Small</span>
                    <span className="text-[11px] opacity-75">12oz • Base</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSize('Medium (16oz) (+₱15)')}
                    className={`flex flex-col items-center justify-center rounded-xl py-2.5 px-2 border transition-all cursor-pointer ${
                      size === 'Medium (16oz) (+₱15)'
                        ? 'bg-[#3D2517] text-white border-[#3D2517]'
                        : 'bg-[#EFE8DF] text-[#4A2E1B] border-[#D8C7B6] hover:bg-[#E5DBCF]'
                    }`}
                  >
                    <span className="text-sm font-semibold">Medium</span>
                    <span
                      className={`text-[11px] font-bold ${
                        size === 'Medium (16oz) (+₱15)' ? 'text-amber-300' : 'text-[#8C5332]'
                      }`}
                    >
                      16oz • +₱{formatPrice(15)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSize('Large (22oz) (+₱25)')}
                    className={`flex flex-col items-center justify-center rounded-xl py-2.5 px-2 border transition-all cursor-pointer ${
                      size === 'Large (22oz) (+₱25)'
                        ? 'bg-[#3D2517] text-white border-[#3D2517]'
                        : 'bg-[#EFE8DF] text-[#4A2E1B] border-[#D8C7B6] hover:bg-[#E5DBCF]'
                    }`}
                  >
                    <span className="text-sm font-semibold">Large</span>
                    <span
                      className={`text-[11px] font-bold ${
                        size === 'Large (22oz) (+₱25)' ? 'text-amber-300' : 'text-[#8C5332]'
                      }`}
                    >
                      22oz • +₱{formatPrice(25)}
                    </span>
                  </button>
                </div>
              </div>

              {/* 3. Sugar / Sweetness Level */}
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold tracking-wider uppercase text-[#5D4037]">
                    Sweetness Level
                  </label>
                  <span className="text-xs font-bold text-[#8C5332]">{sweetness}</span>
                </div>
                <div className="mt-2 grid grid-cols-5 gap-1.5">
                  {SWEETNESS_OPTIONS.map(opt => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setSweetness(opt)}
                      className={`rounded-lg py-2 text-xs font-semibold transition-all border cursor-pointer ${
                        sweetness === opt
                          ? 'bg-[#8C5332] text-white border-[#8C5332]'
                          : 'bg-[#EFE8DF] text-[#4A2E1B] border-[#D8C7B6] hover:bg-[#E5DBCF]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {/* 4. Ice Level (if iced and not slushie/blended) */}
              {!isSodaOrSlushie && !isBlended && temperature === 'Iced' && (
                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold tracking-wider uppercase text-[#5D4037]">
                      Ice Level
                    </label>
                    <span className="text-xs font-bold text-[#8C5332]">{iceLevel}</span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {ICE_OPTIONS.map(opt => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setIceLevel(opt)}
                        className={`rounded-lg py-2 px-2 text-xs font-semibold transition-all border cursor-pointer ${
                          iceLevel === opt
                            ? 'bg-[#8C5332] text-white border-[#8C5332]'
                            : 'bg-[#EFE8DF] text-[#4A2E1B] border-[#D8C7B6] hover:bg-[#E5DBCF]'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 5. Milk Selection (Coffee & Non-coffee) */}
              {(item.category === 'Coffee' || item.category === 'Non-Coffee') && (
                <div>
                  <label className="text-xs font-bold tracking-wider uppercase text-[#5D4037]">
                    Choice of Milk
                  </label>
                  <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {MILK_OPTIONS.map(opt => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setMilkType(opt)}
                        className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-semibold transition-all border text-left cursor-pointer ${
                          milkType === opt
                            ? 'bg-[#3D2517] text-white border-[#3D2517]'
                            : 'bg-[#EFE8DF] text-[#4A2E1B] border-[#D8C7B6] hover:bg-[#E5DBCF]'
                        }`}
                      >
                        <span>{opt.split(' (')[0]}</span>
                        {opt.includes('+') && (
                          <span className="text-[11px] opacity-80">
                            +₱{formatPrice(opt.match(/\+₱(\d+)/)?.[1] || 0)}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            /* Food Specific Info */
            <div className="rounded-2xl bg-[#F4ECE3] p-4 border border-[#DECDBE] flex items-center gap-3">
              <Utensils className="w-5 h-5 text-[#8C5332] shrink-0" />
              <p className="text-xs text-[#5D4037]">
                Freshly cooked to order with premium ingredients and authentic White Haven recipe.
              </p>
            </div>
          )}

          {/* Add-ons List from Official Menu */}
          <div>
            <label className="text-xs font-bold tracking-wider uppercase text-[#5D4037] flex items-center justify-between">
              <span>{isFood ? 'Extra Add-ons / Sides' : 'Drink Add-ons (Optional)'}</span>
              <span className="text-[10px] text-[#7C6656] font-normal">Official Cafe Add-ons</span>
            </label>
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {availableAddonsList.map(addon => {
                const isChecked = selectedAddOns.includes(addon.label);
                return (
                  <button
                    key={addon.label}
                    type="button"
                    onClick={() => toggleAddon(addon.label)}
                    className={`flex items-center justify-between rounded-xl p-3 text-xs font-semibold transition-all border cursor-pointer ${
                      isChecked
                        ? 'bg-[#FAF0E6] text-[#3D2517] border-[#8C5332] ring-1 ring-[#8C5332]'
                        : 'bg-[#EFE8DF] text-[#4A2E1B] border-[#D8C7B6] hover:bg-[#E5DBCF]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`flex h-4 w-4 items-center justify-center rounded border ${
                          isChecked
                            ? 'bg-[#8C5332] border-[#8C5332] text-white'
                            : 'border-[#9E8B7A] bg-white'
                        }`}
                      >
                        {isChecked && <Check className="h-3 w-3" />}
                      </div>
                      <span>{addon.label.split(' (+')[0]}</span>
                    </div>
                    <span className="text-[#8C5332] font-bold">+₱{formatPrice(addon.price)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Special Instructions Note */}
          <div>
            <label className="text-xs font-bold tracking-wider uppercase text-[#5D4037]">
              Special Instructions
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={isFood ? "e.g. Extra toasted, sauce on the side, egg well done..." : "e.g. Please make extra hot, or pack milk separately..."}
              className="mt-1.5 w-full rounded-xl border border-[#D8C7B6] bg-white p-3 text-xs text-[#2C1810] placeholder-[#A8988B] focus:border-[#8C5332] focus:outline-none focus:ring-1 focus:ring-[#8C5332]"
            />
          </div>
        </div>

        {/* Footer with Quantity & Add to Cart button */}
        <div className="border-t border-[#DECDBE] bg-[#EFE8DF] px-4 sm:px-6 py-3 sm:py-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-full bg-white border border-[#D8C7B6] p-1 shadow-sm">
              <button
                type="button"
                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                disabled={quantity <= 1}
                className="h-9 w-9 sm:h-8 sm:w-8 rounded-full flex items-center justify-center text-[#5D4037] hover:bg-[#FAF7F2] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-8 sm:w-9 text-center text-sm font-bold text-[#2C1810] tabular-nums">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                disabled={quantity >= 10}
                className="h-9 w-9 sm:h-8 sm:w-8 rounded-full flex items-center justify-center text-[#5D4037] hover:bg-[#FAF7F2] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            {quantity >= 10 && (
              <span className="text-[10px] font-bold text-[#8C5332] bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full">
                Max 10
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2.5 rounded-full border border-[#D8C7B6] bg-white hover:bg-[#FAF7F2] text-xs font-bold text-[#5D4037] transition cursor-pointer flex items-center justify-center gap-1 active:scale-95 shadow-xs"
            title="Close without adding"
          >
            <X className="w-3.5 h-3.5" />
            <span>Close</span>
          </button>

          <button
            type="button"
            onClick={handleAddToCart}
            className="flex-1 min-w-[160px] min-h-[44px] rounded-full bg-[#3D2517] hover:bg-[#2C1810] active:scale-[0.99] py-3 px-5 sm:px-6 text-sm font-semibold text-[#FAF7F2] shadow-lg transition-all flex items-center justify-between gap-2 cursor-pointer"
          >
            <span>Add to Order</span>
            <span className="font-bold text-amber-200 tabular-nums">₱{formatPrice(totalPrice)}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
