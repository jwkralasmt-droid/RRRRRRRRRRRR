export interface GestureRectPx {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface AndroidBridgeInterface {
  setGestureExclusionRects?: (rectsJson: string) => void;
  setSystemBarStyle?: (isDark: boolean) => void;
  getWindowInsets?: () => string;
  exitApp?: () => void;
}

declare global {
  interface Window {
    AndroidBridge?: AndroidBridgeInterface;
    __applyAndroidInsets?: (
      topDp: number,
      bottomDp: number,
      leftDp?: number,
      rightDp?: number
    ) => void;
    __jokerOnBackPressed?: () => boolean;
  }
}

export function applyAndroidWindowInsets(
  topPx: number,
  bottomPx: number,
  leftPx = 0,
  rightPx = 0
): void {
  const root = document.documentElement;
  root.style.setProperty('--android-inset-top', `${Math.max(0, topPx)}px`);
  root.style.setProperty('--android-inset-bottom', `${Math.max(0, bottomPx)}px`);
  root.style.setProperty('--android-inset-left', `${Math.max(0, leftPx)}px`);
  root.style.setProperty('--android-inset-right', `${Math.max(0, rightPx)}px`);
}

export function initAndroidBridge(): void {
  if (typeof window === 'undefined') return;
  window.__applyAndroidInsets = (top, bottom, left = 0, right = 0) => {
    applyAndroidWindowInsets(top, bottom, left, right);
  };

  window.addEventListener('android-insets', (event: Event) => {
    const detail = (event as CustomEvent<{ top?: number; bottom?: number; left?: number; right?: number }>).detail;
    if (detail) {
      applyAndroidWindowInsets(
        detail.top ?? 0,
        detail.bottom ?? 0,
        detail.left ?? 0,
        detail.right ?? 0
      );
    }
  });

  try {
    const raw = window.AndroidBridge?.getWindowInsets?.();
    if (raw) {
      const parsed = JSON.parse(raw) as { top?: number; bottom?: number; left?: number; right?: number };
      applyAndroidWindowInsets(
        parsed.top ?? 0,
        parsed.bottom ?? 0,
        parsed.left ?? 0,
        parsed.right ?? 0
      );
    }
  } catch {
    // Ignore when running outside Android WebView
  }
}

export function syncSystemBarTheme(isDark: boolean): void {
  if (typeof document === 'undefined') return;
  const color = isDark ? '#141416' : '#FAF9F6';
  let meta = document.querySelector('meta[name="theme-color"]:not([media])');
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', color);

  try {
    window.AndroidBridge?.setSystemBarStyle?.(isDark);
  } catch {
    // Ignore bridge call errors outside Android WebView
  }
}

export function pushGestureExclusionRects(rects: GestureRectPx[]): void {
  try {
    window.AndroidBridge?.setGestureExclusionRects?.(JSON.stringify(rects));
  } catch {
    // Ignore when running outside Android WebView
  }
}

export function requestAndroidExit(): boolean {
  try {
    if (window.AndroidBridge?.exitApp) {
      window.AndroidBridge.exitApp();
      return true;
    }
  } catch {
    // Fallback to browser close/back
  }
  return false;
}
