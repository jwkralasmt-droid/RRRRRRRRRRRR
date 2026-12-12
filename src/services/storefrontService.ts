import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  DEFAULT_STOREFRONT_CONFIG,
  DEFAULT_STOREFRONT_SETTINGS,
  type AdenZone,
  type BankAccount,
  type MenuCategory,
  type MenuItem,
  type PromoBanner,
  type StorefrontConfig,
  type StorefrontSettings,
} from '../data/menuData';
import { toLatinDigits } from '../utils/digits';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  isOfflineOrTimeoutError,
  isPermissionError,
} from './firebase';
import { restCommitDocument, restGetDocument } from './firestoreRest';

const STOREFRONT_DOC_PATH = 'storefront/public';
const ADMIN_SECURITY_DOC_PATH = 'storefront_admin/security';
const STOREFRONT_CACHE_KEY = 'joker_storefront_cache_v1';
const INITIAL_FETCH_TIMEOUT_MS = 2400;

export interface AdminSecurityRecord {
  passcodeSalt: string;
  passcodeHash: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface StorefrontSyncMeta {
  loading: boolean;
  isSyncedFromServer: boolean;
  hasSeededDoc: boolean;
  lastUpdatedAt: number | null;
  errorMessage: string | null;
}

function clampNum(val: unknown, fallback: number, min: number, max: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function cleanStr(val: unknown, fallback: string, maxLen: number): string {
  if (typeof val !== 'string') return fallback.slice(0, maxLen);
  const trimmed = val.trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : fallback.slice(0, maxLen);
}

function cleanOptionalStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function cleanDigits(val: unknown, fallback: string): string {
  const raw = typeof val === 'string' ? toLatinDigits(val).replace(/\D/g, '') : '';
  return raw.length >= 6 && raw.length <= 20 ? raw : fallback;
}

export function normalizeStorefrontConfig(raw: unknown): StorefrontConfig {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<StorefrontConfig>;
  const rawSettings = (obj.settings && typeof obj.settings === 'object'
    ? obj.settings
    : {}) as Partial<StorefrontSettings>;

  const settings: StorefrontSettings = {
    restaurantName: cleanStr(
      rawSettings.restaurantName,
      DEFAULT_STOREFRONT_SETTINGS.restaurantName,
      80
    ),
    restaurantSubtitle: cleanStr(
      rawSettings.restaurantSubtitle,
      DEFAULT_STOREFRONT_SETTINGS.restaurantSubtitle,
      160
    ),
    heroTitle: cleanStr(rawSettings.heroTitle, DEFAULT_STOREFRONT_SETTINGS.heroTitle, 120),
    heroSubtitle: cleanStr(
      rawSettings.heroSubtitle,
      DEFAULT_STOREFRONT_SETTINGS.heroSubtitle,
      200
    ),
    announcementBanner: cleanOptionalStr(rawSettings.announcementBanner, 200),
    isStoreOpen:
      typeof rawSettings.isStoreOpen === 'boolean'
        ? rawSettings.isStoreOpen
        : DEFAULT_STOREFRONT_SETTINGS.isStoreOpen,
    whatsappIntl: cleanDigits(rawSettings.whatsappIntl, DEFAULT_STOREFRONT_SETTINGS.whatsappIntl),
    whatsappLocal: cleanDigits(
      rawSettings.whatsappLocal,
      DEFAULT_STOREFRONT_SETTINGS.whatsappLocal
    ),
    accountHolder: cleanStr(
      rawSettings.accountHolder,
      DEFAULT_STOREFRONT_SETTINGS.accountHolder,
      120
    ),
    currencyLabel: cleanStr(
      rawSettings.currencyLabel,
      DEFAULT_STOREFRONT_SETTINGS.currencyLabel,
      20
    ),
  };

  const rawCategories = Array.isArray(obj.categories) ? obj.categories : [];
  const categories: MenuCategory[] = rawCategories
    .filter((c): c is MenuCategory => Boolean(c && typeof c === 'object'))
    .slice(0, 30)
    .map((cat, categoryIndex) => {
      const catName = cleanStr(cat.name, `قسم ${categoryIndex + 1}`, 80);
      const catEmoji = cleanStr(cat.emoji, '🍽️', 16);
      const rawItems = Array.isArray(cat.items) ? cat.items : [];
      const items: MenuItem[] = rawItems
        .filter((it): it is MenuItem => Boolean(it && typeof it === 'object'))
        .slice(0, 250)
        .map((item) => ({
          name: cleanStr(item.name, 'صنف', 120),
          price: Math.round(clampNum(item.price, 0, 0, 500000)),
          categoryIndex,
          categoryName: catName,
          emoji: catEmoji,
          available: item.available !== false,
        }));
      return {
        name: catName,
        emoji: catEmoji,
        items,
      };
    });

  const resolvedCategories =
    categories.length > 0 ? categories : DEFAULT_STOREFRONT_CONFIG.categories;

  const rawPromos = Array.isArray(obj.promos) ? obj.promos : null;
  const promos: PromoBanner[] = rawPromos
    ? rawPromos
        .filter((p): p is PromoBanner => Boolean(p && typeof p === 'object'))
        .slice(0, 25)
        .map((promo, idx) => {
          const base: PromoBanner = {
            id: cleanStr(promo.id, `promo-${idx + 1}`, 64),
            title: cleanStr(promo.title, 'عرض خاص', 120),
            subtitle: cleanOptionalStr(promo.subtitle, 160),
            price: Math.round(clampNum(promo.price, 0, 0, 500000)),
            itemName: cleanStr(promo.itemName, promo.title || 'صنف', 120),
            image: cleanOptionalStr(promo.image, 500),
            emoji: cleanStr(promo.emoji, '🔥', 16),
          };
          if (
            typeof promo.oldPrice === 'number' &&
            Number.isFinite(promo.oldPrice) &&
            promo.oldPrice > 0
          ) {
            base.oldPrice = Math.round(clampNum(promo.oldPrice, 0, 0, 500000));
          }
          return base;
        })
    : DEFAULT_STOREFRONT_CONFIG.promos;

  const rawZones = Array.isArray(obj.zones) ? obj.zones : [];
  const zones: AdenZone[] = rawZones
    .filter((z): z is AdenZone => Boolean(z && typeof z === 'object'))
    .slice(0, 200)
    .map((zone, idx) => ({
      name: cleanStr(zone.name, `منطقة ${idx + 1}`, 80),
      fee: Math.round(clampNum(zone.fee, 0, 0, 200000)),
      lat: Number(clampNum(zone.lat, 12.8468, -90, 90).toFixed(6)),
      lng: Number(clampNum(zone.lng, 45.0021, -180, 180).toFixed(6)),
    }));
  const resolvedZones = zones.length > 0 ? zones : DEFAULT_STOREFRONT_CONFIG.zones;

  const rawBanks = Array.isArray(obj.bankAccounts) ? obj.bankAccounts : null;
  const bankAccounts: BankAccount[] = rawBanks
    ? rawBanks
        .filter((b): b is BankAccount => Boolean(b && typeof b === 'object'))
        .slice(0, 20)
        .map((bank, idx) => ({
          id: cleanStr(bank.id, `bank-${idx + 1}`, 64),
          title: cleanStr(bank.title, `حساب ${idx + 1}`, 120),
          accountNumber: cleanStr(bank.accountNumber, '0000', 64),
          description: cleanOptionalStr(bank.description, 200),
        }))
    : DEFAULT_STOREFRONT_CONFIG.bankAccounts;

  return {
    settings,
    categories: resolvedCategories,
    promos,
    zones: resolvedZones,
    bankAccounts,
  };
}

function readCachedStorefront(): { config: StorefrontConfig; savedAt: number | null } | null {
  try {
    const raw = window.localStorage.getItem(STOREFRONT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { config?: unknown; savedAt?: number };
    if (!parsed || !parsed.config) return null;
    return {
      config: normalizeStorefrontConfig(parsed.config),
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : null,
    };
  } catch {
    return null;
  }
}

function writeCachedStorefront(config: StorefrontConfig): void {
  try {
    window.localStorage.setItem(
      STOREFRONT_CACHE_KEY,
      JSON.stringify({ config, savedAt: Date.now() })
    );
  } catch {
    // Ignore storage quota errors
  }
}

let activeStorefrontConfig: StorefrontConfig =
  readCachedStorefront()?.config || DEFAULT_STOREFRONT_CONFIG;

export function getActiveStorefrontConfig(): StorefrontConfig {
  return activeStorefrontConfig;
}

export function getActivePriceMap(): Record<string, number> {
  const map: Record<string, number> = {};
  for (const cat of activeStorefrontConfig.categories) {
    for (const item of cat.items) {
      map[item.name] = item.price;
    }
  }
  return map;
}

export function extractUpdatedAtMillis(raw: unknown): number | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as { updatedAt?: { toMillis?: () => number } | number | string };
  if (!obj.updatedAt) return null;
  if (typeof obj.updatedAt === 'object' && typeof obj.updatedAt.toMillis === 'function') {
    return obj.updatedAt.toMillis();
  }
  if (typeof obj.updatedAt === 'number') return obj.updatedAt;
  if (typeof obj.updatedAt === 'string') {
    const parsed = Date.parse(obj.updatedAt);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

export function subscribeToStorefrontConfig(
  onConfig: (config: StorefrontConfig) => void,
  onMeta: (meta: StorefrontSyncMeta) => void
): Unsubscribe {
  let active = true;
  let settledInitial = false;
  const cached = readCachedStorefront();
  if (cached) {
    activeStorefrontConfig = cached.config;
    onConfig(cached.config);
  }

  let syncMeta: StorefrontSyncMeta = {
    loading: true,
    isSyncedFromServer: false,
    hasSeededDoc: false,
    lastUpdatedAt: cached?.savedAt ?? null,
    errorMessage: null,
  };
  onMeta(syncMeta);

  const markReady = (patch: Partial<StorefrontSyncMeta>) => {
    if (!active) return;
    settledInitial = true;
    syncMeta = { ...syncMeta, loading: false, ...patch };
    onMeta(syncMeta);
  };

  // Fallback timeout so slow/offline networks never hang on the loading gate
  const timeoutTimer = window.setTimeout(() => {
    if (!settledInitial) {
      markReady({ errorMessage: null });
    }
  }, INITIAL_FETCH_TIMEOUT_MS);

  // Fast REST probe alongside real-time onSnapshot listener
  void restGetDocument<Record<string, unknown>>(STOREFRONT_DOC_PATH)
    .then((remoteDoc) => {
      if (!active) return;
      if (remoteDoc && typeof remoteDoc === 'object' && 'settings' in remoteDoc) {
        const normalized = normalizeStorefrontConfig(remoteDoc);
        activeStorefrontConfig = normalized;
        writeCachedStorefront(normalized);
        onConfig(normalized);
        markReady({
          isSyncedFromServer: true,
          hasSeededDoc: true,
          lastUpdatedAt: extractUpdatedAtMillis(remoteDoc) ?? Date.now(),
          errorMessage: null,
        });
      } else {
        // Document not yet published to Firestore; use defaults cleanly
        markReady({
          isSyncedFromServer: true,
          hasSeededDoc: false,
          errorMessage: null,
        });
      }
    })
    .catch((err) => {
      if (!active) return;
      if (isPermissionError(err)) {
        markReady({ errorMessage: 'تعذّر الوصول لإعدادات المتجر من السيرفر' });
      }
    });

  const docRef = doc(db, 'storefront', 'public');
  const sdkUnsub = onSnapshot(
    docRef,
    (snapshot) => {
      if (!active) return;
      if (snapshot.exists()) {
        const rawData = snapshot.data();
        const normalized = normalizeStorefrontConfig(rawData);
        activeStorefrontConfig = normalized;
        writeCachedStorefront(normalized);
        onConfig(normalized);
        markReady({
          isSyncedFromServer: true,
          hasSeededDoc: true,
          lastUpdatedAt: extractUpdatedAtMillis(rawData) ?? Date.now(),
          errorMessage: null,
        });
      } else {
        markReady({
          isSyncedFromServer: true,
          hasSeededDoc: false,
          errorMessage: null,
        });
      }
    },
    (error) => {
      if (!active) return;
      if (isPermissionError(error)) {
        try {
          handleFirestoreError(error, OperationType.GET, STOREFRONT_DOC_PATH);
        } catch {
          // Handled and logged
        }
        markReady({ errorMessage: 'صلاحيات القراءة غير كافية' });
      } else if (!settledInitial && !isOfflineOrTimeoutError(error)) {
        markReady({ errorMessage: null });
      }
    }
  );

  return () => {
    active = false;
    window.clearTimeout(timeoutTimer);
    sdkUnsub();
  };
}

export async function fetchStorefrontOnce(): Promise<{
  config: StorefrontConfig;
  exists: boolean;
}> {
  try {
    const snap = await getDoc(doc(db, 'storefront', 'public'));
    if (snap.exists()) {
      const normalized = normalizeStorefrontConfig(snap.data());
      activeStorefrontConfig = normalized;
      writeCachedStorefront(normalized);
      return { config: normalized, exists: true };
    }
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.GET, STOREFRONT_DOC_PATH);
    }
  }

  try {
    const restDoc = await restGetDocument<Record<string, unknown>>(STOREFRONT_DOC_PATH);
    if (restDoc && 'settings' in restDoc) {
      const normalized = normalizeStorefrontConfig(restDoc);
      activeStorefrontConfig = normalized;
      writeCachedStorefront(normalized);
      return { config: normalized, exists: true };
    }
  } catch (restErr) {
    if (isPermissionError(restErr)) {
      handleFirestoreError(restErr, OperationType.GET, STOREFRONT_DOC_PATH);
    }
  }

  return { config: activeStorefrontConfig, exists: false };
}

function sanitizeConfigForStorage(config: StorefrontConfig, uid: string) {
  const normalized = normalizeStorefrontConfig(config);
  const compactCategories = normalized.categories.map((cat) => ({
    name: cat.name,
    emoji: cat.emoji,
    items: cat.items.map((item) => ({
      name: item.name,
      price: item.price,
      available: item.available !== false,
    })),
  }));

  return {
    normalized,
    fields: {
      settings: normalized.settings,
      categories: compactCategories,
      promos: normalized.promos,
      zones: normalized.zones,
      bankAccounts: normalized.bankAccounts,
      updatedBy: uid,
    },
  };
}

export async function saveStorefrontConfig(config: StorefrontConfig): Promise<StorefrontConfig> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('يجب تسجيل الدخول بحساب الإدارة لحفظ التعديلات');
  }

