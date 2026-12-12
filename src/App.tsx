import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AdminPanelView } from './components/AdminPanelView';
import { AuthView } from './components/AuthView';
import { CartView } from './components/CartView';
import { CheckoutView } from './components/CheckoutView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header, type AppScreen } from './components/Header';
import { MenuSection } from './components/MenuSection';
import { OrdersView } from './components/OrdersView';
import { ProfileView } from './components/ProfileView';
import { VerificationView } from './components/VerificationView';
import { OfflineIndicator } from './components/PWAInstallButton';
import {
  StorefrontLoadingScreen,
  StorefrontProvider,
  useStorefront,
} from './context/StorefrontContext';
import type { PromoBanner } from './data/menuData';
import { BackNavigationProvider } from './hooks/useBackNavigation';
import {
  clearSensitiveSessionCaches,
  extractLocalPhoneFromUser,
  fetchUserProfile,
  isAccountFullyVerified,
  type OrderItemPayload,
  type UserProfile,
} from './services/authService';
import { auth, isPermissionError } from './services/firebase';
import { syncSystemBarTheme } from './utils/androidBridge';

function AppContent() {
  const { categories, priceByItem, settings, loading: storefrontLoading } = useStorefront();

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [guestMode, setGuestMode] = useState(false);
  const [authModalMode, setAuthModalMode] = useState(false);
  const [verificationGatePending, setVerificationGatePending] = useState(false);
  const [recoveryInProgress, setRecoveryInProgress] = useState(false);

  const [screenStack, setScreenStack] = useState<AppScreen[]>(['menu']);
  const activeScreen = screenStack[screenStack.length - 1] ?? 'menu';

  const [selectedCategory, setSelectedCategory] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedItem, setHighlightedItem] = useState<string | null>(null);

  const [cart, setCart] = useState<Record<string, number>>({});
  const [itemNotes, setItemNotes] = useState<Record<string, string>>({});

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = window.localStorage.getItem('joker_theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    window.localStorage.setItem('joker_theme', theme);
    syncSystemBarTheme(isDark);
  }, [theme]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setAuthModalMode(false);
        setGuestMode(false);
        setVerificationGatePending(!isAccountFullyVerified(nextUser));
        try {
          const profile = await fetchUserProfile(nextUser.uid);
          setUserProfile(profile);
        } catch (err) {
          if (isPermissionError(err)) {
            console.error('Failed to load user profile:', err);
          }
          setUserProfile(null);
        }
      } else {
        setVerificationGatePending(false);
        clearSensitiveSessionCaches();
        setUserProfile(null);
      }
    });
    return () => unsub();
  }, []);

  const cartCount = Object.values(cart).reduce((sum, q) => sum + q, 0);

  const handleUpdateQty = (itemName: string, delta: number) => {
    setCart((prev) => {
      const nextQty = (prev[itemName] || 0) + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[itemName];
        setItemNotes((prevNotes) => {
          const notesCopy = { ...prevNotes };
          delete notesCopy[itemName];
          return notesCopy;
        });
        return copy;
      }
      return { ...prev, [itemName]: Math.min(99, nextQty) };
    });
  };

  const handleUpdateNote = (itemName: string, note: string) => {
    setItemNotes((prev) => ({ ...prev, [itemName]: note }));
  };

  const handleClearCart = () => {
    setCart({});
    setItemNotes({});
  };

  const navigate = useCallback((screen: AppScreen) => {
    setScreenStack((prev): AppScreen[] => {
      const current = prev[prev.length - 1];
      if (current === screen) return prev;
      if (screen === 'menu') {
        return ['menu'];
      }
      if (screen === 'cart') {
        const withoutCart = prev.filter((s) => s !== 'cart' && s !== 'checkout');
        const base: AppScreen[] = withoutCart.length > 0 ? withoutCart : ['menu'];
        return [...base, 'cart'];
      }
      if (screen === 'checkout') {
        const base = prev.filter((s) => s !== 'checkout');
        if (!base.includes('cart')) {
          return [...base, 'cart', 'checkout'];
        }
        return [...base, 'checkout'];
      }
      if (screen === 'admin') {
        const base: AppScreen[] = prev.filter((s) => s !== 'admin');
        const fallbackBase: AppScreen[] = ['menu'];
        return [...(base.length > 0 ? base : fallbackBase), 'admin'];
      }
      return ['menu', screen];
    });
    if (screen !== 'cart') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const openAdminPanel = useCallback(() => {
    setAuthModalMode(false);
    setGuestMode(true);
    navigate('admin');
  }, [navigate]);

  const handleSelectPromo = (promo: PromoBanner) => {
    const catIdx = categories.findIndex((cat) =>
      cat.items.some((item) => item.name === promo.itemName && item.available !== false)
    );
    if (catIdx < 0) return;

    setSearchQuery('');
    setSelectedCategory(catIdx);
    setScreenStack(['menu']);
    setHighlightedItem(promo.itemName);

    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        const el = document.getElementById(
          `menu-item-${encodeURIComponent(promo.itemName)}`
        );
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 60);
    });

    window.setTimeout(() => {
      setHighlightedItem((curr) => (curr === promo.itemName ? null : curr));
    }, 2300);
  };

  const handleReorder = (items: OrderItemPayload[]) => {
    const nextCart: Record<string, number> = {};
    const nextNotes: Record<string, string> = {};
    items.forEach((item) => {
      if (priceByItem[item.name] !== undefined) {
        nextCart[item.name] = Math.min(99, Math.max(1, item.qty));
        if (item.note) {
          nextNotes[item.name] = item.note;
        }
      }
    });
    setCart(nextCart);
    setItemNotes(nextNotes);
    navigate('cart');
  };

  // Predictive Back & Hardware Back Button Navigation Stack
  const handleNavigateBack = useCallback((): boolean => {
    if (authModalMode) {
      setAuthModalMode(false);
      return true;
    }

    if (recoveryInProgress) {
      return false;
    }

    if (!user && !guestMode && activeScreen !== 'admin') {
      return false;
    }

    if (
      user &&
      (!isAccountFullyVerified(user) || verificationGatePending) &&
      activeScreen !== 'admin'
    ) {
      return false;
    }

    if (screenStack.length > 1) {
      setScreenStack((prev) => prev.slice(0, -1));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return true;
    }

    if (activeScreen === 'menu' && (searchQuery.trim() !== '' || selectedCategory !== 0)) {
      setSearchQuery('');
      setSelectedCategory(0);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return true;
    }

    return false;
  }, [
    activeScreen,
    authModalMode,
    guestMode,
    recoveryInProgress,
    screenStack.length,
    searchQuery,
    selectedCategory,
    user,
    verificationGatePending,
  ]);

  const fallbackPhone =
    user?.phoneNumber ||
    userProfile?.phone ||
    extractLocalPhoneFromUser(user, userProfile?.phone);
  const fallbackName = userProfile?.name || user?.displayName || '';

  const previousNonCartScreen =
    [...screenStack].reverse().find((s) => s !== 'cart' && s !== 'checkout') ?? 'menu';
  const visibleContentScreen = activeScreen === 'cart' ? previousNonCartScreen : activeScreen;

  return (
    <BackNavigationProvider onNavigateBack={handleNavigateBack}>
      {!authReady || storefrontLoading ? (
        <StorefrontLoadingScreen restaurantName={settings.restaurantName} />
      ) : activeScreen === 'admin' ? (
        <div className="min-h-dvh flex flex-col bg-[#FAF9F6] dark:bg-[#141416] text-[#1C1C1E] dark:text-[#F5F3EF]">
          <Header
            activeScreen={activeScreen}
            cartCount={cartCount}
            isAuthenticated={Boolean(user)}
            onNavigate={navigate}
            onOpenAuth={() => setAuthModalMode(true)}
          />
          <main className="flex-1">
            <AdminPanelView user={user} onBack={() => navigate('menu')} />
          </main>
        </div>
      ) : recoveryInProgress || (!user && !guestMode) || authModalMode ? (
        <AuthView
          onRecoveryStateChange={setRecoveryInProgress}
          onSuccess={() => {
            setAuthModalMode(false);
            setGuestMode(false);
          }}
          onContinueAsGuest={() => {
            setAuthModalMode(false);
            setGuestMode(true);
          }}
          onOpenAdmin={openAdminPanel}
        />
      ) : user && (!isAccountFullyVerified(user) || verificationGatePending) ? (
        <VerificationView
          user={user}
          userProfile={userProfile}
          onVerified={async (verifiedPhone) => {
            try {
              await auth.currentUser?.reload();
            } catch {
              // Use existing auth state if offline
            }
            const refreshedUser = auth.currentUser;
            setUser(refreshedUser);
            if (refreshedUser && isAccountFullyVerified(refreshedUser)) {
              setVerificationGatePending(false);
              try {
                const refreshedProfile = await fetchUserProfile(refreshedUser.uid);
                if (refreshedProfile) {
                  setUserProfile(refreshedProfile);
                } else if (verifiedPhone) {
                  setUserProfile((prev) =>
                    prev
                      ? { ...prev, phone: verifiedPhone, phoneVerified: true }
                      : null
                  );
                }
              } catch {
                // Keep existing profile state
              }
            }
          }}
          onSignedOut={() => {
            setVerificationGatePending(false);
            setGuestMode(false);
            setScreenStack(['menu']);
          }}
        />
      ) : (
        <div className="min-h-dvh flex flex-col bg-[#FAF9F6] dark:bg-[#141416] text-[#1C1C1E] dark:text-[#F5F3EF]">
          <Header
            activeScreen={activeScreen}
            cartCount={cartCount}
            isAuthenticated={Boolean(user)}
            onNavigate={navigate}
            onOpenAuth={() => setAuthModalMode(true)}
          />
          <OfflineIndicator />

          <main className="flex-1">
            {visibleContentScreen === 'menu' && (
              <MenuSection
                selectedCategory={selectedCategory}
                searchQuery={searchQuery}
                cart={cart}
                highlightedItem={highlightedItem}
                onSelectCategory={setSelectedCategory}
                onSearchChange={setSearchQuery}
                onUpdateQty={handleUpdateQty}
                onSelectPromo={handleSelectPromo}
              />
            )}

            {visibleContentScreen === 'checkout' && (
              <CheckoutView
                cart={cart}
                itemNotes={itemNotes}
                userId={user?.uid ?? null}
                userProfile={userProfile}
                fallbackName={fallbackName}
                fallbackPhone={fallbackPhone}
                onBackToCart={() => navigate('cart')}
                onOrderCompleted={() => {
                  handleClearCart();
                  navigate(user ? 'orders' : 'menu');
                }}
                onProfileUpdated={(partial) =>
                  setUserProfile((prev) =>
                    prev
                      ? { ...prev, ...partial }
                      : user
                      ? {
                          uid: user.uid,
                          name: partial.name || fallbackName,
                          phone: partial.phone || '',
                          ...partial,
                        }
                      : null
                  )
                }
              />
            )}

            {visibleContentScreen === 'orders' && (
              <OrdersView
                userId={user?.uid ?? null}
                onOpenAuth={() => setAuthModalMode(true)}
                onReorder={handleReorder}
                onBrowseMenu={() => navigate('menu')}
              />
            )}

            {visibleContentScreen === 'profile' && user && (
              <ProfileView
                userId={user.uid}
                userProfile={userProfile}
                fallbackName={fallbackName}
                fallbackPhone={fallbackPhone}
                theme={theme}
                onToggleTheme={() =>
                  setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
                }
                onProfileSaved={(updated) => setUserProfile(updated)}
                onSignedOut={() => {
                  setGuestMode(false);
                  setScreenStack(['menu']);
                }}
                onOpenAdmin={openAdminPanel}
              />
            )}
          </main>

          {/* Swipe-to-Dismiss Cart Sheet */}
          <CartView
            open={activeScreen === 'cart'}
            cart={cart}
            itemNotes={itemNotes}
            onUpdateQty={handleUpdateQty}
            onUpdateNote={handleUpdateNote}
            onClearCart={handleClearCart}
            onBackToMenu={() =>
              setScreenStack((prev) =>
                prev.length > 1 ? prev.filter((s) => s !== 'cart') : ['menu']
              )
            }
            onProceedToCheckout={() => navigate('checkout')}
          />

          <footer className="hidden md:block border-t border-[#E8E5DF] dark:border-[#2E2E34] bg-white dark:bg-[#1D1D20] py-4 px-6 text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
            <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
              <span>
                {settings.restaurantName} · {settings.restaurantSubtitle}
              </span>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={openAdminPanel}
                  className="font-bold hover:text-[#E31E24] transition-colors cursor-pointer"
                >
                  لوحة الإدارة
                </button>
                <button
                  type="button"
                  onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                  className="font-bold hover:text-[#E31E24] transition-colors cursor-pointer"
                >
                  {theme === 'dark' ? 'التبديل للوضع النهاري' : 'التبديل للوضع الليلي'}
                </button>
              </div>
            </div>
          </footer>
        </div>
      )}
    </BackNavigationProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StorefrontProvider>
        <AppContent />
      </StorefrontProvider>
    </ErrorBoundary>
  );
}
