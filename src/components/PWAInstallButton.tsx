import { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { SwipeableSheet } from './SwipeableSheet';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  return (
    <>
      {isInstallable ? (
        <button
          type="button"
          onClick={() => void install()}
          className="px-3.5 py-2 rounded-xl bg-[#1C1C1E] dark:bg-[#F5F3EF] text-white dark:text-[#1C1C1E] text-xs font-extrabold flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>تثبيت التطبيق على الجوال</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="px-3.5 py-2 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] bg-white dark:bg-[#1D1D20] text-[#1C1C1E] dark:text-[#F5F3EF] text-xs font-bold flex items-center gap-1.5 hover:border-[#E31E24] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Smartphone className="w-3.5 h-3.5 text-[#E31E24]" />
          <span>تثبيت على الجوال</span>
        </button>
      )}

      <SwipeableSheet
        open={showGuide}
        onClose={() => setShowGuide(false)}
        ariaLabel="تثبيت تطبيق جوكر العاصمة"
        backId="pwa-guide-sheet"
        backPriority={25}
        maxWidthClass="sm:max-w-md"
        header={
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
              تثبيت تطبيق جوكر العاصمة
            </h3>
            <button
              type="button"
              aria-label="إغلاق"
              onClick={() => setShowGuide(false)}
              className="w-10 h-10 rounded-full bg-[#F3F1EC] dark:bg-[#27272B] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        }
        footer={
          <button
            type="button"
            onClick={() => setShowGuide(false)}
            className="w-full min-h-[44px] py-3 rounded-xl bg-[#E31E24] text-white text-sm font-extrabold cursor-pointer"
          >
            حسناً
          </button>
        }
      >
        {isIOS ? (
          <div className="text-sm text-[#6E6D68] dark:text-[#A1A1AA] space-y-2 leading-relaxed">
            <p>لتثبيت التطبيق على الآيفون أو الآيباد:</p>
            <p>1. اضغط على زر <strong>المشاركة (Share)</strong> في شريط Safari.</p>
            <p>2. اختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.</p>
          </div>
        ) : (
          <div className="text-sm text-[#6E6D68] dark:text-[#A1A1AA] space-y-2 leading-relaxed">
            <p>لتثبيت التطبيق على جوالك الأندرويد:</p>
            <p>1. افتح التطبيق في متصفح <strong>Google Chrome</strong> من الرابط المباشر (خارج إطار المعاينة).</p>
            <p>2. اضغط على قائمة المتصفح (⋮) ثم اختر <strong>تثبيت التطبيق (Install app)</strong>.</p>
          </div>
        )}
      </SwipeableSheet>
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed top-[calc(4rem+var(--safe-top))] left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-xl bg-[#D97706] text-white text-xs font-extrabold flex items-center gap-2 shadow-md"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>وضع عدم الاتصال — القائمة محفوظة محلياً</span>
    </div>
  );
}
