import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { formatYER } from '../data/menuData';
import { useStorefront } from '../context/StorefrontContext';
import { SwipeableSheet } from './SwipeableSheet';

interface CartViewProps {
  open: boolean;
  cart: Record<string, number>;
  itemNotes: Record<string, string>;
  onUpdateQty: (itemName: string, delta: number) => void;
  onUpdateNote: (itemName: string, note: string) => void;
  onClearCart: () => void;
  onBackToMenu: () => void;
  onProceedToCheckout: () => void;
}

export function CartView({
  open,
  cart,
  itemNotes,
  onUpdateQty,
  onUpdateNote,
  onClearCart,
  onBackToMenu,
  onProceedToCheckout,
}: CartViewProps) {
  const { priceByItem, settings } = useStorefront();
  const entries = Object.entries(cart).filter(([, qty]) => qty > 0);
  const totalCount = entries.reduce((sum, [, qty]) => sum + qty, 0);
  const subtotal = entries.reduce(
    (sum, [name, qty]) => sum + (priceByItem[name] ?? 0) * qty,
    0
  );

  const sheetHeader = (
    <div className="flex items-center justify-between gap-3">
      <div>
        <h2 className="text-lg sm:text-xl font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
          سلة الطلبات
        </h2>
        <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA] tabular-nums">
          {totalCount > 0 ? `${totalCount} صنف في السلة · اسحب للأسفل للإغلاق` : 'السلة فارغة حالياً'}
        </p>
      </div>

      <div className="flex items-center gap-2">
        {entries.length > 0 && (
          <button
            type="button"
            onClick={onClearCart}
            className="min-h-[40px] text-xs font-bold text-[#E31E24] hover:bg-[#E31E24]/10 rounded-xl px-3 flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>إفراغ</span>
          </button>
        )}
        <button
          type="button"
          onClick={onBackToMenu}
          aria-label="إغلاق السلة"
          className="w-10 h-10 rounded-full bg-[#F3F1EC] dark:bg-[#27272B] flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  const sheetFooter =
    entries.length > 0 ? (
      <div className="space-y-3">
        <div className="flex items-baseline justify-between">
          <div>
            <span className="text-sm font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
              مجموع الأصناف
            </span>
            <p className="text-[11px] text-[#6E6D68] dark:text-[#A1A1AA]">
              + رسوم التوصيل تُحسب في الخطوة التالية
            </p>
          </div>
          <span className="text-lg font-extrabold text-[#E31E24] font-mono-num">
            {formatYER(subtotal, settings.currencyLabel)}
          </span>
        </div>

        <button
          type="button"
          disabled={!settings.isStoreOpen}
          onClick={onProceedToCheckout}
          className="w-full min-h-[48px] py-3.5 px-4 rounded-xl bg-[#95C11F] hover:bg-[#84AD18] disabled:opacity-60 text-[#1C1C1E] font-extrabold text-sm transition-colors cursor-pointer"
        >
          {settings.isStoreOpen ? 'متابعة إتمام الطلب' : 'الطلبات متوقفة مؤقتاً الآن'}
        </button>
      </div>
    ) : undefined;

  return (
    <SwipeableSheet
      open={open}
      onClose={onBackToMenu}
      ariaLabel="سلة الطلبات"
      backId="cart-sheet"
      backPriority={15}
      maxWidthClass="sm:max-w-2xl"
      header={sheetHeader}
      footer={sheetFooter}
    >
      {entries.length === 0 ? (
        <div className="py-8 text-center max-w-md mx-auto">
          <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-[#FFF6D9] dark:bg-[#2A261B] text-[#E31E24] flex items-center justify-center">
            <ShoppingBag className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF] mb-1">
            سلتك فارغة
          </h3>
          <p className="text-sm text-[#6E6D68] dark:text-[#A1A1AA] mb-5">
            تصفح قائمة الطعام وأضف وجباتك المفضلة لبدء الطلب.
          </p>
          <button
            type="button"
            onClick={onBackToMenu}
            className="min-h-[44px] px-6 py-3 rounded-xl bg-[#E31E24] hover:bg-[#C8191F] text-white text-sm font-extrabold transition-colors cursor-pointer"
          >
            تصفح القائمة
          </button>
        </div>
      ) : (
        <div className="space-y-3 py-1">
          {entries.map(([name, qty]) => {
            const unitPrice = priceByItem[name] ?? 0;
            return (
              <div
                key={name}
                className="bg-[#FAF9F6] dark:bg-[#27272B]/60 border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-3.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm sm:text-base font-bold text-[#1C1C1E] dark:text-[#F5F3EF]">
                      {name}
                    </h3>
                    <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA] mt-0.5 font-mono-num">
                      {formatYER(unitPrice, settings.currencyLabel)} × {qty} ={' '}
                      <strong className="text-[#E31E24]">
                        {formatYER(unitPrice * qty, settings.currencyLabel)}
                      </strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onUpdateQty(name, -1)}
                      aria-label={`إنقاص ${name}`}
                      className="w-11 h-11 rounded-xl border border-[#E31E24] text-[#E31E24] hover:bg-[#E31E24]/10 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-7 text-center text-sm font-extrabold font-mono-num">
                      {qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateQty(name, 1)}
                      aria-label={`زيادة ${name}`}
                      className="w-11 h-11 rounded-xl bg-[#E31E24] text-white hover:bg-[#C8191F] flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  value={itemNotes[name] || ''}
                  onChange={(e) => onUpdateNote(name, e.target.value)}
                  maxLength={200}
                  placeholder="ملاحظة على الصنف (مثال: بدون بصل، حراق، زيادة صوص)"
                  className="mt-2.5 w-full px-3.5 py-2 rounded-xl bg-white dark:bg-[#1D1D20] text-xs sm:text-sm text-[#1C1C1E] dark:text-[#F5F3EF] placeholder:text-[#8E8C86] border border-[#E8E5DF] dark:border-[#2E2E34] focus:outline-none focus:border-[#F39200]"
                />
              </div>
            );
          })}
        </div>
      )}
    </SwipeableSheet>
  );
}
