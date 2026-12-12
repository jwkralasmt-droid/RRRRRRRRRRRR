import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatYER, type PromoBanner } from '../data/menuData';
import { useStorefront } from '../context/StorefrontContext';

interface PromoCarouselProps {
  onSelectPromo: (promo: PromoBanner) => void;
}

export function PromoCarousel({ onSelectPromo }: PromoCarouselProps) {
  const { promos, settings } = useStorefront();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const lastInteractedRef = useRef<number>(0);

  const scrollToIdx = (idx: number) => {
    const track = trackRef.current;
    if (!track || promos.length === 0) return;
    const clamped = ((idx % promos.length) + promos.length) % promos.length;
    setActiveIdx(clamped);
    const card = track.children[clamped] as HTMLElement | undefined;
    if (!card) return;
    const left = card.offsetLeft - (track.clientWidth - card.clientWidth) / 2;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollTo({ left, behavior: prefersReduced ? 'auto' : 'smooth' });
  };

  useEffect(() => {
    if (promos.length <= 1) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;
    const timer = window.setInterval(() => {
      if (Date.now() - lastInteractedRef.current < 4500) return;
      setActiveIdx((prev) => {
        const next = (prev + 1) % promos.length;
        const track = trackRef.current;
        const card = track?.children[next] as HTMLElement | undefined;
        if (track && card) {
          const left = card.offsetLeft - (track.clientWidth - card.clientWidth) / 2;
          track.scrollTo({ left, behavior: 'smooth' });
        }
        return next;
      });
    }, 4500);
    return () => window.clearInterval(timer);
  }, [promos.length]);

  if (promos.length === 0) return null;

  return (
    <section aria-label="أطباق مميزة وعروض" className="mb-6">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
            اختيارات {settings.restaurantName}
          </h2>
          <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
            اضغط على أي طبق للانتقال المباشر إليه في القائمة
          </p>
        </div>
        {promos.length > 1 && (
          <div className="hidden sm:flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                lastInteractedRef.current = Date.now();
                scrollToIdx(activeIdx - 1);
              }}
              aria-label="العرض السابق"
              className="w-9 h-9 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] bg-white dark:bg-[#1D1D20] flex items-center justify-center hover:border-[#E31E24] transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                lastInteractedRef.current = Date.now();
                scrollToIdx(activeIdx + 1);
              }}
              aria-label="العرض التالي"
              className="w-9 h-9 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] bg-white dark:bg-[#1D1D20] flex items-center justify-center hover:border-[#E31E24] transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      <div
        ref={trackRef}
        onPointerDown={() => {
          lastInteractedRef.current = Date.now();
        }}
        onTouchStart={() => {
          lastInteractedRef.current = Date.now();
        }}
        className="flex gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-2"
      >
        {promos.map((promo, i) => {
          const isRedTheme = i % 2 === 0;
          const imgFailed = failedImages[promo.id] || !promo.image;
          return (
            <button
              key={promo.id}
              type="button"
              onClick={() => onSelectPromo(promo)}
              className={`snap-center shrink-0 w-[86%] sm:w-[340px] lg:w-[360px] rounded-2xl p-4 flex items-center justify-between gap-3 text-right transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer ${
                isRedTheme
                  ? 'bg-gradient-to-bl from-[#E31E24] to-[#B41318] text-white'
                  : 'bg-[#262629] dark:bg-[#27272B] text-white border border-white/10'
              }`}
            >
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-xs font-bold text-[#FBD96A]">اطلبه الآن</p>
                <h3 className="text-base font-extrabold leading-snug line-clamp-1">
                  {promo.title}
                </h3>
                <p className="text-xs text-white/80 line-clamp-1">{promo.subtitle}</p>
                <div className="pt-1 flex items-baseline gap-2">
                  <span className="text-base font-extrabold font-mono-num">
                    {formatYER(promo.price, settings.currencyLabel)}
                  </span>
                  {promo.oldPrice && (
                    <s className="text-xs text-white/60 font-mono-num">
                      {formatYER(promo.oldPrice, settings.currencyLabel)}
                    </s>
                  )}
                </div>
              </div>

              <div className="w-24 h-24 rounded-xl overflow-hidden shrink-0 bg-black/20 flex items-center justify-center">
                {!imgFailed ? (
                  <img
                    src={promo.image}
                    alt={promo.title}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [promo.id]: true }))
                    }
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-4xl" aria-hidden="true">
                    {promo.emoji}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Carousel Dots */}
      {promos.length > 1 && (
        <div className="flex justify-center gap-1.5 mt-2">
          {promos.map((promo, i) => (
            <button
              key={promo.id}
              type="button"
              aria-label={`عرض ${i + 1}: ${promo.title}`}
              onClick={() => {
                lastInteractedRef.current = Date.now();
                scrollToIdx(i);
              }}
              className={`h-2 rounded-full transition-all duration-200 cursor-pointer ${
                i === activeIdx
                  ? 'w-6 bg-[#E31E24]'
                  : 'w-2 bg-[#D6D3CB] dark:bg-[#3A3A42] hover:bg-[#E31E24]/50'
              }`}
            />
          ))}
        </div>
      )}
    </section>
  );
}
