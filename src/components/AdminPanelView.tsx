import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  Check,
  ClipboardList,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import {
  DEFAULT_STOREFRONT_CONFIG,
  formatYER,
  normalizeArabic,
  type AdenZone,
  type BankAccount,
  type PromoBanner,
  type StorefrontConfig,
} from '../data/menuData';
import { useStorefront } from '../context/StorefrontContext';
import {
  ADMIN_PRIMARY_EMAIL,
  checkIsAdminUser,
  fetchRecentOrdersForAdmin,
  logout,
  signInAdminWithEmail,
  signInWithGoogle,
  updateOrderStatusAsAdmin,
  type OrderRecord,
} from '../services/authService';
import {
  fetchAdminSecurityStatus,
  saveStorefrontConfig,
  setAdminPasscode,
  verifyAdminPasscode,
} from '../services/storefrontService';
import { toLatinDigits } from '../utils/digits';

interface AdminPanelViewProps {
  user: User | null;
  onBack: () => void;
}

type AdminTab =
  | 'settings'
  | 'menu'
  | 'promos'
  | 'zones'
  | 'banks'
  | 'orders'
  | 'security';

function cloneConfig(cfg: StorefrontConfig): StorefrontConfig {
  return {
    settings: { ...cfg.settings },
    categories: cfg.categories.map((c) => ({
      ...c,
      items: c.items.map((it) => ({ ...it })),
    })),
    promos: cfg.promos.map((p) => ({ ...p })),
    zones: cfg.zones.map((z) => ({ ...z })),
    bankAccounts: cfg.bankAccounts.map((b) => ({ ...b })),
  };
}