  const { normalized, fields } = sanitizeConfigForStorage(config, user.uid);

  try {
    await setDoc(doc(db, 'storefront', 'public'), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (sdkErr) {
    if (isPermissionError(sdkErr)) {
      handleFirestoreError(sdkErr, OperationType.WRITE, STOREFRONT_DOC_PATH);
    }
    try {
      await restCommitDocument({
        docPath: STOREFRONT_DOC_PATH,
        fields,
        serverTimestampFields: ['updatedAt'],
      });
    } catch (restErr) {
      if (isPermissionError(restErr)) {
        handleFirestoreError(restErr, OperationType.WRITE, STOREFRONT_DOC_PATH);
      }
      throw restErr;
    }
  }

  activeStorefrontConfig = normalized;
  writeCachedStorefront(normalized);
  return normalized;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateRandomHexSalt(byteLen = 16): string {
  const arr = new Uint8Array(byteLen);
  window.crypto.getRandomValues(arr);
  return bytesToHex(arr);
}

async function sha256Hex(input: string): Promise<string> {
  if (!window.crypto?.subtle) {
    throw new Error('WebCrypto غير متاح في هذا المتصفح، استخدم HTTPS لتأمين كلمة المرور');
  }
  const encoded = new TextEncoder().encode(input);
  const digest = await window.crypto.subtle.digest('SHA-256', encoded);
  return bytesToHex(new Uint8Array(digest));
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function fetchAdminSecurityStatus(): Promise<{
  configured: boolean;
  record: AdminSecurityRecord | null;
}> {
  if (!auth.currentUser) {
    return { configured: false, record: null };
  }
  try {
    const snap = await getDoc(doc(db, 'storefront_admin', 'security'));
    if (snap.exists()) {
      const data = snap.data() as AdminSecurityRecord;
      if (data?.passcodeSalt && data?.passcodeHash) {
        return { configured: true, record: data };
      }
    }
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.GET, ADMIN_SECURITY_DOC_PATH);
    }
  }

  try {
    const restDoc = await restGetDocument<AdminSecurityRecord>(ADMIN_SECURITY_DOC_PATH);
    if (restDoc?.passcodeSalt && restDoc?.passcodeHash) {
      return { configured: true, record: restDoc };
    }
  } catch (restErr) {
    if (isPermissionError(restErr)) {
      handleFirestoreError(restErr, OperationType.GET, ADMIN_SECURITY_DOC_PATH);
    }
  }

  return { configured: false, record: null };
}

export async function setAdminPasscode(passcode: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('يجب تسجيل الدخول بحساب الإدارة أولاً');
  }
  const clean = passcode.trim();
  if (clean.length < 4 || clean.length > 64) {
    throw new Error('كلمة مرور لوحة التحكم يجب أن تكون بين 4 و 64 حرفاً');
  }

  const passcodeSalt = generateRandomHexSalt(16);
  const passcodeHash = await sha256Hex(`${passcodeSalt}:${clean}`);
  const fields = {
    passcodeSalt,
    passcodeHash,
    updatedBy: user.uid,
  };

  try {
    await setDoc(doc(db, 'storefront_admin', 'security'), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.WRITE, ADMIN_SECURITY_DOC_PATH);
    }
    try {
      await restCommitDocument({
        docPath: ADMIN_SECURITY_DOC_PATH,
        fields,
        serverTimestampFields: ['updatedAt'],
      });
    } catch (restErr) {
      if (isPermissionError(restErr)) {
        handleFirestoreError(restErr, OperationType.WRITE, ADMIN_SECURITY_DOC_PATH);
      }
      throw restErr;
    }
  }
}

export async function verifyAdminPasscode(
  passcode: string
): Promise<{ ok: boolean; notConfigured?: boolean }> {
  const status = await fetchAdminSecurityStatus();
  if (!status.configured || !status.record) {
    return { ok: false, notConfigured: true };
  }
  const candidate = await sha256Hex(`${status.record.passcodeSalt}:${passcode.trim()}`);
  return {
    ok: constantTimeEquals(candidate, status.record.passcodeHash),
  };
}
