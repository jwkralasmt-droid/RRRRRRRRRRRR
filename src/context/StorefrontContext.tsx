import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_STOREFRONT_CONFIG,
  type AdenZone,
  type BankAccount,
  type MenuCategory,
  type MenuItem,
  type PromoBanner,
  type StorefrontConfig,
  type StorefrontSettings,
} from '../data/menuData';
import {
  fetchStorefrontOnce,
  subscribeToStorefrontConfig,
  type StorefrontSyncMeta,
} from '../services/storefrontService';
import { JokerAvatar } from '../components/JokerAvatar';

interface StorefrontContextValue {
  config: StorefrontConfig;
  settings: StorefrontSettings;
  categories: MenuCategory[];
  allItems: MenuItem[];
  priceByItem: Record<string, number>;
  promos: PromoBanner[];
  zones: AdenZone[];
  bankAccounts: BankAccount[];
  loading: boolean;
  isSyncedFromServer: boolean;
  hasSeededDoc: boolean;
  lastUpdatedAt: number | null;
  errorMessage: string | null;
  refreshStorefront: () => Promise<void>;
}

const StorefrontContext = createContext<StorefrontContextValue | null>(null);

export const StorefrontProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [config, setConfig] = useState<StorefrontConfig>(DEFAULT_STOREFRONT_CONFIG);
  const [meta, setMeta] = useState<StorefrontSyncMeta>({
    loading: true,
    isSyncedFromServer: false,
    hasSeededDoc: false,
    lastUpdatedAt: null,
    errorMessage: null,
  });

  useEffect(() => {
    const unsub = subscribeToStorefrontConfig(
      (nextConfig) => {
        setConfig(nextConfig);
      },
      (nextMeta) => {
        setMeta(nextMeta);
      }
    );
    return () => unsub();
  }, []);

  const refreshStorefront = async () => {
    const res = await fetchStorefrontOnce();
    setConfig(res.config);
    setMeta((prev) => ({
      ...prev,
      loading: false,
      isSyncedFromServer: true,
      hasSeededDoc: res.exists || prev.hasSeededDoc,
      lastUpdatedAt: Date.now(),
    }));
  };

  const value = useMemo<StorefrontContextValue>(() => {
    const allItems = config.categories.flatMap((c) => c.items);
    const priceByItem: Record<string, number> = Object.fromEntries(
      allItems.map((item) => [item.name, item.price])
    );

    return {
      config,
      settings: config.settings,
      categories: config.categories,
      allItems,
      priceByItem,
      promos: config.promos,
      zones: config.zones,
      bankAccounts: config.bankAccounts,
      loading: meta.loading,
      isSyncedFromServer: meta.isSyncedFromServer,
      hasSeededDoc: meta.hasSeededDoc,
      lastUpdatedAt: meta.lastUpdatedAt,
      errorMessage: meta.errorMessage,
      refreshStorefront,
    };
  }, [config, meta]);

  return <StorefrontContext.Provider value={value}>{children}</StorefrontContext.Provider>;
};

export function useStorefront(): StorefrontContextValue {
  const ctx = useContext(StorefrontContext);
  if (!ctx) {
    throw new Error('useStorefront must be used within a StorefrontProvider');
  }
  return ctx;
}

export const StorefrontLoadingScreen: React.FC<{ restaurantName?: string }> = ({
  restaurantName,
}) => {
  return (
    <div className="min-h-dvh flex flex-col items-center justify-center bg-[#FAF9F6] dark:bg-[#141416] text-stone-900 dark:text-stone-100 px-6 pt-safe pb-safe px-safe">
      <div className="w-full max-w-sm flex flex-col items-center text-center">
        <div className="relative mb-5">
          <div className="w-20 h-20 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center shadow-lg shadow-amber-950/10">
            <JokerAvatar lookX={0} handsUp={false} mood="neutral" fxKey={0} height={64} />
          </div>
          <span
            aria-hidden="true"
            className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-amber-500 animate-ping opacity-75"
          />
          <span
            aria-hidden="true"
            className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-amber-500 border-2 border-[#FAF9F6] dark:border-[#141416]"
          />
        </div>

        <h1 className="text-xl font-black text-stone-900 dark:text-stone-100 mb-1.5">
          {restaurantName || 'جوكر العاصمة'}
        </h1>
        <p className="text-xs font-medium text-stone-500 dark:text-stone-400 mb-6">
          جاري جلب القائمة والأسعار المباشرة من السيرفر...
        </p>

        {/* Smooth loading progress track */}
        <div className="w-48 h-1.5 rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden mb-8">
          <div className="h-full w-1/2 rounded-full bg-gradient-to-l from-amber-500 via-amber-400 to-amber-600 animate-[pulse_1.2s_ease-in-out_infinite]" />
        </div>

        {/* Minimal mobile-responsive menu skeleton */}
        <div className="w-full space-y-2.5 opacity-60">
          <div className="h-14 rounded-2xl bg-stone-200/80 dark:bg-stone-800/70 animate-pulse" />
          <div className="grid grid-cols-2 gap-2.5">
            <div className="h-20 rounded-2xl bg-stone-200/70 dark:bg-stone-800/60 animate-pulse" />
            <div className="h-20 rounded-2xl bg-stone-200/70 dark:bg-stone-800/60 animate-pulse" />
          </div>
        </div>
      </div>
    </div>
  );
};
