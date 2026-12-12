import { useEffect, type RefObject } from 'react';
import { pushGestureExclusionRects, type GestureRectPx } from '../utils/androidBridge';

const activeExclusionElements = new Map<symbol, HTMLElement>();

function syncAllExclusionRects(): void {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const rects: GestureRectPx[] = [];

  activeExclusionElements.forEach((el) => {
    if (!el.isConnected) return;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    rects.push({
      left: Math.max(0, Math.round(r.left * dpr)),
      top: Math.max(0, Math.round(r.top * dpr)),
      right: Math.max(0, Math.round(r.right * dpr)),
      bottom: Math.max(0, Math.round(r.bottom * dpr)),
    });
  });

  pushGestureExclusionRects(rects);
}

/**
 * Registers a DOM container (such as an interactive map) as a gesture-excluded
 * region so Android's edge back-swipe and our web edge-back detector do not
 * intercept horizontal panning near screen edges.
 */
export function useGestureExclusion(
  ref: RefObject<HTMLElement | null>,
  enabled = true
): void {
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) {
      syncAllExclusionRects();
      return;
    }

    const token = Symbol('gesture-exclusion');
    el.setAttribute('data-gesture-exclude', 'true');
    activeExclusionElements.set(token, el);
    syncAllExclusionRects();

    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => syncAllExclusionRects())
        : null;
    observer?.observe(el);

    const onViewportChange = () => syncAllExclusionRects();
    window.addEventListener('resize', onViewportChange, { passive: true });
    window.addEventListener('scroll', onViewportChange, { passive: true, capture: true });

    const rafId = window.requestAnimationFrame(syncAllExclusionRects);
    const settleTimer = window.setTimeout(syncAllExclusionRects, 260);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer);
      activeExclusionElements.delete(token);
      el.removeAttribute('data-gesture-exclude');
      observer?.disconnect();
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, { capture: true });
      syncAllExclusionRects();
    };
  }, [ref, enabled]);
}
