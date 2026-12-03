import React from 'react';

export const OFFICIAL_CAFE_LOGO_URL = '/assets/aistudio/592746460_10215438614435820_8793960037591621354_n_b34158cb.jpg';

interface CafeLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'horizontal' | 'stacked' | 'badge' | 'icon-only';
  light?: boolean;
  noBorder?: boolean;
}

export const CafeLogo: React.FC<CafeLogoProps> = ({
  className = '',
  size = 'md',
  variant = 'horizontal',
  light = false,
  noBorder = false,
}) => {
  const textColor = light ? 'text-white' : 'text-[#2C1810]';
  const accentColor = light ? 'text-amber-200' : 'text-[#8C5332]';
  const borderColor = light ? 'border-white/30' : 'border-[#D8C7B6]';

  const iconSizes = {
    sm: 'w-8 h-8',
    md: 'w-9 h-9 sm:w-11 sm:h-11',
    lg: 'w-14 h-14 sm:w-16 sm:h-16',
    xl: 'w-20 h-20 sm:w-24 sm:h-24',
  };

  const stackedSizes = {
    sm: 'w-14 h-14 sm:w-16 sm:h-16',
    md: 'w-20 h-20 sm:w-24 sm:h-24',
    lg: 'w-28 h-28 sm:w-32 sm:h-32',
    xl: 'w-32 h-32 sm:w-40 sm:h-40',
  };

  const titleSizes = {
    sm: 'text-xs sm:text-sm',
    md: 'text-sm sm:text-lg md:text-xl',
    lg: 'text-xl sm:text-2xl',
    xl: 'text-2xl sm:text-3xl',
  };

  if (variant === 'badge' || variant === 'icon-only') {
    return (
      <div
        className={`inline-flex items-center justify-center rounded-2xl overflow-hidden border ${borderColor} bg-[#FAF7F2] shadow-sm p-0.5 ${iconSizes[size]} ${className}`}
      >
        <img
          src={OFFICIAL_CAFE_LOGO_URL}
          alt="White Haven Café"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover rounded-xl"
        />
      </div>
    );
  }

  if (variant === 'stacked') {
    return (
      <div className={`inline-flex flex-col items-center text-center ${className}`}>
        <div
          className={`relative overflow-hidden rounded-2xl border ${borderColor} bg-[#FAF7F2] p-1 shadow-md ${stackedSizes[size]}`}
        >
          <img
            src={OFFICIAL_CAFE_LOGO_URL}
            alt="White Haven Café Logo"
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain rounded-xl"
          />
        </div>
      </div>
    );
  }

  // Default: Horizontal lockup (used in Navbar & Footer)
  return (
    <div className={`inline-flex items-center gap-2 sm:gap-3 min-w-0 ${className}`}>
      <div
        className={`relative overflow-hidden rounded-xl ${
          noBorder ? '' : `border ${borderColor} bg-[#FAF7F2] p-0.5 shadow-sm`
        } shrink-0 ${iconSizes[size]}`}
      >
        <img
          src={OFFICIAL_CAFE_LOGO_URL}
          alt="White Haven Café Logo"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover rounded-lg"
        />
      </div>
      <div className="flex flex-col text-left min-w-0">
        <span
          className={`font-serif-cafe font-bold tracking-[0.11em] sm:tracking-[0.16em] uppercase leading-tight whitespace-nowrap ${titleSizes[size]} ${textColor}`}
        >
          WHITE HAVEN
        </span>
        <span
          className={`font-hand text-xs sm:text-base italic tracking-widest ${accentColor} -mt-0.5 leading-none`}
        >
          café
        </span>
      </div>
    </div>
  );
};