export function AdminPanelView({ user, onBack }: AdminPanelViewProps) {
  const { config, hasSeededDoc, lastUpdatedAt, refreshStorefront } = useStorefront();

  // Layer 1: Firebase Admin Verification
  const [adminCheckLoading, setAdminCheckLoading] = useState(true);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState(false);
  const [loginEmail, setLoginEmail] = useState(ADMIN_PRIMARY_EMAIL);
  const [loginPassword, setLoginPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Layer 2: In-App Salted Passcode Gate
  const [securityChecking, setSecurityChecking] = useState(false);
  const [passcodeConfigured, setPasscodeConfigured] = useState<boolean | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [passcodeConfirm, setPasscodeConfirm] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [passcodeError, setPasscodeError] = useState<string | null>(null);
  const [passcodeBusy, setPasscodeBusy] = useState(false);

  // Panel State
  const [activeTab, setActiveTab] = useState<AdminTab>('settings');
  const [draft, setDraft] = useState<StorefrontConfig>(() => cloneConfig(config));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Menu Editor Filters
  const [activeCategoryIdx, setActiveCategoryIdx] = useState(0);
  const [itemSearch, setItemSearch] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryEmoji, setNewCategoryEmoji] = useState('🍽️');
  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');

  // Zone Editor Filter
  const [zoneSearch, setZoneSearch] = useState('');

  // Orders Management
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  // Change Passcode inside Security Tab
  const [nextPasscode, setNextPasscode] = useState('');
  const [nextPasscodeConfirm, setNextPasscodeConfirm] = useState('');
  const [passcodeChangeMsg, setPasscodeChangeMsg] = useState<string | null>(null);
  const [passcodeChangeErr, setPasscodeChangeErr] = useState<string | null>(null);

  // Sync draft when external config updates and user has no unsaved edits
  useEffect(() => {
    if (!dirty) {
      setDraft(cloneConfig(config));
    }
  }, [config, dirty]);

  // Verify Layer 1 Firebase Admin status
  useEffect(() => {
    let mounted = true;
    setAdminCheckLoading(true);
    setUnlocked(false);
    setPasscodeConfigured(null);

    void checkIsAdminUser(user).then((ok) => {
      if (!mounted) return;
      setIsFirebaseAdmin(ok);
      setAdminCheckLoading(false);
    });

    return () => {
      mounted = false;
    };
  }, [user]);

  // Check Layer 2 Admin Passcode configuration once Firebase admin is verified
  useEffect(() => {
    if (!isFirebaseAdmin) return;
    let mounted = true;
    setSecurityChecking(true);
    void fetchAdminSecurityStatus()
      .then((res) => {
        if (!mounted) return;
        setPasscodeConfigured(res.configured);
      })
      .catch(() => {
        if (!mounted) return;
        setPasscodeConfigured(false);
      })
      .finally(() => {
        if (mounted) setSecurityChecking(false);
      });
    return () => {
      mounted = false;
    };
  }, [isFirebaseAdmin]);

  const loadOrders = async () => {
    setOrdersLoading(true);
    setOrdersError(null);
    try {
      const list = await fetchRecentOrdersForAdmin(50);
      setOrders(list);
    } catch (err) {
      setOrdersError(
        err instanceof Error ? err.message : 'تعذّر جلب قائمة الطلبات من السيرفر'
      );
    } finally {
      setOrdersLoading(false);
    }
  };

  useEffect(() => {
    if (unlocked && activeTab === 'orders' && orders.length === 0 && !ordersLoading) {
      void loadOrders();
    }
  }, [unlocked, activeTab]);

  const updateDraft = (updater: (prev: StorefrontConfig) => StorefrontConfig) => {
    setDraft((prev) => updater(prev));
    setDirty(true);
    setSaveMessage(null);
    setSaveError(null);
  };

  const handlePublish = async () => {
    setSaving(true);
    setSaveMessage(null);
    setSaveError(null);
    try {
      const saved = await saveStorefrontConfig(draft);
      setDraft(cloneConfig(saved));
      setDirty(false);
      setSaveMessage('تم نشر التحديثات بنجاح وستظهر فوراً لجميع المستخدمين');
      await refreshStorefront();
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'تعذّر حفظ التعديلات. تحقق من صلاحيات الإدارة والاتصال'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleGoogleAdminSignIn = async () => {
    setLoginBusy(true);
    setLoginError(null);
    const err = await signInWithGoogle();
    setLoginBusy(false);
    if (err) setLoginError(err);
  };

  const handleEmailAdminSignIn = async (e: FormEvent) => {
    e.preventDefault();
    if (!loginEmail.trim() || !loginPassword) {
      setLoginError('أدخل البريد الإلكتروني وكلمة المرور');
      return;
    }
    setLoginBusy(true);
    setLoginError(null);
    const err = await signInAdminWithEmail(loginEmail, loginPassword);
    setLoginBusy(false);
    if (err) setLoginError(err);
  };

  const handleSetupOrVerifyPasscode = async (e: FormEvent) => {
    e.preventDefault();
    setPasscodeError(null);
    const clean = passcodeInput.trim();

    if (passcodeConfigured === false) {
      if (clean.length < 4) {
        setPasscodeError('اختر كلمة مرور من 4 أحرف أو أرقام على الأقل');
        return;
      }
      if (clean !== passcodeConfirm.trim()) {
        setPasscodeError('كلمتا المرور غير متطابقتين');
        return;
      }
      setPasscodeBusy(true);
      try {
        await setAdminPasscode(clean);
        setPasscodeConfigured(true);
        setUnlocked(true);
        setPasscodeInput('');
        setPasscodeConfirm('');
      } catch (err) {
        setPasscodeError(
          err instanceof Error ? err.message : 'تعذّر حفظ كلمة مرور لوحة الإدارة'
        );
      } finally {
        setPasscodeBusy(false);
      }
      return;
    }

    if (!clean) {
      setPasscodeError('أدخل كلمة مرور لوحة الإدارة');
      return;
    }
    setPasscodeBusy(true);
    try {
      const result = await verifyAdminPasscode(clean);
      if (result.notConfigured) {
        setPasscodeConfigured(false);
      } else if (result.ok) {
        setUnlocked(true);
        setPasscodeInput('');
      } else {
        setPasscodeError('كلمة مرور لوحة الإدارة غير صحيحة');
      }
    } catch {
      setPasscodeError('تعذّر التحقق من كلمة المرور، حاول مرة أخرى');
    } finally {
      setPasscodeBusy(false);
    }
  };

  const handleChangePasscode = async (e: FormEvent) => {
    e.preventDefault();
    setPasscodeChangeMsg(null);
    setPasscodeChangeErr(null);
    const clean = nextPasscode.trim();
    if (clean.length < 4) {
      setPasscodeChangeErr('كلمة المرور يجب أن تكون 4 أحرف أو أرقام على الأقل');
      return;
    }
    if (clean !== nextPasscodeConfirm.trim()) {
      setPasscodeChangeErr('كلمتا المرور غير متطابقتين');
      return;
    }
    setPasscodeBusy(true);
    try {
      await setAdminPasscode(clean);
      setNextPasscode('');
      setNextPasscodeConfirm('');
      setPasscodeChangeMsg('تم تحديث كلمة مرور لوحة الإدارة بنجاح');
    } catch (err) {
      setPasscodeChangeErr(
        err instanceof Error ? err.message : 'تعذّر تحديث كلمة المرور'
      );
    } finally {
      setPasscodeBusy(false);
    }
  };

  const safeCatIdx = Math.min(
    Math.max(0, activeCategoryIdx),
    Math.max(0, draft.categories.length - 1)
  );
  const currentCategory = draft.categories[safeCatIdx];

  const normalizedItemSearch = normalizeArabic(itemSearch);
  const filteredCategoryItems = useMemo(() => {
    if (!currentCategory) return [];
    return currentCategory.items
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => {
        if (!normalizedItemSearch) return true;
        return normalizeArabic(item.name).includes(normalizedItemSearch);
      });
  }, [currentCategory, normalizedItemSearch]);

  const normalizedZoneSearch = normalizeArabic(zoneSearch);
  const filteredZones = useMemo(() => {
    return draft.zones
      .map((zone, idx) => ({ zone, idx }))
      .filter(({ zone }) => {
        if (!normalizedZoneSearch) return true;
        return normalizeArabic(zone.name).includes(normalizedZoneSearch);
      });
  }, [draft.zones, normalizedZoneSearch]);

  const totalItemCount = draft.categories.reduce((sum, c) => sum + c.items.length, 0);

  // Render Gate 1: Checking Firebase Admin Auth
  if (adminCheckLoading || (isFirebaseAdmin && securityChecking)) {
    return (
      <div className="max-w-lg mx-auto px-4 pt-12 pb-[calc(4rem+var(--safe-bottom))] text-center">
        <div className="w-10 h-10 mx-auto rounded-full border-4 border-[#E31E24] border-t-transparent animate-spin mb-3" />
        <p className="text-sm font-bold text-[#6E6D68] dark:text-[#A1A1AA]">
          جاري التحقق من صلاحيات الإدارة...
        </p>
      </div>
    );
  }

  // Render Gate 1B: Not Signed In as Admin
  if (!isFirebaseAdmin) {
    return (
      <div className="max-w-md mx-auto px-4 pt-6 pb-[calc(4rem+var(--safe-bottom))]">
        <button
          type="button"
          onClick={onBack}
          className="mb-4 min-h-[42px] px-3.5 py-2 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] bg-white dark:bg-[#1D1D20] text-xs font-bold flex items-center gap-2 cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة للتطبيق</span>
        </button>

        <div className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-3xl p-6 space-y-5">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FFF6D9] dark:bg-[#2A261B] text-[#E31E24] flex items-center justify-center">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
              دخول لوحة إدارة المتجر
            </h1>
            <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA] leading-relaxed">
              لأمان بيانات المتجر والأسعار، يتطلب الحفظ المباشر تسجيل الدخول بحساب الإدارة
              المصرّح به (<span className="font-mono-num">{ADMIN_PRIMARY_EMAIL}</span>).
            </p>
          </div>

          {user && (
            <div className="p-3 rounded-2xl bg-[#FAF9F6] dark:bg-[#27272B] border border-[#E8E5DF] dark:border-[#2E2E34] flex items-center justify-between gap-2 text-xs">
              <span className="text-[#6E6D68] dark:text-[#A1A1AA] truncate">
                الحساب الحالي: {user.email || user.uid}
              </span>
              <button
                type="button"
                onClick={() => void logout()}
                className="text-[#E31E24] font-bold shrink-0 cursor-pointer"
              >
                تبديل الحساب
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleAdminSignIn}
            disabled={loginBusy}
            className="w-full min-h-[46px] py-3 px-4 rounded-xl bg-[#E31E24] hover:bg-[#C8191F] disabled:opacity-60 text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>
              {loginBusy ? 'جاري تسجيل الدخول...' : 'الدخول السريع بحساب Google الإداري'}
            </span>
          </button>

          <div className="relative flex items-center justify-center">
            <div className="border-t border-[#E8E5DF] dark:border-[#2E2E34] w-full" />
            <span className="bg-white dark:bg-[#1D1D20] px-3 text-[11px] text-[#8E8C86] shrink-0">
              أو عبر البريد وكلمة المرور
            </span>
            <div className="border-t border-[#E8E5DF] dark:border-[#2E2E34] w-full" />
          </div>

          <form onSubmit={handleEmailAdminSignIn} className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                بريد الإدارة
              </label>
              <input
                type="email"
                dir="ltr"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-[#F39200]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                كلمة مرور حساب Firebase
              </label>
              <input
                type="password"
                dir="ltr"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm focus:outline-none focus:ring-2 focus:ring-[#F39200]"
              />
            </div>

            {loginError && (
              <p className="text-xs font-bold text-[#E31E24] bg-[#E31E24]/10 p-2.5 rounded-xl">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              disabled={loginBusy}
              className="w-full min-h-[44px] py-2.5 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] text-sm font-bold hover:border-[#E31E24] cursor-pointer"
            >
              تسجيل الدخول بالبريد
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Render Gate 2: Salted Passcode Lock / Setup
  if (!unlocked) {
    const isFirstTimeSetup = passcodeConfigured === false;
    return (
      <div className="max-w-md mx-auto px-4 pt-6 pb-[calc(4rem+var(--safe-bottom))]">
        <button
          type="button"
          onClick={onBack}
          className="mb-4 min-h-[42px] px-3.5 py-2 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] bg-white dark:bg-[#1D1D20] text-xs font-bold flex items-center gap-2 cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة للتطبيق</span>
        </button>

        <form
          onSubmit={handleSetupOrVerifyPasscode}
          className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-3xl p-6 space-y-4"
        >
          <div className="text-center space-y-2">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FFF6D9] dark:bg-[#2A261B] text-[#E31E24] flex items-center justify-center">
              <KeyRound className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
              {isFirstTimeSetup
                ? 'تعيين كلمة مرور لوحة التحكم'
                : 'قفل الأمان للوحة التحكم'}
            </h1>
            <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA] leading-relaxed">
              {isFirstTimeSetup
                ? 'هذه المرة الأولى لفتح اللوحة. اختر كلمة مرور سرية لحماية تعديلات الأسعار والقائمة (تُحفظ مشفرة في السيرفر).'
                : 'أدخل كلمة مرور لوحة الإدارة لفتح التعديلات ونشر التحديثات الفورية.'}
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
              {isFirstTimeSetup ? 'كلمة المرور الجديدة' : 'كلمة مرور لوحة الإدارة'}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#8E8C86] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showPasscode ? 'text' : 'password'}
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="••••••"
                className="w-full pr-10 pl-10 py-3 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm focus:outline-none focus:ring-2 focus:ring-[#F39200]"
              />
              <button
                type="button"
                onClick={() => setShowPasscode((v) => !v)}
                aria-label={showPasscode ? 'إخفاء' : 'إظهار'}
                className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[#6E6D68] cursor-pointer"
              >
                {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {isFirstTimeSetup && (
            <div>
              <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                تأكيد كلمة المرور
              </label>
              <input
                type={showPasscode ? 'text' : 'password'}
                value={passcodeConfirm}
                onChange={(e) => setPasscodeConfirm(e.target.value)}
                placeholder="••••••"
                className="w-full px-3.5 py-3 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm focus:outline-none focus:ring-2 focus:ring-[#F39200]"
              />
            </div>
          )}

          {passcodeError && (
            <p className="text-xs font-bold text-[#E31E24] bg-[#E31E24]/10 p-2.5 rounded-xl">
              {passcodeError}
            </p>
          )}

          <button
            type="submit"
            disabled={passcodeBusy}
            className="w-full min-h-[48px] py-3 rounded-xl bg-[#E31E24] hover:bg-[#C8191F] disabled:opacity-60 text-white text-sm font-extrabold cursor-pointer"
          >
            {passcodeBusy
              ? 'جاري التحقق...'
              : isFirstTimeSetup
              ? 'حفظ كلمة المرور وفتح اللوحة'
              : 'فتح لوحة التحكم'}
          </button>
        </form>
      </div>
    );
  }

  const tabs: Array<{ id: AdminTab; label: string; icon: typeof Settings }> = [
    { id: 'settings', label: 'الإعدادات والنصوص', icon: Settings },
    { id: 'menu', label: `القائمة (${totalItemCount})`, icon: UtensilsCrossed },
    { id: 'promos', label: `العروض (${draft.promos.length})`, icon: Sparkles },
    { id: 'zones', label: `المناطق (${draft.zones.length})`, icon: MapPin },
    { id: 'banks', label: `البنوك (${draft.bankAccounts.length})`, icon: CreditCard },
    { id: 'orders', label: 'الطلبات', icon: ClipboardList },
    { id: 'security', label: 'الأمان والربط', icon: KeyRound },
  ];

  const isEditableTab =
    activeTab === 'settings' ||
    activeTab === 'menu' ||
    activeTab === 'promos' ||
    activeTab === 'zones' ||
    activeTab === 'banks';

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-[calc(7.5rem+var(--safe-bottom))]">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="العودة للتطبيق"
            className="w-10 h-10 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] bg-white dark:bg-[#1D1D20] flex items-center justify-center hover:border-[#E31E24] cursor-pointer"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-lg sm:text-2xl font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
              لوحة إدارة المتجر
            </h1>
            <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
              {hasSeededDoc
                ? `متصل بالسيرفر مباشرة${
                    lastUpdatedAt
                      ? ` · آخر مزامنة ${new Intl.DateTimeFormat('ar-YE', {
                          timeStyle: 'short',
                        }).format(lastUpdatedAt)}`
                      : ''
                  }`
                : 'بانتظار نشر الإعدادات لأول مرة في Firestore'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setUnlocked(false)}
          className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] bg-white dark:bg-[#1D1D20] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Lock className="w-3.5 h-3.5 text-[#E31E24]" />
          <span>قفل اللوحة</span>
        </button>
      </div>

      {/* First-time seed prompt */}
      {!hasSeededDoc && (
        <div className="mb-4 rounded-2xl border border-[#F39200]/40 bg-[#FFF6D9] dark:bg-[#2A2418] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm font-bold text-[#8A5300] dark:text-[#FBD96A]">
            لم يتم نشر بيانات المتجر في السيرفر بعد. اضغط «نشر الإعدادات» لرفع القائمة الكاملة فوراً.
          </div>
          <button
            type="button"
            onClick={() => void handlePublish()}
            disabled={saving}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#E31E24] text-white text-xs font-extrabold cursor-pointer"
          >
            نشر الآن
          </button>
        </div>
      )}

      {/* Feedback Banner */}
      {(saveMessage || saveError) && (
        <div
          role="status"
          className={`mb-4 rounded-2xl p-3.5 text-xs sm:text-sm font-bold flex items-center gap-2 ${
            saveError
              ? 'bg-[#E31E24]/10 border border-[#E31E24]/30 text-[#E31E24]'
              : 'bg-[#95C11F]/15 border border-[#95C11F]/40 text-[#5C7D0C] dark:text-[#A6D629]'
          }`}
        >
          {!saveError && <Check className="w-4 h-4 shrink-0" />}
          <span>{saveError || saveMessage}</span>
        </div>
      )}

      {/* Scrollable Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-3 mb-4">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#E31E24] border-[#E31E24] text-white'
                  : 'bg-white dark:bg-[#1D1D20] border-[#E8E5DF] dark:border-[#2E2E34] text-[#1C1C1E] dark:text-[#E4E4E7]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: SETTINGS & TEXTS */}
      {activeTab === 'settings' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold">حالة استقبال الطلبات</h2>
              <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
                أغلق الطلبات مؤقتاً في أوقات الإجازة أو الضغط، وتنعكس فوراً لدى جميع العملاء
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                updateDraft((prev) => ({
                  ...prev,
                  settings: {
                    ...prev.settings,
                    isStoreOpen: !prev.settings.isStoreOpen,
                  },
                }))
              }
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-extrabold shrink-0 cursor-pointer transition-colors ${
                draft.settings.isStoreOpen
                  ? 'bg-[#95C11F] text-[#1C1C1E]'
                  : 'bg-[#E31E24] text-white'
              }`}
            >
              {draft.settings.isStoreOpen ? 'المطعم مفتوح ✓' : 'المطعم مغلق مؤقتاً'}
            </button>
          </div>

          <div className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                اسم المطعم / التطبيق
              </label>
              <input
                type="text"
                maxLength={80}
                value={draft.settings.restaurantName}
                onChange={(e) =>
                  updateDraft((p) => ({
                    ...p,
                    settings: { ...p.settings, restaurantName: e.target.value },
                  }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                العملة المعروضة
              </label>
              <input
                type="text"
                maxLength={20}
                value={draft.settings.currencyLabel}
                onChange={(e) =>
                  updateDraft((p) => ({
                    ...p,
                    settings: { ...p.settings, currencyLabel: e.target.value },
                  }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                العنوان الفرعي / موقع المطعم
              </label>
              <input
                type="text"
                maxLength={160}
                value={draft.settings.restaurantSubtitle}
                onChange={(e) =>
                  updateDraft((p) => ({
                    ...p,
                    settings: { ...p.settings, restaurantSubtitle: e.target.value },
                  }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                العنوان الترحيبي الرئيسي
              </label>
              <input
                type="text"
                maxLength={120}
                value={draft.settings.heroTitle}
                onChange={(e) =>
                  updateDraft((p) => ({
                    ...p,
                    settings: { ...p.settings, heroTitle: e.target.value },
                  }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                الوصف الترحيبي
              </label>
              <input
                type="text"
                maxLength={200}
                value={draft.settings.heroSubtitle}
                onChange={(e) =>
                  updateDraft((p) => ({
                    ...p,
                    settings: { ...p.settings, heroSubtitle: e.target.value },
                  }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                شريط التنبيه أو الإعلان (اختياري — اتركه فارغاً لإخفائه)
              </label>
              <input
                type="text"
                maxLength={200}
                value={draft.settings.announcementBanner}
                onChange={(e) =>
                  updateDraft((p) => ({
                    ...p,
                    settings: { ...p.settings, announcementBanner: e.target.value },
                  }))
                }
                placeholder="مثال: توصيل مجاني للمنصورة اليوم على الطلبات فوق 10,000 ريال"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                رقم واتساب الدولي (بدون +)
              </label>
              <input
                type="tel"
                dir="ltr"
                maxLength={20}
                value={draft.settings.whatsappIntl}
                onChange={(e) =>
                  updateDraft((p) => ({
                    ...p,
                    settings: {
                      ...p.settings,
                      whatsappIntl: toLatinDigits(e.target.value).replace(/\D/g, ''),
                    },
                  }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm font-mono-num"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                رقم واتساب المحلي الظاهر للعملاء
              </label>
              <input
                type="tel"
                dir="ltr"
                maxLength={20}
                value={draft.settings.whatsappLocal}
                onChange={(e) =>
                  updateDraft((p) => ({
                    ...p,
                    settings: {
                      ...p.settings,
                      whatsappLocal: toLatinDigits(e.target.value).replace(/\D/g, ''),
                    },
                  }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm font-mono-num"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                اسم صاحب الحساب البنكي للتحويلات
              </label>
              <input
                type="text"
                maxLength={120}
                value={draft.settings.accountHolder}
                onChange={(e) =>
                  updateDraft((p) => ({
                    ...p,
                    settings: { ...p.settings, accountHolder: e.target.value },
                  }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MENU & PRICES */}
      {activeTab === 'menu' && (
        <div className="space-y-4">
          {/* Category Pills + Add Category */}
          <div className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {draft.categories.map((cat, idx) => (
                <button
                  key={`${cat.name}-${idx}`}
                  type="button"
                  onClick={() => setActiveCategoryIdx(idx)}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 border cursor-pointer ${
                    idx === safeCatIdx
                      ? 'bg-[#1C1C1E] dark:bg-[#F5F3EF] text-white dark:text-[#1C1C1E] border-transparent'
                      : 'bg-[#FAF9F6] dark:bg-[#27272B] border-[#E8E5DF] dark:border-[#2E2E34]'
                  }`}
                >
                  <span>{cat.emoji}</span>
                  <span>{cat.name}</span>
                  <span className="opacity-70 font-mono-num">({cat.items.length})</span>
                </button>
              ))}
            </div>

            {/* Add New Category */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E8E5DF] dark:border-[#2E2E34]">
              <input
                type="text"
                maxLength={16}
                value={newCategoryEmoji}
                onChange={(e) => setNewCategoryEmoji(e.target.value)}
                placeholder="🍔"
                aria-label="أيقونة القسم"
                className="w-14 px-2 py-2 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-center text-sm"
              />
              <input
                type="text"
                maxLength={80}
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="اسم قسم جديد..."
                className="flex-1 min-w-[140px] px-3 py-2 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-xs sm:text-sm"
              />
              <button
                type="button"
                onClick={() => {
                  const cleanName = newCategoryName.trim();
                  if (!cleanName || draft.categories.length >= 30) return;
                  updateDraft((p) => ({
                    ...p,
                    categories: [
                      ...p.categories,
                      {
                        name: cleanName,
                        emoji: newCategoryEmoji.trim() || '🍽️',
                        items: [],
                      },
                    ],
                  }));
                  setActiveCategoryIdx(draft.categories.length);
                  setNewCategoryName('');
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#95C11F] text-[#1C1C1E] text-xs font-extrabold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة قسم</span>
              </button>
            </div>
          </div>

          {currentCategory && (
            <div className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-4 space-y-4">
              {/* Edit Selected Category Header */}
              <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-[#E8E5DF] dark:border-[#2E2E34]">
                <input
                  type="text"
                  maxLength={16}
                  value={currentCategory.emoji}
                  onChange={(e) =>
                    updateDraft((p) => {
                      const next = [...p.categories];
                      next[safeCatIdx] = { ...next[safeCatIdx], emoji: e.target.value };
                      return { ...p, categories: next };
                    })
                  }
                  className="w-14 px-2 py-2 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-center text-sm"
                />
                <input
                  type="text"
                  maxLength={80}
                  value={currentCategory.name}
                  onChange={(e) =>
                    updateDraft((p) => {
                      const next = [...p.categories];
                      const nextName = e.target.value;
                      next[safeCatIdx] = {
                        ...next[safeCatIdx],
                        name: nextName,
                        items: next[safeCatIdx].items.map((it) => ({
                          ...it,
                          categoryName: nextName,
                        })),
                      };
                      return { ...p, categories: next };
                    })
                  }
                  className="flex-1 min-w-[160px] px-3 py-2 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm font-bold"
                />
                {draft.categories.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      updateDraft((p) => ({
                        ...p,
                        categories: p.categories.filter((_, idx) => idx !== safeCatIdx),
                      }));
                      setActiveCategoryIdx(0);
                    }}
                    className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold text-[#E31E24] hover:bg-[#E31E24]/10 flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>حذف القسم</span>
                  </button>
                )}
              </div>

              {/* Add Item to Selected Category */}
              <div className="flex flex-wrap items-center gap-2 bg-[#FAF9F6] dark:bg-[#27272B]/50 p-3 rounded-xl">
                <input
                  type="text"
                  maxLength={120}
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  placeholder="اسم الصنف الجديد..."
                  className="flex-1 min-w-[160px] px-3 py-2 rounded-xl bg-white dark:bg-[#1D1D20] text-xs sm:text-sm border border-[#E8E5DF] dark:border-[#2E2E34]"
                />
                <input
                  type="number"
                  min={0}
                  max={500000}
                  value={newItemPrice}
                  onChange={(e) => setNewItemPrice(e.target.value)}
                  placeholder="السعر"
                  className="w-28 px-3 py-2 rounded-xl bg-white dark:bg-[#1D1D20] text-xs sm:text-sm font-mono-num border border-[#E8E5DF] dark:border-[#2E2E34]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const cleanName = newItemName.trim();
                    const parsedPrice = Math.max(0, Math.round(Number(newItemPrice) || 0));
                    if (!cleanName || currentCategory.items.length >= 250) return;
                    updateDraft((p) => {
                      const next = [...p.categories];
                      const target = next[safeCatIdx];
                      next[safeCatIdx] = {
                        ...target,
                        items: [
                          {
                            name: cleanName,
                            price: parsedPrice,
                            categoryIndex: safeCatIdx,
                            categoryName: target.name,
                            emoji: target.emoji,
                            available: true,
                          },
                          ...target.items,
                        ],
                      };
                      return { ...p, categories: next };
                    });
                    setNewItemName('');
                    setNewItemPrice('');
                  }}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#E31E24] text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة صنف</span>
                </button>
              </div>

              {/* Search Items inside Category */}
              <div className="relative">
                <Search className="w-4 h-4 text-[#8E8C86] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={itemSearch}
                  onChange={(e) => setItemSearch(e.target.value)}
                  placeholder="ابحث داخل هذا القسم..."
                  className="w-full pr-10 pl-3 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-xs sm:text-sm"
                />
              </div>

              {/* Items List */}
              <div className="space-y-2.5 max-h-[55vh] overflow-y-auto pr-0.5">
                {filteredCategoryItems.map(({ item, idx }) => (
                  <div
                    key={`${idx}-${item.name}`}
                    className="p-3 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] bg-[#FAF9F6] dark:bg-[#27272B]/40 flex flex-wrap items-center gap-2.5"
                  >
                    <input
                      type="text"
                      maxLength={120}
                      value={item.name}
                      onChange={(e) =>
                        updateDraft((p) => {
                          const next = [...p.categories];
                          const items = [...next[safeCatIdx].items];
                          items[idx] = { ...items[idx], name: e.target.value };
                          next[safeCatIdx] = { ...next[safeCatIdx], items };
                          return { ...p, categories: next };
                        })
                      }
                      className="flex-1 min-w-[160px] px-3 py-2 rounded-xl bg-white dark:bg-[#1D1D20] text-xs sm:text-sm font-bold border border-[#E8E5DF] dark:border-[#2E2E34]"
                    />
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={500000}
                        value={item.price}
                        onChange={(e) =>
                          updateDraft((p) => {
                            const next = [...p.categories];
                            const items = [...next[safeCatIdx].items];
                            items[idx] = {
                              ...items[idx],
                              price: Math.max(0, Math.round(Number(e.target.value) || 0)),
                            };
                            next[safeCatIdx] = { ...next[safeCatIdx], items };
                            return { ...p, categories: next };
                          })
                        }
                        className="w-24 px-2.5 py-2 rounded-xl bg-white dark:bg-[#1D1D20] text-xs sm:text-sm font-mono-num font-bold border border-[#E8E5DF] dark:border-[#2E2E34]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((p) => {
                            const next = [...p.categories];
                            const items = [...next[safeCatIdx].items];
                            items[idx] = {
                              ...items[idx],
                              available: items[idx].available === false,
                            };
                            next[safeCatIdx] = { ...next[safeCatIdx], items };
                            return { ...p, categories: next };
                          })
                        }
                        className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold cursor-pointer ${
                          item.available !== false
                            ? 'bg-[#95C11F]/20 text-[#5C7D0C] dark:text-[#A6D629]'
                            : 'bg-[#E31E24]/15 text-[#E31E24]'
                        }`}
                      >
                        {item.available !== false ? 'متاح' : 'مخفي'}
                      </button>
                      <button
                        type="button"
                        aria-label={`حذف ${item.name}`}
                        onClick={() =>
                          updateDraft((p) => {
                            const next = [...p.categories];
                            next[safeCatIdx] = {
                              ...next[safeCatIdx],
                              items: next[safeCatIdx].items.filter((_, i) => i !== idx),
                            };
                            return { ...p, categories: next };
                          })
                        }
                        className="w-9 h-9 rounded-xl text-[#E31E24] hover:bg-[#E31E24]/10 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PROMOS */}
      {activeTab === 'promos' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                if (draft.promos.length >= 25) return;
                const nextPromo: PromoBanner = {
                  id: `promo-${Date.now()}`,
                  title: 'عرض جديد',
                  subtitle: 'وصف العرض المميز',
                  price: 3000,
                  itemName: draft.categories[0]?.items[0]?.name || 'برجر زنجر',
                  image: '',
                  emoji: '🔥',
                };
                updateDraft((p) => ({ ...p, promos: [nextPromo, ...p.promos] }));
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#95C11F] text-[#1C1C1E] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة عرض مميز</span>
            </button>
          </div>

          {draft.promos.map((promo, idx) => (
            <div
              key={promo.id}
              className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-4 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  maxLength={120}
                  value={promo.title}
                  onChange={(e) =>
                    updateDraft((p) => {
                      const next = [...p.promos];
                      next[idx] = { ...next[idx], title: e.target.value };
                      return { ...p, promos: next };
                    })
                  }
                  placeholder="عنوان العرض"
                  className="px-3 py-2 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm font-bold"
                />
                <input
                  type="text"
                  maxLength={160}
                  value={promo.subtitle}
                  onChange={(e) =>
                    updateDraft((p) => {
                      const next = [...p.promos];
                      next[idx] = { ...next[idx], subtitle: e.target.value };
                      return { ...p, promos: next };
                    })
                  }
                  placeholder="الوصف الفرعي"
                  className="px-3 py-2 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm"
                />
                <input
                  type="text"
                  maxLength={120}
                  value={promo.itemName}
                  onChange={(e) =>
                    updateDraft((p) => {
                      const next = [...p.promos];
                      next[idx] = { ...next[idx], itemName: e.target.value };
                      return { ...p, promos: next };
                    })
                  }
                  placeholder="اسم الصنف المرتبط في القائمة"
                  className="px-3 py-2 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-xs sm:text-sm"
                />
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={0}
                    max={500000}
                    value={promo.price}
                    onChange={(e) =>
                      updateDraft((p) => {
                        const next = [...p.promos];
                        next[idx] = {
                          ...next[idx],
                          price: Math.max(0, Math.round(Number(e.target.value) || 0)),
                        };
                        return { ...p, promos: next };
                      })
                    }
                    placeholder="السعر"
                    className="flex-1 px-3 py-2 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm font-mono-num"
                  />
                  <input
                    type="number"
                    min={0}
                    max={500000}
                    value={promo.oldPrice ?? ''}
                    onChange={(e) =>
                      updateDraft((p) => {
                        const next = [...p.promos];
                        const val = Number(e.target.value);
                        next[idx] = {
                          ...next[idx],
                          oldPrice: val > 0 ? Math.round(val) : undefined,
                        };
                        return { ...p, promos: next };
                      })
                    }
                    placeholder="السعر السابق (اختياري)"
                    className="flex-1 px-3 py-2 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm font-mono-num"
                  />
                </div>
                <input
                  type="text"
                  dir="ltr"
                  maxLength={500}
                  value={promo.image}
                  onChange={(e) =>
                    updateDraft((p) => {
                      const next = [...p.promos];
                      next[idx] = { ...next[idx], image: e.target.value };
                      return { ...p, promos: next };
                    })
                  }
                  placeholder="رابط الصورة (اختياري)"
                  className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-xs font-mono-num"
                />
              </div>

              <div className="flex items-center justify-between">
                <input
                  type="text"
                  maxLength={16}
                  value={promo.emoji}
                  onChange={(e) =>
                    updateDraft((p) => {
                      const next = [...p.promos];
                      next[idx] = { ...next[idx], emoji: e.target.value };
                      return { ...p, promos: next };
                    })
                  }
                  className="w-16 px-2 py-1.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-center text-sm"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateDraft((p) => ({
                      ...p,
                      promos: p.promos.filter((_, i) => i !== idx),
                    }))
                  }
                  className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold text-[#E31E24] hover:bg-[#E31E24]/10 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>حذف العرض</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: ZONES */}
      {activeTab === 'zones' && (
        <div className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-4 h-4 text-[#8E8C86] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={zoneSearch}
                onChange={(e) => setZoneSearch(e.target.value)}
                placeholder="ابحث عن منطقة أو حي..."
                className="w-full pr-10 pl-3 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-xs sm:text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                if (draft.zones.length >= 200) return;
                const newZone: AdenZone = {
                  name: 'منطقة جديدة',
                  fee: 2500,
                  lat: 12.8468,
                  lng: 45.0021,
                };
                updateDraft((p) => ({ ...p, zones: [newZone, ...p.zones] }));
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#95C11F] text-[#1C1C1E] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة منطقة</span>
            </button>
          </div>

          <div className="space-y-2.5 max-h-[58vh] overflow-y-auto">
            {filteredZones.map(({ zone, idx }) => (
              <div
                key={`${idx}-${zone.name}`}
                className="p-3 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] bg-[#FAF9F6] dark:bg-[#27272B]/40 flex flex-wrap items-center gap-2.5"
              >
                <input
                  type="text"
                  maxLength={80}
                  value={zone.name}
                  onChange={(e) =>
                    updateDraft((p) => {
                      const next = [...p.zones];
                      next[idx] = { ...next[idx], name: e.target.value };
                      return { ...p, zones: next };
                    })
                  }
                  className="flex-1 min-w-[160px] px-3 py-2 rounded-xl bg-white dark:bg-[#1D1D20] text-xs sm:text-sm font-bold border border-[#E8E5DF] dark:border-[#2E2E34]"
                />
                <input
                  type="number"
                  min={0}
                  max={200000}
                  value={zone.fee}
                  onChange={(e) =>
                    updateDraft((p) => {
                      const next = [...p.zones];
                      next[idx] = {
                        ...next[idx],
                        fee: Math.max(0, Math.round(Number(e.target.value) || 0)),
                      };
                      return { ...p, zones: next };
                    })
                  }
                  className="w-28 px-3 py-2 rounded-xl bg-white dark:bg-[#1D1D20] text-xs sm:text-sm font-mono-num font-bold border border-[#E8E5DF] dark:border-[#2E2E34]"
                />
                {draft.zones.length > 1 && (
                  <button
                    type="button"
                    aria-label={`حذف ${zone.name}`}
                    onClick={() =>
                      updateDraft((p) => ({
                        ...p,
                        zones: p.zones.filter((_, i) => i !== idx),
                      }))
                    }
                    className="w-9 h-9 rounded-xl text-[#E31E24] hover:bg-[#E31E24]/10 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: BANK ACCOUNTS */}
      {activeTab === 'banks' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                if (draft.bankAccounts.length >= 20) return;
                const newBank: BankAccount = {
                  id: `bank-${Date.now()}`,
                  title: 'حساب بنكي جديد',
                  accountNumber: '0000000',
                  description: 'وصف الحساب والعملة',
                };
                updateDraft((p) => ({
                  ...p,
                  bankAccounts: [...p.bankAccounts, newBank],
                }));
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#95C11F] text-[#1C1C1E] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة حساب بنكي</span>
            </button>
          </div>

          {draft.bankAccounts.map((acc, idx) => (
            <div
              key={acc.id}
              className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-4 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  maxLength={120}
                  value={acc.title}
                  onChange={(e) =>
                    updateDraft((p) => {
                      const next = [...p.bankAccounts];
                      next[idx] = { ...next[idx], title: e.target.value };
                      return { ...p, bankAccounts: next };
                    })
                  }
                  placeholder="اسم البنك / المحفظة"
                  className="px-3 py-2 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm font-bold"
                />
                <input
                  type="text"
                  dir="ltr"
                  maxLength={64}
                  value={acc.accountNumber}
                  onChange={(e) =>
                    updateDraft((p) => {
                      const next = [...p.bankAccounts];
                      next[idx] = { ...next[idx], accountNumber: e.target.value };
                      return { ...p, bankAccounts: next };
                    })
                  }
                  placeholder="رقم الحساب"
                  className="px-3 py-2 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm font-mono-num"
                />
                <input
                  type="text"
                  maxLength={200}
                  value={acc.description}
                  onChange={(e) =>
                    updateDraft((p) => {
                      const next = [...p.bankAccounts];
                      next[idx] = { ...next[idx], description: e.target.value };
                      return { ...p, bankAccounts: next };
                    })
                  }
                  placeholder="ملاحظات / العملات المقبولة"
                  className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-xs sm:text-sm"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    updateDraft((p) => ({
                      ...p,
                      bankAccounts: p.bankAccounts.filter((_, i) => i !== idx),
                    }))
                  }
                  className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold text-[#E31E24] hover:bg-[#E31E24]/10 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>حذف الحساب</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 6: ORDERS */}
      {activeTab === 'orders' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold">أحدث 50 طلباً على السيرفر</h2>
            <button
              type="button"
              onClick={() => void loadOrders()}
              disabled={ordersLoading}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] bg-white dark:bg-[#1D1D20] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${ordersLoading ? 'animate-spin' : ''}`} />
              <span>تحديث</span>
            </button>
          </div>

          {ordersError && (
            <div className="p-3 rounded-xl bg-[#E31E24]/10 text-xs font-bold text-[#E31E24]">
              {ordersError}
            </div>
          )}

          {ordersLoading && orders.length === 0 ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-24 rounded-2xl bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] animate-pulse"
                />
              ))}
            </div>
          ) : orders.length === 0 ? (
            <div className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-8 text-center text-sm text-[#6E6D68]">
              لا توجد طلبات مسجلة في السيرفر حتى الآن.
            </div>
          ) : (
            orders.map((order) => (
              <div
                key={order.id || order.orderNumber}
                className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono-num font-extrabold text-sm">
                      {order.orderNumber}
                    </span>
                    <span className="text-xs text-[#6E6D68] dark:text-[#A1A1AA] mr-2">
                      · {order.customerName} ({order.customerPhone})
                    </span>
                  </div>
                  <strong className="text-sm text-[#E31E24] font-mono-num">
                    {formatYER(order.total, draft.settings.currencyLabel)}
                  </strong>
                </div>

                <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
                  {order.areaName} — {order.street}، {order.neighborhood} ({order.items.length} صنف)
                </p>

                <div className="flex flex-wrap gap-2 pt-1">
                  {(
                    [
                      ['sent_to_whatsapp', 'مرسل للواتساب'],
                      ['confirmed', 'مؤكد'],
                      ['cancelled', 'ملغي'],
                    ] as const
                  ).map(([statusKey, label]) => {
                    const active = order.status === statusKey;
                    return (
                      <button
                        key={statusKey}
                        type="button"
                        disabled={updatingOrderId === order.id || active}
                        onClick={async () => {
                          if (!order.id) return;
                          setUpdatingOrderId(order.id);
                          try {
                            await updateOrderStatusAsAdmin(order.id, statusKey);
                            setOrders((prev) =>
                              prev.map((o) =>
                                o.id === order.id ? { ...o, status: statusKey } : o
                              )
                            );
                          } finally {
                            setUpdatingOrderId(null);
                          }
                        }}
                        className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                          active
                            ? 'bg-[#1C1C1E] dark:bg-[#F5F3EF] text-white dark:text-[#1C1C1E]'
                            : 'border border-[#E8E5DF] dark:border-[#2E2E34] text-[#6E6D68]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 7: SECURITY & API KEYS GUIDE */}
      {activeTab === 'security' && (
        <div className="space-y-4">
          <form
            onSubmit={handleChangePasscode}
            className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-5 space-y-3"
          >
            <h2 className="text-base font-extrabold">تغيير كلمة مرور لوحة الإدارة</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="password"
                value={nextPasscode}
                onChange={(e) => setNextPasscode(e.target.value)}
                placeholder="كلمة المرور الجديدة"
                className="px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm"
              />
              <input
                type="password"
                value={nextPasscodeConfirm}
                onChange={(e) => setNextPasscodeConfirm(e.target.value)}
                placeholder="تأكيد كلمة المرور"
                className="px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm"
              />
            </div>
            {passcodeChangeErr && (
              <p className="text-xs font-bold text-[#E31E24]">{passcodeChangeErr}</p>
            )}
            {passcodeChangeMsg && (
              <p className="text-xs font-bold text-[#6F9610] dark:text-[#95C11F]">
                {passcodeChangeMsg}
              </p>
            )}
            <button
              type="submit"
              disabled={passcodeBusy}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#E31E24] text-white text-xs font-extrabold cursor-pointer"
            >
              تحديث كلمة المرور
            </button>
          </form>

          <div className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-extrabold">استعادة البيانات الافتراضية</h2>
            <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
              يعيد تحميل القائمة والأسعار والمناطق الافتراضية في المسودة الحالية (لن تُنشر حتى تضغط «حفظ ونشر»).
            </p>
            <button
              type="button"
              onClick={() => {
                setDraft(cloneConfig(DEFAULT_STOREFRONT_CONFIG));
                setDirty(true);
                setActiveTab('settings');
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>تحميل القائمة الافتراضية في المسودة</span>
            </button>
          </div>

          <div className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-5 space-y-2 text-xs text-[#6E6D68] dark:text-[#A1A1AA] leading-relaxed">
            <h2 className="text-sm font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
              أماكن مفاتيح الربط وإعدادات Firebase
            </h2>
            <p>
              • إعدادات ربط الويب (Project ID و API Key و App ID):{' '}
              <code dir="ltr" className="font-mono-num text-[#E31E24]">
                firebase-applet-config.json
              </code>
            </p>
            <p>
              • تهيئة Firestore و Database ID:{' '}
              <code dir="ltr" className="font-mono-num text-[#E31E24]">
                src/services/firebase.ts
              </code>
            </p>
            <p>
              • قواعد الحماية في السيرفر:{' '}
              <code dir="ltr" className="font-mono-num text-[#E31E24]">
                firestore.rules
              </code>
            </p>
          </div>
        </div>
      )}

      {/* Sticky Safe-Area Publish Footer */}
      {isEditableTab && (
        <div className="fixed bottom-0 inset-x-0 z-20 bg-white/95 dark:bg-[#1D1D20]/95 backdrop-blur-md border-t border-[#E8E5DF] dark:border-[#2E2E34] pl-[calc(1rem+var(--safe-left))] pr-[calc(1rem+var(--safe-right))] pt-3 pb-[calc(0.875rem+var(--safe-bottom))]">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
            <div className="text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
              {dirty ? 'لديك تعديلات غير منشورة' : 'جميع الإعدادات متزامنة مع السيرفر'}
            </div>
            <button
              type="button"
              onClick={() => void handlePublish()}
              disabled={saving}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#95C11F] hover:bg-[#84AD18] disabled:opacity-60 text-[#1C1C1E] font-extrabold text-sm flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'جاري النشر...' : 'حفظ ونشر التعديلات فوراً'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
