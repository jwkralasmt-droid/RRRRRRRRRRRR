import { useMemo } from 'react';
import { Megaphone, Minus, Plus, Search, Store, X } from 'lucide-react';
import {
  formatYER,
  normalizeArabic,
  type MenuItem,
  type PromoBanner,
} from '../data/menuData';
import { useStorefront } from '../context/StorefrontContext';
import { PromoCarousel } from './PromoCarousel';
import { PWAInstallButton } from './PWAInstallButton';

interface MenuSectionProps {
  selectedCategory: number;
  searchQuery: string;
  cart: Record<string, number>;
  highlightedItem: string | null;
  onSelectCategory: (index: number) => void;
  onSearchChange: (q: string) => void;
  onUpdateQty: (itemName: string, delta: number) => void;
  onSelectPromo: (promo: PromoBanner) => void;
}

export function MenuSection({
  selectedCategory,
  searchQuery,
  cart,
  highlightedItem,
  onSelectCategory,
  onSearchChange,
  onUpdateQty,
  onSelectPromo,
}: MenuSectionProps) {
  const { categories, allItems, promos, settings } = useStorefront();
  const normalizedQuery = normalizeArabic(searchQuery);

  const safeCategoryIdx =
    selectedCategory >= 0 && selectedCategory < categories.length ? selectedCategory : 0;

  const promoImageByItem = useMemo(
    () =>
      Object.fromEntries(
        promos.filter((p) => p.image).map((p) => [p.itemName, p.image])
      ),
    [promos]
  );

  const availableItems = useMemo(
    () => allItems.filter((item) => item.available !== false),
    [allItems]
  );

  const displayedItems: MenuItem[] = useMemo(() => {
    if (!normalizedQuery) {
      return (categories[safeCategoryIdx]?.items ?? []).filter(
        (item) => item.available !== false
      );
    }
    const tokens = normalizedQuery.split(' ').filter(Boolean);
    return availableItems.filter((item) => {
      const hay = normalizeArabic(`${item.name} ${item.categoryName}`);
      return tokens.every((t) => hay.includes(t));
    });
  }, [availableItems, categories, normalizedQuery, safeCategoryIdx]);

  const activeCategory = categories[safeCategoryIdx];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-[calc(6rem+var(--safe-bottom))] md:pb-12">
      {/* Storefront Intro Line (unboxed metadata) */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF] text-balance">
            {settings.heroTitle || `قائمة طعام ${settings.restaurantName}`}
          </h1>
          <p className="text-xs sm:text-sm text-[#6E6D68] dark:text-[#A1A1AA] mt-1">
            {settings.restaurantSubtitle} · {availableItems.length} صنف متاح ·{' '}
            {settings.heroSubtitle}
          </p>
        </div>
        <PWAInstallButton />
      </div>

      {/* Store Closed Banner (controlled live from Admin Panel) */}
      {!settings.isStoreOpen && (
        <div
          role="status"
          className="mb-4 rounded-2xl border border-[#E31E24]/30 bg-[#E31E24]/10 px-4 py-3 flex items-center gap-3 text-xs sm:text-sm font-bold text-[#E31E24]"
        >
          <Store className="w-4 h-4 shrink-0" />
          <span>
            المطعم مغلق مؤقتاً لاستقبال الطلبات حالياً — يمكنك تصفح القائمة وسنعاود الفتح قريباً.
          </span>
        </div>
      )}

      {/* Optional Live Announcement Banner */}
      {settings.announcementBanner.trim() !== '' && (
        <div
          role="note"
          className="mb-5 rounded-2xl border border-[#F39200]/35 bg-[#FFF6D9] dark:bg-[#2A2418] px-4 py-3 flex items-center gap-3 text-xs sm:text-sm font-bold text-[#8A5300] dark:text-[#FBD96A]"
        >
          <Megaphone className="w-4 h-4 shrink-0" />
          <span>{settings.announcementBanner}</span>
        </div>
      )}

      {/* Featured Promos (hidden when actively searching) */}
      {!normalizedQuery && <PromoCarousel onSelectPromo={onSelectPromo} />}

      {/* Search Bar */}
      <div className="relative mb-4">
        <Search className="w-4 h-4 text-[#8E8C86] absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="ابحث عن وجبة أو عصير (مثال: زنجر، بيتزا، عرائسي)..."
          aria-label="ابحث في القائمة"
          className="w-full pr-11 pl-11 py-3.5 rounded-2xl bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] text-sm text-[#1C1C1E] dark:text-[#F5F3EF] placeholder:text-[#8E8C86] focus:outline-none focus:border-[#F39200] transition-colors"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="مسح البحث"
            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#F3F1EC] dark:bg-[#27272B] flex items-center justify-center text-[#6E6D68] hover:text-[#1C1C1E] dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Category Filter Tabs */}
      {!normalizedQuery && (
        <div
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-3 mb-4"
          role="tablist"
          aria-label="أقسام القائمة"
        >
          {categories.map((category, idx) => {
            const isActive = idx === safeCategoryIdx;
            return (
              <button
                key={`${category.name}-${idx}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectCategory(idx)}
                className={`min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 border transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#E31E24] border-[#E31E24] text-white'
                    : 'bg-white dark:bg-[#1D1D20] border-[#E8E5DF] dark:border-[#2E2E34] text-[#1C1C1E] dark:text-[#E4E4E7] hover:border-[#E31E24]/50'
                }`}
              >
                <span aria-hidden="true">{category.emoji}</span>
                <span>{category.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Results Header */}
      <div className="flex items-center justify-between mb-3 text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
        <span className="font-bold text-sm text-[#1C1C1E] dark:text-[#F5F3EF]">
          {normalizedQuery
            ? `نتائج البحث (${displayedItems.length})`
            : activeCategory
            ? `${activeCategory.emoji} ${activeCategory.name}`
            : 'القائمة'}
        </span>
        <span className="tabular-nums">{displayedItems.length} صنف</span>
      </div>

      {/* Menu Items Grid */}
      {displayedItems.length === 0 ? (
        <div className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-10 text-center">
          <p className="text-base font-bold text-[#1C1C1E] dark:text-[#F5F3EF] mb-1">
            لا توجد أصناف مطابقة للبحث
          </p>
          <p className="text-sm text-[#6E6D68] dark:text-[#A1A1AA] mb-4">
            جرّب كتابة كلمة أخرى أو استعرض الأقسام الكاملة
          </p>
          {normalizedQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="px-5 py-2.5 rounded-xl bg-[#E31E24] text-white text-sm font-bold cursor-pointer"
            >
              عرض كل الأقسام
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {displayedItems.map((item) => {
            const qty = cart[item.name] || 0;
            const promoImg = promoImageByItem[item.name];
            const isHighlighted = highlightedItem === item.name;
            const domId = `menu-item-${encodeURIComponent(item.name)}`;

            return (
              <div
                key={item.name}
                id={domId}
                className={`bg-white dark:bg-[#1D1D20] border rounded-2xl p-3.5 flex items-center gap-3.5 transition-all duration-150 ${
                  isHighlighted
                    ? 'border-[#E31E24] bg-[#FFF8EB] dark:bg-[#2A2418] animate-item-highlight'
                    : qty > 0
                    ? 'border-[#E31E24]/50'
                    : 'border-[#E8E5DF] dark:border-[#2E2E34] hover:border-[#D0CBC2] dark:hover:border-[#3F3F46]'
                }`}
              >
                <div className="w-14 h-14 rounded-xl bg-[#FFF6D9] dark:bg-[#2A261B] shrink-0 overflow-hidden flex items-center justify-center">
                  {promoImg ? (
                    <img
                      src={promoImg}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-2xl" aria-hidden="true">
                      {item.emoji}
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-[#1C1C1E] dark:text-[#F5F3EF] leading-snug">
                    {item.name}
                  </h3>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-sm font-extrabold text-[#E31E24] font-mono-num">
                      {formatYER(item.price, settings.currencyLabel)}
                    </span>
                    {normalizedQuery && (
                      <span className="text-[11px] text-[#8E8C86]">
                        · {item.categoryName}
                      </span>
                    )}
                  </div>
                </div>

                <div className="shrink-0">
                  {qty > 0 ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.name, -1)}
                        aria-label={`إنقاص ${item.name}`}
                        className="w-10 h-10 rounded-xl border border-[#E31E24] text-[#E31E24] hover:bg-[#E31E24]/10 flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-6 text-center text-sm font-extrabold font-mono-num text-[#1C1C1E] dark:text-[#F5F3EF]">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.name, 1)}
                        aria-label={`زيادة ${item.name}`}
                        className="w-10 h-10 rounded-xl bg-[#E31E24] text-white hover:bg-[#C8191F] flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onUpdateQty(item.name, 1)}
                      aria-label={`إضافة ${item.name} للسلة`}
                      className="w-11 h-11 rounded-xl bg-[#E31E24] hover:bg-[#C8191F] text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Plus className="w-5 h-5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
