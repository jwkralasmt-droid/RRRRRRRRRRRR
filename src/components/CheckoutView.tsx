import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Crosshair,
  Map as MapIcon,
  MessageCircle,
  Search,
  X,
} from 'lucide-react';
import {
  formatYER,
  searchAdenZones,
} from '../data/menuData';
import { useStorefront } from '../context/StorefrontContext';
import {
  COUNTRY_CODES,
  formatE164Phone,
  isValidE164Phone,
  saveOrderToFirestore,
  saveUserProfile,
  splitE164Phone,
  toLatinDigits,
  type UserProfile,
} from '../services/authService';
import { MapPickerModal, type GeoCoords } from './MapPickerModal';
import { SwipeableSheet } from './SwipeableSheet';

interface CheckoutViewProps {
  cart: Record<string, number>;
  itemNotes: Record<string, string>;
  userId: string | null;
  userProfile: UserProfile | null;
  fallbackName: string;
  fallbackPhone: string;
  onBackToCart: () => void;
  onOrderCompleted: () => void;
  onProfileUpdated: (profile: Partial<UserProfile>) => void;
}

export function CheckoutView({
  cart,
  itemNotes,
  userId,
  userProfile,
  fallbackName,
  fallbackPhone,
  onBackToCart,
  onOrderCompleted,
  onProfileUpdated,
}: CheckoutViewProps) {
  const { settings, zones, bankAccounts, priceByItem } = useStorefront();

  const initialPhoneSplit = splitE164Phone(userProfile?.phone || fallbackPhone || '');
  const [name, setName] = useState(userProfile?.name || fallbackName || '');
  const [dialCode, setDialCode] = useState(initialPhoneSplit.dialCode);
  const [phone, setPhone] = useState(initialPhoneSplit.localNumber);
  const [selectedAreaIdx, setSelectedAreaIdx] = useState<number | null>(
    typeof userProfile?.defaultAreaIndex === 'number' &&
      userProfile.defaultAreaIndex >= 0 &&
      userProfile.defaultAreaIndex < zones.length
      ? userProfile.defaultAreaIndex
      : null
  );
  const [areaSearch, setAreaSearch] = useState(
    typeof userProfile?.defaultAreaIndex === 'number'
      ? zones[userProfile.defaultAreaIndex]?.name ?? ''
      : ''
  );
  const [areaOpen, setAreaOpen] = useState(false);
  const [activeOptionIdx, setActiveOptionIdx] = useState(-1);

  const [street, setStreet] = useState(userProfile?.defaultStreet || '');
  const [neighborhood, setNeighborhood] = useState(
    userProfile?.defaultNeighborhood || ''
  );
  const [landmark, setLandmark] = useState(userProfile?.defaultLandmark || '');
  const [saveAsDefault, setSaveAsDefault] = useState(true);

  const [coords, setCoords] = useState<GeoCoords | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [locationMsg, setLocationMsg] = useState<string | null>(null);
  const [mapModalOpen, setMapModalOpen] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'transfer'>('cash');
  const [bankIdx, setBankIdx] = useState(0);
  const [transferRef, setTransferRef] = useState('');
  const [orderNote, setOrderNote] = useState('');

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [invoiceModal, setInvoiceModal] = useState<{
    message: string;
    orderNumber: string;
    savedToCloud: boolean;
  } | null>(null);

  const comboboxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: globalThis.MouseEvent) => {
      if (comboboxRef.current && !comboboxRef.current.contains(e.target as Node)) {
        setAreaOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  const entries = useMemo(
    () => Object.entries(cart).filter(([, qty]) => qty > 0),
    [cart]
  );
  const itemCount = entries.reduce((s, [, q]) => s + q, 0);
  const subtotal = entries.reduce(
    (s, [n, q]) => s + (priceByItem[n] ?? 0) * q,
    0
  );

  const areaHits = useMemo(() => searchAdenZones(areaSearch, zones), [areaSearch, zones]);
  const safeBankIdx = bankAccounts.length > 0 ? Math.min(bankIdx, bankAccounts.length - 1) : 0;
  const activeBank = bankAccounts[safeBankIdx] ?? null;

  const deliveryFee =
    selectedAreaIdx !== null && zones[selectedAreaIdx] ? zones[selectedAreaIdx].fee : null;
  const deliveryText =
    deliveryFee === null
      ? 'اختر المنطقة'
      : deliveryFee > 0
      ? formatYER(deliveryFee, settings.currencyLabel)
      : 'يُحدد عند التأكيد';
  const total = subtotal + (deliveryFee ?? 0);

  const pickArea = (idx: number) => {
    setSelectedAreaIdx(idx);
    setAreaSearch(zones[idx]?.name ?? '');
    setAreaOpen(false);
    setFieldErrors((prev) => ({ ...prev, area: '' }));
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocationMsg('المتصفح لا يدعم تحديد الموقع التلقائي، استخدم الخريطة');
      return;
    }
    setGpsLoading(true);
    setLocationMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        const nextCoords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setCoords(nextCoords);
        setLocationMsg(
          `تم تحديد موقعك بدقة (${nextCoords.lat.toFixed(4)}, ${nextCoords.lng.toFixed(4)})`
        );
      },
      () => {
        setGpsLoading(false);
        setLocationMsg('تعذّر الوصول لموقعك التلقائي، اختر موقعك من الخريطة');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const buildWhatsappInvoice = (orderNumber: string, e164Phone: string) => {
    const lines: string[] = [];
    const zoneName =
      selectedAreaIdx !== null ? zones[selectedAreaIdx]?.name ?? '' : '';

    lines.push(
      `🔔 *طلب جديد - ${settings.restaurantName}*`,
      `رقم الطلب: ${orderNumber}`,
      '━━━━━━━━━━',
      `👤 الاسم: ${name.trim()}`,
      `📞 الهاتف: ${e164Phone}`,
      `📍 المنطقة: ${zoneName}`,
      `🛣️ الشارع: ${street.trim()}`,
      `🏘️ الحارة: ${neighborhood.trim()}`,
      `🏷️ أقرب معلم/وصف: ${landmark.trim()}`
    );

    if (coords) {
      lines.push(
        `🗺️ الموقع: https://maps.google.com/?q=${coords.lat},${coords.lng}`
      );
    }

    lines.push('━━━━━━━━━━', '🍔 *الأصناف:*');

    const hasAnyItemNote = entries.some(([itemName]) => itemNotes[itemName]?.trim());
    if (hasAnyItemNote) {
      lines.push('⚠️ *تنبيه: يوجد ملاحظات على بعض الأصناف*');
    }

    entries.forEach(([itemName, qty]) => {
      const unitPrice = priceByItem[itemName] ?? 0;
      lines.push(
        `${qty} × ${itemName} = ${formatYER(unitPrice * qty, settings.currencyLabel)}`
      );
      const note = itemNotes[itemName]?.trim();
      if (note) {
        lines.push(`   📝 *ملاحظة: ${note}*`);
      }
    });

    lines.push(
      '━━━━━━━━━━',
      `المجموع: ${formatYER(subtotal, settings.currencyLabel)}`,
      `التوصيل: ${deliveryText}`,
      `*الإجمالي: ${formatYER(total, settings.currencyLabel)}*`,
      '━━━━━━━━━━',
      `💳 الدفع: ${
        paymentMethod === 'cash' || !activeBank
          ? 'الدفع نقداً عند الاستلام'
          : activeBank.title
      }`
    );

    if (paymentMethod === 'transfer' && activeBank) {
      if (transferRef.trim()) {
        lines.push(`رقم الحوالة/اسم المرسل: ${transferRef.trim()}`);
      }
      lines.push('📎 سأرسل صورة إشعار التحويل في هذه المحادثة');
    }

    if (orderNote.trim()) {
      lines.push(`📝 ملاحظات: ${orderNote.trim()}`);
    }

    return lines.join('\n');
  };

  const handleSubmitOrder = async () => {
    setSubmitError(null);
    if (!settings.isStoreOpen) {
      setSubmitError('عذراً، استقبال الطلبات متوقف مؤقتاً في الوقت الحالي');
      return;
    }
    if (entries.length === 0) {
      setSubmitError('السلة فارغة، أضف أصنافاً قبل إتمام الطلب');
      return;
    }

    const errors: Record<string, string> = {};
    const rawDigits = toLatinDigits(phone).replace(/[^\d]/g, '');
    const e164Phone = rawDigits ? formatE164Phone(dialCode, rawDigits) : '';

    if (name.trim().length < 2) errors.name = 'أدخل اسمك الكامل';
    if (!rawDigits) {
      errors.phone = 'أدخل رقم هاتفك';
    } else if (!isValidE164Phone(e164Phone)) {
      errors.phone = 'رقم الهاتف غير صحيح، تحقق من رمز الدولة والأرقام المدخلة';
    }
    if (selectedAreaIdx === null) {
      errors.area = 'اختر منطقتك من القائمة لحساب رسوم التوصيل';
    }
    if (!street.trim()) errors.street = 'أدخل اسم الشارع';
    if (!neighborhood.trim()) errors.neighborhood = 'أدخل اسم الحارة';
    if (!landmark.trim()) errors.landmark = 'أدخل أقرب معلم أو وصف واضح للعنوان';

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setSubmitError('يرجى استكمال الحقول المطلوبة المحددة باللون الأحمر');
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    const randArr = new Uint32Array(1);
    crypto.getRandomValues(randArr);
    const orderNumber = `JC-${100000 + (randArr[0] % 900000)}`;
    const message = buildWhatsappInvoice(orderNumber, e164Phone);
    let savedToCloud = false;

    if (userId && selectedAreaIdx !== null && zones[selectedAreaIdx]) {
      try {
        await saveOrderToFirestore({
          orderNumber,
          userId,
          customerName: name.trim(),
          customerPhone: e164Phone,
          areaName: zones[selectedAreaIdx].name,
          areaIndex: selectedAreaIdx,
          street: street.trim(),
          neighborhood: neighborhood.trim(),
          landmark: landmark.trim(),
          locationLat: coords?.lat,
          locationLng: coords?.lng,
          items: entries.map(([itemName, qty]) => ({
            name: itemName,
            price: priceByItem[itemName] ?? 0,
            qty,
            note: itemNotes[itemName]?.trim() || undefined,
          })),
          subtotal,
          deliveryFee: deliveryFee ?? 0,
          total,
          paymentMethod: paymentMethod === 'transfer' && activeBank ? 'transfer' : 'cash',
          bankAccountName:
            paymentMethod === 'transfer' && activeBank ? activeBank.title : undefined,
          transferRef:
            paymentMethod === 'transfer' && activeBank ? transferRef.trim() : undefined,
          orderNote: orderNote.trim() || undefined,
          status: 'sent_to_whatsapp',
        });
        savedToCloud = true;

        if (saveAsDefault) {
          await saveUserProfile(userId, {
            name: name.trim(),
            e164Phone,
            defaultAreaIndex: selectedAreaIdx,
            defaultStreet: street.trim(),
            defaultNeighborhood: neighborhood.trim(),
            defaultLandmark: landmark.trim(),
          });
          onProfileUpdated({
            name: name.trim(),
            phone: e164Phone,
            defaultAreaIndex: selectedAreaIdx,
            defaultStreet: street.trim(),
            defaultNeighborhood: neighborhood.trim(),
            defaultLandmark: landmark.trim(),
          });
        }
      } catch (err) {
        console.error('Could not save order to Firestore:', err);
      }
    }

    setSubmitting(false);
    setInvoiceModal({ message, orderNumber, savedToCloud });
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-[calc(7.5rem+var(--safe-bottom))] lg:pb-12">
      <div className="flex items-center gap-3 mb-5">
        <button
          type="button"
          onClick={onBackToCart}
          aria-label="الرجوع للسلة"
          className="w-10 h-10 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] bg-white dark:bg-[#1D1D20] flex items-center justify-center hover:border-[#E31E24] cursor-pointer"
        >
          <ArrowRight className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
            إتمام الطلب
          </h1>
          <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
            أكمل بيانات التوصيل والدفع لإرسال الفاتورة إلى واتساب المطعم
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form Column */}
        <div className="lg:col-span-7 space-y-5">
          {/* Customer Details */}
          <section className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-5 space-y-3.5">
            <h2 className="text-base font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
              بيانات العميل
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                  الاسم
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="الاسم الكامل"
                  className={`w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm border focus:outline-none focus:border-[#F39200] ${
                    fieldErrors.name ? 'border-[#E31E24]' : 'border-transparent'
                  }`}
                />
                {fieldErrors.name && (
                  <p className="text-xs text-[#E31E24] font-semibold mt-1">
                    {fieldErrors.name}
                  </p>
                )}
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
                    className={`w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm font-mono-num border focus:outline-none focus:border-[#F39200] ${
                      fieldErrors.phone ? 'border-[#E31E24]' : 'border-transparent'
                    }`}
                  />
                </div>
                {fieldErrors.phone && (
                  <p className="text-xs text-[#E31E24] font-semibold mt-1">
                    {fieldErrors.phone}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Delivery Address */}
          <section className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-5 space-y-3.5">
            <h2 className="text-base font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
              عنوان التوصيل في عدن
            </h2>

            {/* Searchable Aden Area Combobox */}
            <div ref={comboboxRef} className="relative">
              <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                المنطقة / المديرية
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-[#8E8C86] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  role="combobox"
                  aria-expanded={areaOpen}
                  aria-autocomplete="list"
                  value={areaSearch}
                  onFocus={() => setAreaOpen(true)}
                  onChange={(e) => {
                    setAreaSearch(e.target.value);
                    if (selectedAreaIdx !== null) setSelectedAreaIdx(null);
                    setAreaOpen(true);
                    setActiveOptionIdx(-1);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setAreaOpen(true);
                      setActiveOptionIdx((i) => (i + 1) % areaHits.length);
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setAreaOpen(true);
                      setActiveOptionIdx(
                        (i) => (i - 1 + areaHits.length) % areaHits.length
                      );
                    } else if (e.key === 'Enter' && areaOpen && activeOptionIdx >= 0) {
                      e.preventDefault();
                      pickArea(areaHits[activeOptionIdx]);
                    } else if (e.key === 'Escape') {
                      setAreaOpen(false);
                    }
                  }}
                  placeholder="ابحث عن منطقتك (مثال: المنصورة، إنماء، كريتر)..."
                  className={`w-full pr-10 pl-10 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm border focus:outline-none focus:border-[#F39200] ${
                    fieldErrors.area ? 'border-[#E31E24]' : 'border-transparent'
                  }`}
                />
                {areaSearch && (
                  <button
                    type="button"
                    aria-label="مسح المنطقة"
                    onClick={() => {
                      setAreaSearch('');
                      setSelectedAreaIdx(null);
                      setAreaOpen(true);
                    }}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[#E8E5DF] dark:bg-[#3A3A42] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {areaOpen && (
                <div
                  role="listbox"
                  className="absolute z-20 mt-1.5 w-full max-h-64 overflow-y-auto bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl shadow-lg"
                >
                  {areaHits.map((idx, pos) => {
                    const zone = zones[idx];
                    if (!zone) return null;
                    const isSelected = idx === selectedAreaIdx;
                    const isHighlighted = pos === activeOptionIdx;
                    return (
                      <button
                        key={`${zone.name}-${idx}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => pickArea(idx)}
                        className={`w-full px-4 py-2.5 text-right flex items-center justify-between border-b last:border-b-0 border-[#E8E5DF] dark:border-[#2E2E34] text-sm cursor-pointer ${
                          isHighlighted || isSelected
                            ? 'bg-[#FFF6D9] dark:bg-[#2A2418]'
                            : 'hover:bg-[#FAF9F6] dark:hover:bg-[#27272B]'
                        }`}
                      >
                        <span className="font-bold text-[#1C1C1E] dark:text-[#F5F3EF]">
                          {zone.name}
                        </span>
                        <span className="text-xs font-mono-num text-[#6E6D68] dark:text-[#A1A1AA]">
                          {zone.fee > 0
                            ? formatYER(zone.fee, settings.currencyLabel)
                            : 'عند التأكيد'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA] mt-1.5">
                {deliveryFee === null
                  ? 'ابحث عن منطقتك واخترها من القائمة لتظهر رسوم التوصيل'
                  : deliveryFee > 0
                  ? `رسوم التوصيل: ${formatYER(deliveryFee, settings.currencyLabel)} (تُضاف فوق قيمة الطلب)`
                  : 'رسوم التوصيل تُحدد عند تأكيد الطلب'}
              </p>
              {fieldErrors.area && (
                <p className="text-xs text-[#E31E24] font-semibold mt-1">
                  {fieldErrors.area}
                </p>
              )}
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
                  className={`w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm border focus:outline-none focus:border-[#F39200] ${
                    fieldErrors.street ? 'border-[#E31E24]' : 'border-transparent'
                  }`}
                />
                {fieldErrors.street && (
                  <p className="text-xs text-[#E31E24] font-semibold mt-1">
                    {fieldErrors.street}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                  الحارة
                </label>
                <input
                  type="text"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  placeholder="اسم الحارة / البلوك"
                  className={`w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm border focus:outline-none focus:border-[#F39200] ${
                    fieldErrors.neighborhood ? 'border-[#E31E24]' : 'border-transparent'
                  }`}
                />
                {fieldErrors.neighborhood && (
                  <p className="text-xs text-[#E31E24] font-semibold mt-1">
                    {fieldErrors.neighborhood}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                أقرب معلم ووصف دقيق للعنوان
              </label>
              <textarea
                rows={2}
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder="مثال: بجانب مسجد... الدور الثاني شقة..."
                className={`w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm border focus:outline-none focus:border-[#F39200] ${
                  fieldErrors.landmark ? 'border-[#E31E24]' : 'border-transparent'
                }`}
              />
              {fieldErrors.landmark && (
                <p className="text-xs text-[#E31E24] font-semibold mt-1">
                  {fieldErrors.landmark}
                </p>
              )}
            </div>

            {/* GPS & Interactive Map Buttons */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleGetCurrentLocation}
                disabled={gpsLoading}
                className="py-2.5 px-3 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] bg-[#FAF9F6] dark:bg-[#27272B] hover:border-[#E31E24] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Crosshair className="w-4 h-4 text-[#E31E24]" />
                <span>{gpsLoading ? 'جاري التحديد...' : 'موقعي الحالي'}</span>
              </button>
              <button
                type="button"
                onClick={() => setMapModalOpen(true)}
                className="py-2.5 px-3 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] bg-[#FAF9F6] dark:bg-[#27272B] hover:border-[#E31E24] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <MapIcon className="w-4 h-4 text-[#F39200]" />
                <span>من الخريطة</span>
              </button>
            </div>

            {locationMsg && (
              <div className="flex items-center justify-between text-xs font-bold text-[#6F9610] dark:text-[#95C11F] bg-[#95C11F]/10 px-3 py-2 rounded-xl">
                <span>✓ {locationMsg}</span>
                {coords && (
                  <button
                    type="button"
                    onClick={() => {
                      setCoords(null);
                      setLocationMsg(null);
                    }}
                    className="text-[#6E6D68] hover:text-[#E31E24] cursor-pointer"
                  >
                    إزالة
                  </button>
                )}
              </div>
            )}

            {userId && (
              <label className="flex items-center gap-2 text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveAsDefault}
                  onChange={(e) => setSaveAsDefault(e.target.checked)}
                  className="accent-[#E31E24] w-4 h-4 rounded"
                />
                <span>حفظ هذا العنوان كعنوان افتراضي للطلبات القادمة</span>
              </label>
            )}
          </section>

          {/* Payment Method */}
          <section className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-5 space-y-3.5">
            <h2 className="text-base font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
              طريقة الدفع
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPaymentMethod('cash')}
                className={`py-3 px-3 rounded-xl border text-xs sm:text-sm font-extrabold transition-colors cursor-pointer ${
                  paymentMethod === 'cash'
                    ? 'border-[#E31E24] bg-[#FFF6D9] dark:bg-[#2A2418] text-[#E31E24]'
                    : 'border-[#E8E5DF] dark:border-[#2E2E34] hover:border-[#D0CBC2]'
                }`}
              >
                💵 كاش عند الاستلام
              </button>
              <button
                type="button"
                disabled={bankAccounts.length === 0}
                onClick={() => setPaymentMethod('transfer')}
                className={`py-3 px-3 rounded-xl border text-xs sm:text-sm font-extrabold transition-colors cursor-pointer disabled:opacity-40 ${
                  paymentMethod === 'transfer' && activeBank
                    ? 'border-[#E31E24] bg-[#FFF6D9] dark:bg-[#2A2418] text-[#E31E24]'
                    : 'border-[#E8E5DF] dark:border-[#2E2E34] hover:border-[#D0CBC2]'
                }`}
              >
                🔁 تحويل بنكي
              </button>
            </div>

            {paymentMethod === 'cash' || !activeBank ? (
              <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
                ادفع نقداً للمندوب عند استلام طلبك.
              </p>
            ) : (
              <div className="space-y-2.5 pt-1">
                <p className="text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA]">
                  اختر الحساب الذي ستحوّل إليه:
                </p>
                {bankAccounts.map((acc, i) => {
                  const active = safeBankIdx === i;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => setBankIdx(i)}
                      className={`w-full p-3 rounded-xl border text-right flex items-center justify-between transition-colors cursor-pointer ${
                        active
                          ? 'border-[#E31E24] bg-[#FFF6D9]/50 dark:bg-[#2A2418]/60'
                          : 'border-[#E8E5DF] dark:border-[#2E2E34]'
                      }`}
                    >
                      <span className="text-sm font-bold">{acc.title}</span>
                      <span
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                          active ? 'border-[#E31E24]' : 'border-[#8E8C86]'
                        }`}
                      >
                        {active && (
                          <span className="w-2 h-2 rounded-full bg-[#E31E24]" />
                        )}
                      </span>
                    </button>
                  );
                })}

                <div className="rounded-2xl bg-[#FFF6D9] dark:bg-[#2A2418] p-4 space-y-2 text-sm">
                  <div className="text-xs text-[#6E6D68] dark:text-[#D4D4D8]">
                    اسم المستفيد:{' '}
                    <strong className="text-[#1C1C1E] dark:text-white">
                      {settings.accountHolder}
                    </strong>
                  </div>
                  <div className="text-xs text-[#6E6D68] dark:text-[#D4D4D8]">
                    {activeBank.description}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="font-extrabold font-mono-num text-base text-[#1C1C1E] dark:text-white">
                      {activeBank.accountNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(activeBank.accountNumber, 'bank')}
                      className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#1D1D20] text-xs font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer"
                    >
                      {copiedKey === 'bank' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#6F9610]" />
                          <span>تم النسخ</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>نسخ الرقم</span>
                        </>
                      )}
                    </button>
                  </div>

                  <input
                    type="text"
                    value={transferRef}
                    onChange={(e) => setTransferRef(e.target.value)}
                    maxLength={100}
                    placeholder="رقم الحوالة أو اسم المرسل (اختياري)"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#1D1D20] text-xs border border-[#E8E5DF] dark:border-[#2E2E34] focus:outline-none focus:border-[#F39200]"
                  />

                  <p className="text-xs font-extrabold text-[#E31E24]">
                    بعد التحويل أرسل صورة إشعار التحويل إلى واتساب المطعم {settings.whatsappLocal}
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* Order Notes */}
          <section className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-5">
            <label className="block text-base font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF] mb-2">
              هل لديك ملاحظة على الطلب؟ (اختياري)
            </label>
            <textarea
              rows={2}
              value={orderNote}
              onChange={(e) => setOrderNote(e.target.value)}
              maxLength={400}
              placeholder="اكتب ملاحظتك العامة هنا إن وجدت..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm border border-transparent focus:outline-none focus:border-[#F39200]"
            />
          </section>
        </div>

        {/* Sticky Order Summary Column */}
        <aside className="lg:col-span-5 bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-5 lg:sticky lg:top-20 space-y-4">
          <h2 className="text-base font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
            ملخص الطلب
          </h2>

          <div className="max-h-52 overflow-y-auto space-y-2 border-b border-[#E8E5DF] dark:border-[#2E2E34] pb-3">
            {entries.map(([itemName, qty]) => (
              <div key={itemName} className="flex justify-between gap-2 text-xs">
                <span className="text-[#1C1C1E] dark:text-[#E4E4E7]">
                  <strong className="font-mono-num">{qty}×</strong> {itemName}
                </span>
                <span className="font-mono-num font-bold shrink-0">
                  {formatYER((priceByItem[itemName] ?? 0) * qty, settings.currencyLabel)}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex justify-between text-[#6E6D68] dark:text-[#A1A1AA]">
              <span>المجموع ({itemCount} صنف)</span>
              <span className="font-mono-num font-bold text-[#1C1C1E] dark:text-[#F5F3EF]">
                {formatYER(subtotal, settings.currencyLabel)}
              </span>
            </div>
            <div className="flex justify-between text-[#6E6D68] dark:text-[#A1A1AA]">
              <span>التوصيل</span>
              <span className="font-mono-num font-bold text-[#1C1C1E] dark:text-[#F5F3EF]">
                {deliveryText}
              </span>
            </div>
            <div className="flex justify-between text-[#6E6D68] dark:text-[#A1A1AA]">
              <span>طريقة الدفع</span>
              <span className="font-bold text-[#1C1C1E] dark:text-[#F5F3EF]">
                {paymentMethod === 'cash' || !activeBank
                  ? 'نقداً عند الاستلام'
                  : activeBank.title}
              </span>
            </div>
            <div className="flex justify-between items-baseline pt-2.5 border-t border-[#E8E5DF] dark:border-[#2E2E34]">
              <span className="font-extrabold text-base">الإجمالي</span>
              <span className="text-xl font-extrabold text-[#E31E24] font-mono-num">
                {formatYER(total, settings.currencyLabel)}
              </span>
            </div>
          </div>

          {submitError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#E31E24]/10 border border-[#E31E24]/30 text-xs font-bold text-[#E31E24]"
            >
              {submitError}
            </div>
          )}

          <button
            type="button"
            onClick={handleSubmitOrder}
            disabled={submitting || !settings.isStoreOpen}
            className="hidden lg:flex w-full py-3.5 px-4 rounded-xl bg-[#95C11F] hover:bg-[#84AD18] disabled:opacity-60 text-[#1C1C1E] font-extrabold text-sm items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            <span>
              {!settings.isStoreOpen
                ? 'المطعم مغلق مؤقتاً'
                : submitting
                ? 'جاري تجهيز الفاتورة...'
                : 'تأكيد وإرسال الطلب عبر واتساب'}
            </span>
          </button>
        </aside>
      </div>

      {/* Mobile Sticky Bottom Checkout CTA lifted above Gesture Bar / 3-Button Nav */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-white/95 dark:bg-[#1D1D20]/95 backdrop-blur-md border-t border-[#E8E5DF] dark:border-[#2E2E34] pl-[calc(1rem+var(--safe-left))] pr-[calc(1rem+var(--safe-right))] pt-3 pb-[calc(0.875rem+var(--safe-bottom))]">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="shrink-0">
            <div className="text-[11px] text-[#6E6D68] dark:text-[#A1A1AA]">الإجمالي</div>
            <div className="text-base font-extrabold text-[#E31E24] font-mono-num">
              {formatYER(total, settings.currencyLabel)}
            </div>
          </div>
          <button
            type="button"
            onClick={handleSubmitOrder}
            disabled={submitting || !settings.isStoreOpen}
            className="flex-1 min-h-[48px] py-3 px-4 rounded-xl bg-[#95C11F] hover:bg-[#84AD18] disabled:opacity-60 text-[#1C1C1E] font-extrabold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            <span>
              {!settings.isStoreOpen
                ? 'المطعم مغلق مؤقتاً'
                : submitting
                ? 'جاري تجهيز الفاتورة...'
                : 'تأكيد وإرسال عبر واتساب'}
            </span>
          </button>
        </div>
      </div>

      {/* Interactive Aden Map Modal */}
      {mapModalOpen && (
        <MapPickerModal
          open={mapModalOpen}
          initialCoords={coords}
          selectedAreaIndex={selectedAreaIdx}
          onConfirm={(picked) => {
            setCoords(picked);
            setLocationMsg(
              `تم تحديد الموقع من الخريطة (${picked.lat.toFixed(4)}, ${picked.lng.toFixed(4)})`
            );
            setMapModalOpen(false);
          }}
          onClose={() => setMapModalOpen(false)}
        />
      )}

      {/* Invoice Confirmation & WhatsApp Swipeable Sheet */}
      <SwipeableSheet
        open={Boolean(invoiceModal)}
        onClose={() => {
          setInvoiceModal(null);
          onOrderCompleted();
        }}
        ariaLabel="فاتورة الطلب"
        backId="invoice-modal-sheet"
        backPriority={35}
        maxWidthClass="sm:max-w-lg"
        header={
          invoiceModal ? (
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
                  فاتورة الطلب جاهزة
                </h3>
                <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
                  رقم الطلب: <strong className="font-mono-num">{invoiceModal.orderNumber}</strong>
                  {invoiceModal.savedToCloud ? ' · تم حفظ الطلب في سجل طلباتك' : ''}
                </p>
              </div>
              <button
                type="button"
                aria-label="إغلاق"
                onClick={() => {
                  setInvoiceModal(null);
                  onOrderCompleted();
                }}
                className="w-10 h-10 rounded-full bg-[#F3F1EC] dark:bg-[#27272B] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : undefined
        }
        footer={
          invoiceModal ? (
            <div className="space-y-2.5">
              <a
                href={`https://wa.me/${settings.whatsappIntl}?text=${encodeURIComponent(
                  invoiceModal.message
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  onOrderCompleted();
                }}
                className="w-full min-h-[48px] py-3.5 px-4 rounded-xl bg-[#95C11F] hover:bg-[#84AD18] text-[#1C1C1E] font-extrabold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>فتح واتساب وإرسال الطلب</span>
              </a>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleCopy(invoiceModal.message, 'invoice')}
                  className="min-h-[42px] py-2.5 px-3 rounded-xl bg-[#F3F1EC] dark:bg-[#27272B] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedKey === 'invoice' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#6F9610]" />
                      <span>تم نسخ الفاتورة</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>نسخ نص الفاتورة</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInvoiceModal(null);
                    onOrderCompleted();
                  }}
                  className="min-h-[42px] py-2.5 px-3 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] text-xs font-bold cursor-pointer"
                >
                  إغلاق والعودة للقائمة
                </button>
              </div>
            </div>
          ) : undefined
        }
      >
        {invoiceModal && (
          <pre className="p-3.5 rounded-2xl bg-[#F6F4EF] dark:bg-[#27272B] text-xs leading-relaxed whitespace-pre-wrap font-sans text-[#1C1C1E] dark:text-[#F5F3EF]">
            {invoiceModal.message}
          </pre>
        )}
      </SwipeableSheet>
    </div>
  );
}
