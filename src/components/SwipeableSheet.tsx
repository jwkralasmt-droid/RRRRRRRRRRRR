import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import { useBackHandler } from '../hooks/useBackNavigation';

let bodyLockCount = 0;

interface SwipeableSheetProps {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  backId?: string;
  backPriority?: number;
  maxWidthClass?: string;
  dragOnBody?: boolean;
  header?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}

export function SwipeableSheet({
  open,
  onClose,
  ariaLabel,
  backId,
  backPriority = 20,
  maxWidthClass = 'sm:max-w-xl',
  dragOnBody = true,
  header,
  footer,
  children,
}: SwipeableSheetProps) {
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [closing, setClosing] = useState(false);

  const bodyRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startY: number;
    startTime: number;
    lastY: number;
    fromHandle: boolean;
  } | null>(null);

  const dismissTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
      }
    };
  }, []);

  const triggerDismiss = useCallback(() => {
    if (closing) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      onClose();
      return;
    }
    setClosing(true);
    setDragY(window.innerHeight * 0.65);
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
    }
    dismissTimerRef.current = window.setTimeout(() => {
      dismissTimerRef.current = null;
      setClosing(false);
      setDragY(0);
      onClose();
    }, 180);
  }, [closing, onClose]);

  useBackHandler(
    backId || `sheet-${ariaLabel}`,
    open,
    triggerDismiss,
    backPriority
  );

  useEffect(() => {
    if (!open) return;
    setDragY(0);
    setClosing(false);
    setIsDragging(false);

    bodyLockCount += 1;
    if (bodyLockCount === 1) {
      document.body.style.overflow = 'hidden';
    }
    return () => {
      bodyLockCount = Math.max(0, bodyLockCount - 1);
      if (bodyLockCount === 0) {
        document.body.style.overflow = '';
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        triggerDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, triggerDismiss]);

  if (!open) return null;

  const beginDrag = (
    clientY: number,
    fromHandle: boolean,
    pointerId: number | null = null
  ) => {
    if (closing) return;
    dragStateRef.current = {
      active: fromHandle,
      pointerId,
      startY: clientY,
      startTime: performance.now(),
      lastY: clientY,
      fromHandle,
    };
    if (fromHandle) {
      setIsDragging(true);
    }
  };

  const moveDrag = (clientY: number) => {
    const st = dragStateRef.current;
    if (!st || closing) return;

    const dy = clientY - st.startY;
    if (!st.active) {
      const scrollTop = bodyRef.current?.scrollTop ?? 0;
      if (scrollTop <= 0 && dy > 10) {
        st.active = true;
        st.startY = clientY;
        st.startTime = performance.now();
        setIsDragging(true);
      } else if (dy < -6) {
        dragStateRef.current = null;
      }
      return;
    }

    st.lastY = clientY;
    setDragY(Math.max(0, dy));
  };

  const endDrag = () => {
    const st = dragStateRef.current;
    dragStateRef.current = null;
    if (!st || !st.active) {
      setIsDragging(false);
      return;
    }

    const totalDy = Math.max(0, st.lastY - st.startY);
    const elapsed = Math.max(16, performance.now() - st.startTime);
    const velocity = totalDy / elapsed;

    setIsDragging(false);
    if (totalDy > 105 || (totalDy > 42 && velocity > 0.5)) {
      triggerDismiss();
    } else {
      setDragY(0);
    }
  };

  // Pointer drag on top handle/header (works for touch, mouse, and stylus)
  const handleBarPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea')) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    beginDrag(e.clientY, true, e.pointerId);
  };

  const handleBarPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st || !st.fromHandle || st.pointerId !== e.pointerId) return;
    e.stopPropagation();
    moveDrag(e.clientY);
  };

  const handleBarPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st || !st.fromHandle || st.pointerId !== e.pointerId) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    endDrag();
  };

  // Touch pull-to-dismiss when scrollable body is at top
  const handleBodyTouchStart = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1 || !dragOnBody) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-gesture-exclude="true"]')) return;
    beginDrag(e.touches[0].clientY, false, null);
  };

  const handleBodyTouchMove = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1 || dragStateRef.current?.fromHandle) return;
    moveDrag(e.touches[0].clientY);
  };

  const handleBodyTouchEnd = () => {
    if (dragStateRef.current?.fromHandle) return;
    endDrag();
  };

  const backdropOpacity = Math.max(0.15, 0.6 - (dragY / 500) * 0.45);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      onClick={triggerDismiss}
    >
      {/* Backdrop */}
      <div
        aria-hidden="true"
        className="fixed inset-0 backdrop-blur-xs transition-opacity duration-150"
        style={{
          backgroundColor: `rgba(0, 0, 0, ${closing ? 0 : backdropOpacity})`,
        }}
      />

      {/* Sheet Container */}
      <div
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleBodyTouchStart}
        onTouchMove={handleBodyTouchMove}
        onTouchEnd={handleBodyTouchEnd}
        onTouchCancel={handleBodyTouchEnd}
        style={{
          transform: `translate3d(0, ${dragY}px, 0)`,
          opacity: closing ? 0 : 1,
          transition: isDragging
            ? 'none'
            : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1), opacity 180ms ease-out',
        }}
        className={`relative z-10 w-full ${maxWidthClass} bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden`}
      >
        {/* Drag Handle & Optional Fixed Header */}
        <div
          onPointerDown={handleBarPointerDown}
          onPointerMove={handleBarPointerMove}
          onPointerUp={handleBarPointerUp}
          onPointerCancel={handleBarPointerUp}
          onTouchStart={(e) => e.stopPropagation()}
          className="shrink-0 touch-none select-none cursor-grab active:cursor-grabbing"
        >
          <div className="pt-2.5 pb-1.5 flex justify-center">
            <span
              aria-hidden="true"
              className="w-11 h-1.5 rounded-full bg-[#D6D3CB] dark:bg-[#3A3A42]"
            />
          </div>
          {header && <div className="px-5 pb-3">{header}</div>}
        </div>

        {/* Scrollable Body */}
        <div
          ref={bodyRef}
          className="flex-1 overflow-y-auto overscroll-contain px-5 pb-4"
        >
          {children}
        </div>

        {/* Safe-Area Aware Sticky Footer */}
        {footer && (
          <div className="shrink-0 border-t border-[#E8E5DF] dark:border-[#2E2E34] bg-white/95 dark:bg-[#1D1D20]/95 backdrop-blur-md px-5 pt-3 pb-[calc(1rem+var(--safe-bottom))] sm:pb-4">
            {footer}
          </div>
        )}
        {!footer && (
          <div className="shrink-0 h-[var(--safe-bottom)] sm:h-0" aria-hidden="true" />
        )}
      </div>
    </div>
  );
}
