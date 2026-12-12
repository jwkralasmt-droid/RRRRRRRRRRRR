import {
  ShoppingBag,
  ClipboardList,
  User as UserIcon,
  UtensilsCrossed,
} from 'lucide-react';
import { BRAND_LOGO_DATA_URI } from '../data/menuData';
import { useStorefront } from '../context/StorefrontContext';

export type AppScreen = 'menu' | 'cart' | 'checkout' | 'orders' | 'profile' | 'admin';

interface HeaderProps {
  activeScreen: AppScreen;
  cartCount: number;
  isAuthenticated: boolean;
  onNavigate: (screen: AppScreen) => void;
  onOpenAuth: () => void;
}

export function Header({
  activeScreen,
  cartCount,
  isAuthenticated,
  onNavigate,
  onOpenAuth,
}: HeaderProps) {
  const { settings } = useStorefront();

  const navItems: Array<{ id: AppScreen; label: string }> = [
    { id: 'menu', label: 'القائمة' },
    { id: 'orders', label: 'طلباتي' },
    { id: 'profile', label: isAuthenticated ? 'حسابي' : 'تسجيل الدخول' },
  ];

  const hideMobileBottomNav = activeScreen === 'checkout' || activeScreen === 'admin';

  return (
    <>
      <header className="sticky top-0 z-30 pt-[var(--safe-top)] pl-[var(--safe-left)] pr-[var(--safe-right)] bg-white/95 dark:bg-[#1D1D20]/95 backdrop-blur-md border-b border-[#E8E5DF] dark:border-[#2E2E34]">
        <div className="max-w-6xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Title (single line) */}
          <button
            type="button"
            onClick={() => onNavigate('menu')}
            className="flex items-center gap-2.5 shrink-0 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F39200] rounded-lg"
          >
            <img
              src={BRAND_LOGO_DATA_URI}
              alt={settings.restaurantName}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-cover border border-[#E8E5DF] dark:border-[#2E2E34]"
            />
            <span className="text-base sm:text-lg font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF] whitespace-nowrap">
              {settings.restaurantName}
            </span>
          </button>

          {/* Zone 2: Clean single-line navigation links */}
          <nav className="hidden md:flex items-center gap-7" aria-label="التنقل الرئيسي">
            {navItems.map((item) => {
              const isActive =
                activeScreen === item.id ||
                (item.id === 'menu' && (activeScreen === 'cart' || activeScreen === 'checkout'));
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'profile' && !isAuthenticated) {
                      onOpenAuth();
                    } else {
                      onNavigate(item.id);
                    }
                  }}
                  className={`relative py-1 text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive
                      ? 'text-[#E31E24]'
                      : 'text-[#6E6D68] dark:text-[#A1A1AA] hover:text-[#1C1C1E] dark:hover:text-[#F5F3EF]'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span className="absolute bottom-0 inset-x-0 h-0.5 bg-[#E31E24] rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action (Cart) */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('cart')}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#E31E24] hover:bg-[#C8191F] text-white text-xs sm:text-sm font-extrabold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              aria-label={`عرض السلة (${cartCount})`}
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span>السلة</span>
              {cartCount > 0 && (
                <span className="font-mono-num bg-white/20 px-1.5 py-0.5 rounded-md text-xs">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Fixed Bottom Thumb-Zone Tab Bar (Edge-to-Edge Safe Area aware) */}
      {!hideMobileBottomNav && (
        <nav
          className="md:hidden fixed bottom-0 inset-x-0 z-30 pb-[var(--safe-bottom)] pl-[var(--safe-left)] pr-[var(--safe-right)] bg-white/95 dark:bg-[#1D1D20]/95 backdrop-blur-md border-t border-[#E8E5DF] dark:border-[#2E2E34]"
          aria-label="التنقل السفلي"
        >
          <div className="h-14 grid grid-cols-4 items-center px-1">
            <button
              type="button"
              onClick={() => onNavigate('menu')}
              className={`flex flex-col items-center justify-center h-full gap-0.5 cursor-pointer ${
                activeScreen === 'menu'
                  ? 'text-[#E31E24]'
                  : 'text-[#6E6D68] dark:text-[#A1A1AA]'
              }`}
            >
              <UtensilsCrossed className="w-5 h-5" />
              <span className="text-[11px] font-bold">القائمة</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('cart')}
              className={`relative flex flex-col items-center justify-center h-full gap-0.5 cursor-pointer ${
                activeScreen === 'cart'
                  ? 'text-[#E31E24]'
                  : 'text-[#6E6D68] dark:text-[#A1A1AA]'
              }`}
            >
              <div className="relative">
                <ShoppingBag className="w-5 h-5" />
                {cartCount > 0 && (
                  <span className="absolute -top-1.5 -left-2.5 bg-[#E31E24] text-white text-[10px] font-extrabold font-mono-num rounded-full min-w-[16px] h-4 px-1 flex items-center justify-center">
                    {cartCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-bold">السلة</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className={`flex flex-col items-center justify-center h-full gap-0.5 cursor-pointer ${
                activeScreen === 'orders'
                  ? 'text-[#E31E24]'
                  : 'text-[#6E6D68] dark:text-[#A1A1AA]'
              }`}
            >
              <ClipboardList className="w-5 h-5" />
              <span className="text-[11px] font-bold">طلباتي</span>
            </button>

            <button
              type="button"
              onClick={() => (isAuthenticated ? onNavigate('profile') : onOpenAuth())}
              className={`flex flex-col items-center justify-center h-full gap-0.5 cursor-pointer ${
                activeScreen === 'profile'
                  ? 'text-[#E31E24]'
                  : 'text-[#6E6D68] dark:text-[#A1A1AA]'
              }`}
            >
              <UserIcon className="w-5 h-5" />
              <span className="text-[11px] font-bold">{isAuthenticated ? 'حسابي' : 'الدخول'}</span>
            </button>
          </div>
        </nav>
      )}
    </>
  );
}
