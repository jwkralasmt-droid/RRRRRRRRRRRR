import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { formatYER } from '../data/menuData';
import { useStorefront } from '../context/StorefrontContext';
import { useGestureExclusion } from '../hooks/useGestureExclusion';
import {
  cancelUserOrder,
  subscribeToUserOrders,
  type OrderItemPayload,
  type OrderRecord,
} from '../services/authService';
import {
  KEY_DISTRICTS,
  RESTAURANT_COORDS,
  coordsToPercent,
} from './MapPickerModal';
import { SwipeableSheet } from './SwipeableSheet';

interface OrdersViewProps {
  userId: string | null;
  onOpenAuth: () => void;
  onReorder: (items: OrderItemPayload[]) => void;
  onBrowseMenu: () => void;
}

function formatOrderDate(createdAt: unknown): string {
  const ts = createdAt as { toDate?: () => Date } | undefined;
  const date = ts?.toDate?.();
  if (!date) return 'الآن';
  return new Intl.DateTimeFormat('ar-YE', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function getStatusInfo(status: OrderRecord['status']) {
  switch (status) {
    case 'confirmed':
      return {
        label: 'مؤكد',
        icon: CheckCircle2,
        textClass: 'text-[#6F9610] dark:text-[#95C11F]',
      };
    case 'cancelled':
      return {
        label: 'ملغي',
        icon: XCircle,
        textClass: 'text-[#E31E24]',
      };
    default:
      return {
        label: 'مرسل عبر واتساب',
        icon: Clock,
        textClass: 'text-[#D97706] dark:text-[#F59E0B]',
      };
  }
}

interface OrderTrackingMapProps {
  order: OrderRecord;
  active: boolean;
}

function OrderTrackingMap({ order, active }: OrderTrackingMapProps) {
  const { zones } = useStorefront();
  const mapRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useGestureExclusion(mapRef, active);

  const fallbackZone = zones[order.areaIndex] ?? zones[0] ?? { lat: RESTAURANT_COORDS.lat, lng: RESTAURANT_COORDS.lng };
  const destLat =
    typeof order.locationLat === 'number' ? order.locationLat : fallbackZone.lat;
  const destLng =
    typeof order.locationLng === 'number' ? order.locationLng : fallbackZone.lng;

  const restPos = coordsToPercent(RESTAURANT_COORDS.lat, RESTAURANT_COORDS.lng);
  const destPos = coordsToPercent(destLat, destLng);

  const clampPan = (nx: number, ny: number, z: number) => {
    const maxOffset = (z - 1) * 120 + 40;
    return {
      x: Math.max(-maxOffset, Math.min(maxOffset, nx)),
      y: Math.max(-maxOffset, Math.min(maxOffset, ny)),
    };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const st = dragRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    setPan(
      clampPan(
        st.origX + (e.clientX - st.startX),
        st.origY + (e.clientY - st.startY),
        zoom
      )
    );
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div className="space-y-1.5">
      <div
        ref={mapRef}
        data-gesture-exclude="true"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
        role="application"
        aria-label="خريطة مسار التوصيل في عدن"
        className="relative w-full h-48 rounded-2xl overflow-hidden border border-[#E8E5DF] dark:border-[#2E2E34] bg-[#ECE8DF] dark:bg-[#232429] cursor-grab active:cursor-grabbing select-none touch-none overscroll-none"
      >
        <div
          className="absolute inset-0 transition-transform duration-75 ease-out origin-center"
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
          }}
        >
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            <path
              d="M 0 74 Q 25 68 42 78 Q 58 88 76 80 Q 90 74 100 72 L 100 100 L 0 100 Z"
              className="fill-[#CFE4F2] dark:fill-[#1B2B38]"
            />
            {[20, 40, 60, 80].map((v) => (
              <g key={v}>
                <line
                  x1={v}
                  y1="0"
                  x2={v}
                  y2="100"
                  className="stroke-black/5 dark:stroke-white/5"
                  strokeWidth="0.4"
                />
                <line
                  x1="0"
                  y1={v}
                  x2="100"
                  y2={v}
                  className="stroke-black/5 dark:stroke-white/5"
                  strokeWidth="0.4"
                />
              </g>
            ))}
            {/* Delivery route line */}
            <line
              x1={restPos.x}
              y1={restPos.y}
              x2={destPos.x}
              y2={destPos.y}
              stroke="#E31E24"
              strokeWidth="1.2"
              strokeDasharray="2.5 2"
            />
          </svg>

          {KEY_DISTRICTS.slice(0, 5).map((dName) => {
            const zone = zones.find((z) => z.name === dName);
            if (!zone) return null;
            const pos = coordsToPercent(zone.lat, zone.lng);
            return (
              <div
                key={dName}
                style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none text-[9px] font-bold text-[#4A4945] dark:text-[#A1A1AA] bg-white/75 dark:bg-black/45 px-1.5 py-0.5 rounded"
              >
                {dName}
              </div>
            );
          })}

          <div
            style={{ left: `${restPos.x}%`, top: `${restPos.y}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center"
          >
            <span className="px-1.5 py-0.5 rounded bg-[#1C1C1E] text-white text-[9px] font-bold whitespace-nowrap mb-0.5">
              المطعم
            </span>
            <span className="w-3 h-3 rounded-full bg-[#F39200] border-2 border-white shadow" />
          </div>

          <div
            style={{ left: `${destPos.x}%`, top: `${destPos.y}%` }}
            className="absolute -translate-x-1/2 -translate-y-full pointer-events-none flex flex-col items-center"
          >
            <MapPin className="w-7 h-7 text-[#E31E24] fill-[#E31E24] drop-shadow-md" />
          </div>
        </div>

        <div
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          className="absolute left-2 bottom-2 flex gap-1 z-10"
        >
          <button
            type="button"
            aria-label="تكبير خريطة التتبع"
            onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.3).toFixed(2))))}
            className="w-8 h-8 rounded-lg bg-white/95 dark:bg-[#1D1D20]/95 border border-[#E8E5DF] dark:border-[#2E2E34] flex items-center justify-center cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="تصغير خريطة التتبع"
            onClick={() => {
              const nextZoom = Math.max(1, Number((zoom - 0.3).toFixed(2)));
              setZoom(nextZoom);
              setPan((p) => clampPan(p.x, p.y, nextZoom));
            }}
            className="w-8 h-8 rounded-lg bg-white/95 dark:bg-[#1D1D20]/95 border border-[#E8E5DF] dark:border-[#2E2E34] flex items-center justify-center cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <p className="flex items-center gap-1.5 text-[11px] text-[#6E6D68] dark:text-[#A1A1AA]">
        <ShieldCheck className="w-3.5 h-3.5 text-[#6F9610] shrink-0" />
        <span>يمكنك سحب الخريطة بحرية دون الخروج من تفاصيل الطلب.</span>
      </p>
    </div>
  );
}

export function OrdersView({
  userId,
  onOpenAuth,
  onReorder,
  onBrowseMenu,
}: OrdersViewProps) {
  const { settings } = useStorefront();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(Boolean(userId));
  const [loadError, setLoadError] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);

  useEffect(() => {
    if (!userId) {
      setOrders([]);
      setLoading(false);
      setLoadError(false);
      return;
    }
    setLoading(true);
    setLoadError(false);
    const unsub = subscribeToUserOrders(
      userId,
      (data) => {
        setOrders(data);
        setLoading(false);
        setLoadError(false);
      },
      () => {
        setLoading(false);
        setLoadError(true);
      }
    );
    return () => unsub();
  }, [userId, retryTick]);

  const handleCancel = async (orderId?: string) => {
    if (!orderId) return;
    setCancellingId(orderId);
    try {
      await cancelUserOrder(orderId);
      setSelectedOrder((prev) =>
        prev && prev.id === orderId ? { ...prev, status: 'cancelled' } : prev
      );
    } finally {
      setCancellingId(null);
    }
  };

  if (!userId) {
    return (
      <div className="max-w-lg mx-auto px-4 pt-10 pb-[calc(6rem+var(--safe-bottom))]">
        <div className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-3xl p-8 text-center">
          <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-[#FFF6D9] dark:bg-[#2A261B] text-[#E31E24] flex items-center justify-center">
            <ClipboardList className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF] mb-2">
            سجل طلباتك
          </h1>
          <p className="text-sm text-[#6E6D68] dark:text-[#A1A1AA] leading-relaxed mb-6">
            سجّل دخولك لحفظ طلباتك تلقائياً وإعادة طلب وجباتك المفضلة بضغطة زر.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="w-full min-h-[46px] py-3 rounded-xl bg-[#E31E24] hover:bg-[#C8191F] text-white font-extrabold text-sm cursor-pointer"
          >
            تسجيل الدخول أو إنشاء حساب
          </button>
        </div>
      </div>
    );
  }

  const activeOrderStatus = selectedOrder
    ? getStatusInfo(selectedOrder.status)
    : null;
  const ActiveStatusIcon = activeOrderStatus?.icon;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-5 pb-[calc(6rem+var(--safe-bottom))] md:pb-12">
      <div className="mb-5">
        <h1 className="text-xl sm:text-2xl font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
          طلباتي السابقة
        </h1>
        <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA] mt-0.5">
          اضغط على أي طلب لعرض التفاصيل والخريطة أو أعد طلبه بضغطة واحدة
        </p>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-36 rounded-2xl bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] animate-pulse"
            />
          ))}
        </div>
      ) : loadError ? (
        <div className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-3xl p-8 text-center">
          <p className="text-base font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF] mb-1">
            تعذّر تحميل سجل الطلبات حالياً
          </p>
          <p className="text-sm text-[#6E6D68] dark:text-[#A1A1AA] mb-5">
            تحقق من اتصال الإنترنت ثم أعد المحاولة.
          </p>
          <button
            type="button"
            onClick={() => setRetryTick((t) => t + 1)}
            className="min-h-[44px] px-6 py-3 rounded-xl bg-[#E31E24] text-white text-sm font-extrabold cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-3xl p-10 text-center">
          <p className="text-base font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF] mb-1">
            لا توجد طلبات مسجلة بعد
          </p>
          <p className="text-sm text-[#6E6D68] dark:text-[#A1A1AA] mb-5">
            عند إرسال أي طلب سيظهر هنا مع تفاصيله الكاملة.
          </p>
          <button
            type="button"
            onClick={onBrowseMenu}
            className="min-h-[44px] px-6 py-3 rounded-xl bg-[#E31E24] text-white text-sm font-extrabold cursor-pointer"
          >
            تصفح القائمة
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const statusInfo = getStatusInfo(order.status);
            const StatusIcon = statusInfo.icon;
            const waText = encodeURIComponent(
              `استفسار عن الطلب ${order.orderNumber} (${order.customerName}) بقيمة ${formatYER(
                order.total,
                settings.currencyLabel
              )}`
            );

            return (
              <article
                key={order.id || order.orderNumber}
                onClick={() => setSelectedOrder(order)}
                className="bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] hover:border-[#E31E24]/50 rounded-2xl p-4 sm:p-5 transition-colors cursor-pointer"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E8E5DF] dark:border-[#2E2E34]">
                  <div>
                    <span className="font-mono-num font-extrabold text-sm sm:text-base text-[#1C1C1E] dark:text-[#F5F3EF]">
                      {order.orderNumber}
                    </span>
                    <span className="text-xs text-[#6E6D68] dark:text-[#A1A1AA] mr-2">
                      · {formatOrderDate(order.createdAt)}
                    </span>
                  </div>
                  <div
                    className={`flex items-center gap-1.5 text-xs font-extrabold ${statusInfo.textClass}`}
                  >
                    <StatusIcon className="w-4 h-4" />
                    <span>{statusInfo.label}</span>
                  </div>
                </div>

                <div className="py-3 space-y-1.5 text-xs sm:text-sm">
                  {order.items.map((item, idx) => (
                    <div key={idx} className="flex justify-between gap-2">
                      <span>
                        <strong className="font-mono-num">{item.qty}×</strong>{' '}
                        {item.name}
                        {item.note && (
                          <span className="text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
                            {' '}
                            ({item.note})
                          </span>
                        )}
                      </span>
                      <span className="font-mono-num font-bold shrink-0">
                        {formatYER(item.price * item.qty, settings.currencyLabel)}
                      </span>
                    </div>
                  ))}
                </div>

                <div
                  className="pt-3 border-t border-[#E8E5DF] dark:border-[#2E2E34] flex flex-wrap items-center justify-between gap-3"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
                    <span>{order.areaName}</span> ·{' '}
                    <span>
                      {order.paymentMethod === 'cash' ? 'كاش عند الاستلام' : 'تحويل بنكي'}
                    </span>{' '}
                    ·{' '}
                    <strong className="text-sm text-[#E31E24] font-mono-num">
                      {formatYER(order.total, settings.currencyLabel)}
                    </strong>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedOrder(order)}
                      className="min-h-[38px] px-3 py-2 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] text-xs font-bold hover:border-[#E31E24] cursor-pointer"
                    >
                      التفاصيل والخريطة
                    </button>

                    <button
                      type="button"
                      onClick={() => onReorder(order.items)}
                      className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#95C11F] hover:bg-[#84AD18] text-[#1C1C1E] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>إعادة الطلب</span>
                    </button>

                    <a
                      href={`https://wa.me/${settings.whatsappIntl}?text=${waText}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3.5 py-2 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] text-xs font-bold flex items-center gap-1.5 hover:border-[#95C11F]"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-[#6F9610]" />
                      <span>واتساب</span>
                    </a>

                    {order.status === 'sent_to_whatsapp' && order.id && (
                      <button
                        type="button"
                        disabled={cancellingId === order.id}
                        onClick={() => handleCancel(order.id)}
                        className="min-h-[38px] px-3 py-2 rounded-xl text-xs font-bold text-[#E31E24] hover:bg-[#E31E24]/10 cursor-pointer disabled:opacity-50"
                      >
                        {cancellingId === order.id ? 'جاري الإلغاء...' : 'إلغاء'}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Swipe-to-Dismiss Order Details & Map Tracking Sheet */}
      {selectedOrder && activeOrderStatus && ActiveStatusIcon && (
        <SwipeableSheet
          open={Boolean(selectedOrder)}
          onClose={() => setSelectedOrder(null)}
          ariaLabel={`تفاصيل الطلب ${selectedOrder.orderNumber}`}
          backId="order-details-sheet"
          backPriority={30}
          maxWidthClass="sm:max-w-xl"
          header={
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-extrabold font-mono-num text-[#1C1C1E] dark:text-[#F5F3EF]">
                    {selectedOrder.orderNumber}
                  </h2>
                  <span
                    className={`flex items-center gap-1 text-xs font-extrabold ${activeOrderStatus.textClass}`}
                  >
                    <ActiveStatusIcon className="w-3.5 h-3.5" />
                    <span>{activeOrderStatus.label}</span>
                  </span>
                </div>
                <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
                  {formatOrderDate(selectedOrder.createdAt)} · اسحب للأسفل للإغلاق
                </p>
              </div>
              <button
                type="button"
                aria-label="إغلاق تفاصيل الطلب"
                onClick={() => setSelectedOrder(null)}
                className="w-10 h-10 rounded-full bg-[#F3F1EC] dark:bg-[#27272B] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          }
          footer={
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const items = selectedOrder.items;
                  setSelectedOrder(null);
                  onReorder(items);
                }}
                className="flex-1 min-h-[46px] py-3 px-4 rounded-xl bg-[#95C11F] hover:bg-[#84AD18] text-[#1C1C1E] text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>إعادة هذا الطلب</span>
              </button>

              {selectedOrder.status === 'sent_to_whatsapp' && selectedOrder.id && (
                <button
                  type="button"
                  disabled={cancellingId === selectedOrder.id}
                  onClick={() => handleCancel(selectedOrder.id)}
                  className="min-h-[46px] px-4 py-3 rounded-xl border border-[#E31E24]/30 text-[#E31E24] text-xs font-extrabold hover:bg-[#E31E24]/10 cursor-pointer disabled:opacity-50"
                >
                  {cancellingId === selectedOrder.id ? 'جاري الإلغاء...' : 'إلغاء الطلب'}
                </button>
              )}
            </div>
          }
        >
          <div className="space-y-4 py-1">
            {/* Delivery Progress Strip */}
            {selectedOrder.status !== 'cancelled' && (
              <div className="grid grid-cols-3 gap-2 text-center bg-[#FAF9F6] dark:bg-[#27272B]/60 border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-3">
                {[
                  { label: 'تم إرسال الطلب', done: true },
                  {
                    label: 'تأكيد وتجهيز',
                    done: selectedOrder.status === 'confirmed',
                  },
                  {
                    label: 'التوصيل للموقع',
                    done: false,
                  },
                ].map((step, i) => (
                  <div key={step.label} className="space-y-1">
                    <div
                      className={`h-1.5 rounded-full ${
                        step.done
                          ? 'bg-[#95C11F]'
                          : i === 1 && selectedOrder.status === 'sent_to_whatsapp'
                          ? 'bg-[#F39200]/60'
                          : 'bg-[#E8E5DF] dark:bg-[#3A3A42]'
                      }`}
                    />
                    <span
                      className={`block text-[11px] font-bold ${
                        step.done
                          ? 'text-[#1C1C1E] dark:text-[#F5F3EF]'
                          : 'text-[#6E6D68] dark:text-[#A1A1AA]'
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Protected Tracking / Location Map */}
            <OrderTrackingMap
              order={selectedOrder}
              active={Boolean(selectedOrder)}
            />

            {/* Delivery Info */}
            <div className="bg-[#FAF9F6] dark:bg-[#27272B]/60 border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-3.5 text-xs space-y-1.5">
              <div className="font-extrabold text-sm text-[#1C1C1E] dark:text-[#F5F3EF]">
                بيانات التوصيل
              </div>
              <p className="text-[#6E6D68] dark:text-[#A1A1AA]">
                {selectedOrder.customerName} · {selectedOrder.customerPhone}
              </p>
              <p className="text-[#1C1C1E] dark:text-[#E4E4E7]">
                {selectedOrder.areaName} — {selectedOrder.street}، {selectedOrder.neighborhood}
              </p>
              <p className="text-[#6E6D68] dark:text-[#A1A1AA]">
                المعلم: {selectedOrder.landmark}
              </p>
            </div>

            {/* Items & Totals */}
            <div className="bg-[#FAF9F6] dark:bg-[#27272B]/60 border border-[#E8E5DF] dark:border-[#2E2E34] rounded-2xl p-3.5 space-y-2 text-xs">
              <div className="font-extrabold text-sm text-[#1C1C1E] dark:text-[#F5F3EF]">
                الأصناف المطلوبة
              </div>
              {selectedOrder.items.map((item, idx) => (
                <div key={idx} className="flex justify-between gap-2">
                  <span>
                    <strong className="font-mono-num">{item.qty}×</strong> {item.name}
                    {item.note && (
                      <span className="text-[#6E6D68] dark:text-[#A1A1AA]">
                        {' '}
                        ({item.note})
                      </span>
                    )}
                  </span>
                  <span className="font-mono-num font-bold shrink-0">
                    {formatYER(item.price * item.qty, settings.currencyLabel)}
                  </span>
                </div>
              ))}
              <div className="pt-2 border-t border-[#E8E5DF] dark:border-[#2E2E34] space-y-1">
                <div className="flex justify-between text-[#6E6D68] dark:text-[#A1A1AA]">
                  <span>مجموع الأصناف</span>
                  <span className="font-mono-num font-bold">
                    {formatYER(selectedOrder.subtotal, settings.currencyLabel)}
                  </span>
                </div>
                <div className="flex justify-between text-[#6E6D68] dark:text-[#A1A1AA]">
                  <span>التوصيل</span>
                  <span className="font-mono-num font-bold">
                    {selectedOrder.deliveryFee > 0
                      ? formatYER(selectedOrder.deliveryFee, settings.currencyLabel)
                      : 'عند التأكيد'}
                  </span>
                </div>
                <div className="flex justify-between items-baseline pt-1 text-sm font-extrabold">
                  <span>الإجمالي</span>
                  <span className="text-[#E31E24] font-mono-num">
                    {formatYER(selectedOrder.total, settings.currencyLabel)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </SwipeableSheet>
      )}
    </div>
  );
}
