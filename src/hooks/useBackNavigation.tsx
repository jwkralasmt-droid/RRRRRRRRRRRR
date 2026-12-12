import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ArrowLeft, ArrowRight, LogOut } from 'lucide-react';
import { requestAndroidExit } from '../utils/androidBridge';

interface BackHandlerEntry {
  id: string;
  priority: number;
  handler: () => void;
}

interface BackNavigationContextValue {
  registerBackHandler: (
    id: string,
    handler: () => void,
    priority?: number
  ) => () => void;
  triggerBack: () => void;
}

const BackNavigationContext = createContext<BackNavigationContextValue | null>(
  null
);

export function useBackHandler(
  id: string,
  active: boolean,
  onBack: () => void,
  priority = 10
): void {
  const ctx = useContext(BackNavigationContext);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!ctx || !active) return;
    return ctx.registerBackHandler(id, () => onBackRef.current(), priority);
  }, [ctx, id, active, priority]);
}

export function useTriggerBack(): () => void {
  const ctx = useContext(BackNavigationContext);
  return ctx?.triggerBack ?? (() => window.history.back());
}

interface BackNavigationProviderProps {
  onNavigateBack: () => boolean;
  children: ReactNode;
}

export function BackNavigationProvider({
  onNavigateBack,
  children,
}: BackNavigationProviderProps) {
  const handlersRef = useRef<BackHandlerEntry[]>([]);
  const onNavigateBackRef = useRef(onNavigateBack);
  onNavigateBackRef.current = onNavigateBack;

  const [exitPromptOpen, setExitPromptOpen] = useState(false);
  const [exitFallbackNote, setExitFallbackNote] = useState(false);
  const exitPromptRef = useRef(false);
  exitPromptRef.current = exitPromptOpen;

  const exitingRef = useRef(false);

  // Edge-swipe predictive back gesture indicator state
  const [edgeSwipe, setEdgeSwipe] = useState<{
    side: 'left' | 'right';
    progress: number;
  } | null>(null);

  const registerBackHandler = useCallback(
    (id: string, handler: () => void, priority = 10) => {
      handlersRef.current = [
        ...handlersRef.current.filter((item) => item.id !== id),
        { id, priority, handler },
      ];
      return () => {
        handlersRef.current = handlersRef.current.filter((item) => item.id !== id);
      };
    },
    []
  );

  const executeBackStep = useCallback((): boolean => {
    // 1. If exit confirmation dialog is already open, close it cleanly
    if (exitPromptRef.current) {
      setExitPromptOpen(false);
      setExitFallbackNote(false);
      return true;
    }

    // 2. Check registered topmost modal/sheet handlers
    if (handlersRef.current.length > 0) {
      const sorted = [...handlersRef.current].sort(
        (a, b) => b.priority - a.priority
      );
      const top = sorted[0];
      if (top) {
        top.handler();
        return true;
      }
    }

    // 3. Delegate to screen-level back navigation (checkout -> cart -> menu -> home)
    const handled = onNavigateBackRef.current();
    if (handled) {
      return true;
    }

    // 4. At root screen: ask confirmation before closing the app
    setExitFallbackNote(false);
    setExitPromptOpen(true);
    return true;
  }, []);

  // Keep a history sentinel entry so hardware Back / system gesture fires popstate
  useEffect(() => {
    try {
      if (!window.history.state || window.history.state.__jokerGuard !== true) {
        window.history.pushState({ __jokerGuard: true }, '', window.location.href);
      }
    } catch {
      // Ignore restricted history API contexts
    }

    const onPopState = () => {
      if (exitingRef.current) return;
      executeBackStep();
      try {
        window.history.pushState({ __jokerGuard: true }, '', window.location.href);
      } catch {
        // Ignore
      }
    };

    window.addEventListener('popstate', onPopState);
    window.__jokerOnBackPressed = () => executeBackStep();

    return () => {
      window.removeEventListener('popstate', onPopState);
      if (window.__jokerOnBackPressed) {
        delete window.__jokerOnBackPressed;
      }
    };
  }, [executeBackStep]);

  // Predictive Back visual indicator for edge swipes (respecting excluded map rects)
  useEffect(() => {
    let tracking: {
      side: 'left' | 'right';
      startX: number;
      startY: number;
      locked: boolean;
    } | null = null;

    const EDGE_PX = 24;
    const TRIGGER_PX = 76;

    const isInsideExcludedRect = (x: number, y: number): boolean => {
      const excluded = document.querySelectorAll<HTMLElement>('[data-gesture-exclude="true"]');
      for (const el of excluded) {
        const rect = el.getBoundingClientRect();
        if (
          rect.width > 0 &&
          rect.height > 0 &&
          x >= rect.left &&
          x <= rect.right &&
          y >= rect.top &&
          y <= rect.bottom
        ) {
          return true;
        }
      }
      return false;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const touch = e.touches[0];
      const target = e.target as HTMLElement | null;
      if (
        target?.closest('[data-gesture-exclude="true"]') ||
        isInsideExcludedRect(touch.clientX, touch.clientY)
      ) {
        tracking = null;
        return;
      }
      const vw = window.innerWidth;
      if (touch.clientX <= EDGE_PX) {
        tracking = {
          side: 'left',
          startX: touch.clientX,
          startY: touch.clientY,
          locked: false,
        };
      } else if (touch.clientX >= vw - EDGE_PX) {
        tracking = {
          side: 'right',
          startX: touch.clientX,
          startY: touch.clientY,
          locked: false,
        };
      } else {
        tracking = null;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!tracking || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx =
        tracking.side === 'left'
          ? touch.clientX - tracking.startX
          : tracking.startX - touch.clientX;
      const dy = Math.abs(touch.clientY - tracking.startY);

      if (!tracking.locked) {
        if (dy > 18 && dy > Math.abs(dx)) {
          tracking = null;
          setEdgeSwipe(null);
          return;
        }
        if (dx > 14) {
          tracking.locked = true;
        }
      }

      if (tracking.locked && dx > 0) {
        const progress = Math.min(1, dx / TRIGGER_PX);
        setEdgeSwipe({ side: tracking.side, progress });
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!tracking) {
        setEdgeSwipe(null);
        return;
      }
      const touch = e.changedTouches[0];
      const dx =
        tracking.side === 'left'
          ? touch.clientX - tracking.startX
          : tracking.startX - touch.clientX;
      const shouldTrigger = tracking.locked && dx >= TRIGGER_PX;
      tracking = null;
      setEdgeSwipe(null);
      if (shouldTrigger) {
        executeBackStep();
      }
    };

    const onTouchCancel = () => {
      tracking = null;
      setEdgeSwipe(null);
    };

    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchmove', onTouchMove, { passive: true });
    document.addEventListener('touchend', onTouchEnd, { passive: true });
    document.addEventListener('touchcancel', onTouchCancel, { passive: true });

    return () => {
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('touchend', onTouchEnd);
      document.removeEventListener('touchcancel', onTouchCancel);
    };
  }, [executeBackStep]);

  useEffect(() => {
    if (!exitPromptOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExitPromptOpen(false);
        setExitFallbackNote(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exitPromptOpen]);

  const handleConfirmExit = () => {
    if (requestAndroidExit()) {
      setExitPromptOpen(false);
      return;
    }
    exitingRef.current = true;
    setExitPromptOpen(false);
    window.close();
    try {
      window.history.go(-2);
    } catch {
      // Ignore
    }
    window.setTimeout(() => {
      exitingRef.current = false;
      setExitFallbackNote(true);
      setExitPromptOpen(true);
    }, 180);
  };

  return (
    <BackNavigationContext.Provider
      value={{ registerBackHandler, triggerBack: executeBackStep }}
    >
      {children}

      {/* Predictive Back Edge Gesture Visual Indicator */}
      {edgeSwipe && (
        <div
          aria-hidden="true"
          className={`fixed top-1/2 -translate-y-1/2 z-50 pointer-events-none transition-transform duration-75 ${
            edgeSwipe.side === 'left' ? 'left-0' : 'right-0'
          }`}
          style={{
            transform: `translate3d(${
              edgeSwipe.side === 'left'
                ? `${Math.round(edgeSwipe.progress * 18)}px`
                : `${-Math.round(edgeSwipe.progress * 18)}px`
            }, -50%, 0) scale(${0.82 + edgeSwipe.progress * 0.25})`,
            opacity: Math.min(1, 0.35 + edgeSwipe.progress * 0.65),
          }}
        >
          <div
            className={`w-10 h-14 flex items-center justify-center shadow-lg ${
              edgeSwipe.progress >= 1
                ? 'bg-[#E31E24] text-white'
                : 'bg-[#1C1C1E]/90 dark:bg-[#F5F3EF]/90 text-white dark:text-[#1C1C1E]'
            } ${
              edgeSwipe.side === 'left' ? 'rounded-r-2xl' : 'rounded-l-2xl'
            }`}
          >
            {edgeSwipe.side === 'left' ? (
              <ArrowRight className="w-5 h-5" />
            ) : (
              <ArrowLeft className="w-5 h-5" />
            )}
          </div>
        </div>
      )}

      {/* Exit Confirmation Modal */}
      {exitPromptOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => {
            setExitPromptOpen(false);
            setExitFallbackNote(false);
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="exit-dialog-title"
            className="w-full sm:max-w-sm bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-t-3xl sm:rounded-3xl p-6 pb-[calc(1.5rem+var(--safe-bottom))] sm:pb-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-[#D6D3CB] dark:bg-[#3A3A42] rounded-full mx-auto mb-4 sm:hidden" />
            <div className="w-12 h-12 rounded-2xl bg-[#E31E24]/10 text-[#E31E24] flex items-center justify-center mx-auto mb-3">
              <LogOut className="w-6 h-6" />
            </div>
            <h2
              id="exit-dialog-title"
              className="text-lg font-extrabold text-center text-[#1C1C1E] dark:text-[#F5F3EF]"
            >
              هل تريد إغلاق التطبيق؟
            </h2>
            <p className="text-xs sm:text-sm text-center text-[#6E6D68] dark:text-[#A1A1AA] mt-1.5 leading-relaxed">
              {exitFallbackNote
                ? 'لإغلاق المتصفح، اضغط زر الرئيسية أو أغلق التبويب الحالي. في نسخة الـ APK سيتم إغلاق التطبيق مباشرة.'
                : 'سيتم الخروج من تطبيق جوكر العاصمة. يمكنك البقاء لمتابعة تصفح القائمة وطلباتك.'}
            </p>

            <div className="grid grid-cols-2 gap-2.5 mt-5">
              <button
                type="button"
                onClick={() => {
                  setExitPromptOpen(false);
                  setExitFallbackNote(false);
                }}
                className="min-h-[44px] py-2.5 px-4 rounded-xl bg-[#E31E24] hover:bg-[#C8191F] text-white text-sm font-extrabold transition-colors cursor-pointer"
              >
                البقاء في التطبيق
              </button>
              <button
                type="button"
                onClick={handleConfirmExit}
                className="min-h-[44px] py-2.5 px-4 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] bg-[#F6F4EF] dark:bg-[#27272B] text-[#1C1C1E] dark:text-[#F5F3EF] text-sm font-bold transition-colors cursor-pointer"
              >
                خروج
              </button>
            </div>
          </div>
        </div>
      )}
    </BackNavigationContext.Provider>
  );
}
