import { useState, type FormEvent } from 'react';
import {
  Check,
  LogOut,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { formatYER } from '../data/menuData';
import { useStorefront } from '../context/StorefrontContext';
import {
  COUNTRY_CODES,
  formatE164Phone,
  isValidE164Phone,
  logout,
  saveUserProfile,
  splitE164Phone,
  toLatinDigits,
  type UserProfile,
} from '../services/authService';

interface ProfileViewProps {
  userId: string;
  userProfile: UserProfile | null;
  fallbackName: string;
  fallbackPhone: string;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onProfileSaved: (profile: UserProfile) => void;
  onSignedOut: () => void;
  onOpenAdmin: () => void;
}

export function ProfileView({
  userId,
  userProfile,
  fallbackName,
  fallbackPhone,
  theme,
  onToggleTheme,
  onProfileSaved,
  onSignedOut,
  onOpenAdmin,
}: ProfileViewProps) {
  const { zones, settings } = useStorefront();
  const initialPhoneSplit = splitE164Phone(userProfile?.phone || fallbackPhone || '');
  const [name, setName] = useState(userProfile?.name || fallbackName || '');
  const [dialCode, setDialCode] = useState(initialPhoneSplit.dialCode);
  const [phone, setPhone] = useState(initialPhoneSplit.localNumber);
  const [areaIndex, setAreaIndex] = useState<number>(
    typeof userProfile?.defaultAreaIndex === 'number' &&
      userProfile.defaultAreaIndex >= 0 &&
      userProfile.defaultAreaIndex < zones.length
      ? userProfile.defaultAreaIndex
      : Math.max(0, zones.length - 2)
  );
  const [street, setStreet] = useState(userProfile?.defaultStreet || '');
  const [neighborhood, setNeighborhood] = useState(
    userProfile?.defaultNeighborhood || ''
  );
  const [landmark, setLandmark] = useState(userProfile?.defaultLandmark || '');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(false);

    const cleanName = name.trim();
    const rawDigits = toLatinDigits(phone).replace(/[^\d]/g, '');
    const e164Phone = rawDigits ? formatE164Phone(dialCode, rawDigits) : '';

    if (cleanName.length < 2) {
      setError('أدخل اسمك الكامل (حرفين على الأقل)');
      return;
    }
    if (e164Phone && !isValidE164Phone(e164Phone)) {
      setError('رقم الهاتف غير صحيح، تأكد من رمز الدولة والأرقام المدخلة');
      return;
    }

    setSaving(true);
    try {
      await saveUserProfile(userId, {
        name: cleanName,
        e164Phone,
        defaultAreaIndex: areaIndex,
        defaultStreet: street.trim(),
        defaultNeighborhood: neighborhood.trim(),
        defaultLandmark: landmark.trim(),
      });
      onProfileSaved({
        uid: userId,
        name: cleanName,
        email: userProfile?.email,
        phone: e164Phone,
        phoneVerified: userProfile?.phoneVerified,
        defaultAreaIndex: areaIndex,
        defaultStreet: street.trim(),
        defaultNeighborhood: neighborhood.trim(),
        defaultLandmark: landmark.trim(),
      });
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 3000);
    } catch {
      setError('تعذّر حفظ البيانات، تحقق من الاتصال وحاول مرة أخرى');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    onSignedOut();
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-5 pb-[calc(6rem+var(--safe-bottom))] md:pb-12 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
            حسابي وعنواني
          </h1>
          <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
            تُعبّأ هذه البيانات تلقائياً عند إتمام أي طلب
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          className="px-3.5 py-2 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] bg-white dark:bg-[#1D1D20] text-xs font-bold flex items-center gap-2 cursor-pointer"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-4 h-4 text-[#F39200]" />
              <span>الوضع النهاري</span>
            </>
          ) : (
            <>
              <Moon className="w-4 h-4" />
              <span>الوضع الليلي</span>
            </>
          )}
        </button>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-5 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
              الاسم الكامل
            </label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-[#8E8C86] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full pr-10 pl-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm border border-transparent focus:outline-none focus:border-[#F39200]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
              رقم الهاتف
            </label>
            <div dir="ltr" className="grid grid-cols-[112px_1fr] gap-2">
              <select
                aria-label="رمز الدولة"
                value={dialCode}
                onChange={(e) => setDialCode(e.target.value)}
                className="px-2 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-xs font-bold border border-transparent focus:outline-none focus:border-[#F39200]"
              >
                {COUNTRY_CODES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.code}
                  </option>
                ))}
              </select>
              <div className="relative flex items-center">
                <Phone className="w-4 h-4 text-[#8E8C86] absolute left-3 pointer-events-none" />
                <input
                  type="tel"
                  inputMode="numeric"
                  value={phone}
                  onChange={(e) =>
                    setPhone(
                      toLatinDigits(e.target.value).replace(/[^\d]/g, '').slice(0, 15)
                    )
                  }
                  placeholder="7X XXX XXXX"
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm font-mono-num border border-transparent focus:outline-none focus:border-[#F39200]"
                />
              </div>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
            المنطقة الافتراضية للتوصيل
          </label>
          <select
            value={areaIndex}
            onChange={(e) => setAreaIndex(Number(e.target.value))}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm border border-transparent focus:outline-none focus:border-[#F39200]"
          >
            {zones.map((z, idx) => (
              <option key={`${z.name}-${idx}`} value={idx}>
                {z.name} {z.fee > 0 ? `(${formatYER(z.fee, settings.currencyLabel)})` : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
              الشارع
            </label>
            <input
              type="text"
              value={street}
              onChange={(e) => setStreet(e.target.value)}
              placeholder="اسم الشارع"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm border border-transparent focus:outline-none focus:border-[#F39200]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
              الحارة
            </label>
            <input
              type="text"
              value={neighborhood}
              onChange={(e) => setNeighborhood(e.target.value)}
              placeholder="اسم الحارة"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm border border-transparent focus:outline-none focus:border-[#F39200]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
            أقرب معلم ووصف العنوان
          </label>
          <textarea
            rows={2}
            value={landmark}
            onChange={(e) => setLandmark(e.target.value)}
            placeholder="وصف دقيق للعنوان..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm border border-transparent focus:outline-none focus:border-[#F39200]"
          />
        </div>

        {error && (
          <p className="text-xs font-bold text-[#E31E24]">{error}</p>
        )}

        {savedNotice && (
          <p className="text-xs font-bold text-[#6F9610] dark:text-[#95C11F] flex items-center gap-1.5">
            <Check className="w-4 h-4" />
            <span>تم حفظ بياناتك بنجاح</span>
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-3 rounded-xl bg-[#E31E24] hover:bg-[#C8191F] text-white text-sm font-extrabold cursor-pointer disabled:opacity-60"
          >
            {saving ? 'جاري الحفظ...' : 'حفظ التغييرات'}
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="px-4 py-3 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] text-xs font-bold text-[#E31E24] flex items-center gap-1.5 hover:bg-[#E31E24]/5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </form>

      {/* Store Admin Panel Access */}
      <div className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#FFF6D9] dark:bg-[#2A261B] text-[#E31E24] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
              لوحة إدارة المتجر (Admin)
            </h2>
            <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
              تعديل الأسعار والقوائم وإعدادات التوصيل مباشرة دون تحديث التطبيق
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenAdmin}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1C1C1E] dark:bg-[#F5F3EF] text-white dark:text-[#1C1C1E] text-xs font-extrabold cursor-pointer hover:opacity-90 transition-opacity"
        >
          فتح لوحة الإدارة
        </button>
      </div>

      <div className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-4 text-xs text-[#6E6D68] dark:text-[#A1A1AA] flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong className="text-[#1C1C1E] dark:text-[#F5F3EF]">
            {settings.restaurantName}
          </strong>{' '}
          · {settings.restaurantSubtitle}
        </span>
        <span className="font-mono-num">واتساب الطلبات: {settings.whatsappLocal}</span>
      </div>
    </div>
  );
}
