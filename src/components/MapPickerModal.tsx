import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  Crosshair,
  MapPin,
  Minus,
  Navigation,
  Plus,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useStorefront } from '../context/StorefrontContext';
import { useGestureExclusion } from '../hooks/useGestureExclusion';
import { SwipeableSheet } from './SwipeableSheet';

export interface GeoCoords {
  lat: number;
  lng: number;
}

interface MapPickerModalProps {
  open: boolean;
  initialCoords: GeoCoords | null;
  selectedAreaIndex: number | null;
  onConfirm: (coords: GeoCoords) => void;
  onClose: () => void;
}

// Aden bounding box covering Buraika (west) to Al-Arish (east), Tawahi/Crater (south) to Dar Saad/Al-Rabat (north)
export const ADEN_BOUNDS = {
  minLat: 12.742,
  maxLat: 12.922,
  minLng: 44.865,
  maxLng: 45.075,
};

export const RESTAURANT_COORDS: GeoCoords = { lat: 12.8468, lng: 45.0021 };

export function coordsToPercent(lat: number, lng: number) {
  const x = ((lng - ADEN_BOUNDS.minLng) / (ADEN_BOUNDS.maxLng - ADEN_BOUNDS.minLng)) * 100;
  const y = ((ADEN_BOUNDS.maxLat - lat) / (ADEN_BOUNDS.maxLat - ADEN_BOUNDS.minLat)) * 100;
  return {
    x: Math.max(4, Math.min(96, x)),
    y: Math.max(6, Math.min(94, y)),
  };
}

function percentToCoords(xPct: number, yPct: number): GeoCoords {
  const clampedX = Math.max(0, Math.min(100, xPct));
  const clampedY = Math.max(0, Math.min(100, yPct));
  const lng =
    ADEN_BOUNDS.minLng + (clampedX / 100) * (ADEN_BOUNDS.maxLng - ADEN_BOUNDS.minLng);
  const lat =
    ADEN_BOUNDS.maxLat - (clampedY / 100) * (ADEN_BOUNDS.maxLat - ADEN_BOUNDS.minLat);
  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
  };
}

export const KEY_DISTRICTS = [
  'مربع المنصورة',
  'الشيخ عثمان',
  'إنماء',
  'دار سعد',
  'كريتر',
  'المعلا',
  'التواهي',
  'العريش',
  'البريقة',
];

export function MapPickerModal({
  open,
  initialCoords,
  selectedAreaIndex,
  onConfirm,
  onClose,
}: MapPickerModalProps) {
  const { zones, settings } = useStorefront();
  const defaultCenter =
    initialCoords ??
    (selectedAreaIndex !== null && zones[selectedAreaIndex]
      ? {
          lat: zones[selectedAreaIndex].lat,
          lng: zones[selectedAreaIndex].lng,
        }
      : RESTAURANT_COORDS);

  const [pin, setPin] = useState<GeoCoords>(defaultCenter);
  const [pasteInput, setPasteInput] = useState('');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Interactive pan & zoom state protected from Android back gestures
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });

  const mapSurfaceRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    moved: boolean;
  } | null>(null);

  useGestureExclusion(mapSurfaceRef, open);

  const clampPan = (nx: number, ny: number, z: number) => {
    const maxOffset = ((z - 1) * 140) + 48;
    return {
      x: Math.max(-maxOffset, Math.min(maxOffset, nx)),
      y: Math.max(-maxOffset, Math.min(maxOffset, ny)),
    };
  };

  const handleMapPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
      moved: false,
    };
  };

  const handleMapPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const st = dragRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (!st.moved && Math.hypot(dx, dy) > 6) {
      st.moved = true;
    }
    if (st.moved) {
      setPan(clampPan(st.origPanX + dx, st.origPanY + dy, zoom));
    }
  };

  const handleMapPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const st = dragRef.current;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (st && !st.moved && mapSurfaceRef.current) {
      const rect = mapSurfaceRef.current.getBoundingClientRect();
      const relX = (e.clientX - rect.left - rect.width / 2 - pan.x) / zoom + rect.width / 2;
      const relY = (e.clientY - rect.top - rect.height / 2 - pan.y) / zoom + rect.height / 2;
      const xPct = (relX / rect.width) * 100;
      const yPct = (relY / rect.height) * 100;
      setPin(percentToCoords(xPct, yPct));
      setStatusMsg('تم تحديد الموقع على خريطة عدن');
    }
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setStatusMsg('المتصفح لا يدعم تحديد الموقع التلقائي');
      return;
    }
    setGpsLoading(true);
    setStatusMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        setPin({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setStatusMsg('تم التقاط موقعك الحالي بنجاح');
      },
      () => {
        setGpsLoading(false);
        setStatusMsg('تعذّر الوصول لموقعك. فعّل إذن الموقع أو حدد نقطتك على الخريطة');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleParseLink = (val: string) => {
    setPasteInput(val);
    const match = val.match(/(-?\d{1,2}\.\d{3,})\s*[,،\s]\s*(-?\d{1,3}\.\d{3,})/);
    if (match) {
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        setPin({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
        setStatusMsg('تم استخراج الإحداثيات من الرابط');
      }
    }
  };

  const pinPos = coordsToPercent(pin.lat, pin.lng);
  const restPos = coordsToPercent(RESTAURANT_COORDS.lat, RESTAURANT_COORDS.lng);

  const header = (
    <div className="flex items-center justify-between gap-2">
      <div>
        <h3 className="text-lg font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
          تحديد موقع التوصيل في عدن
        </h3>
        <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
          اسحب لتحريك الخريطة أو اضغط لوضع دبوس التوصيل
        </p>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="إغلاق"
        className="w-10 h-10 rounded-full bg-[#F3F1EC] dark:bg-[#27272B] flex items-center justify-center cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );

  const footer = (
    <div className="flex gap-2.5">
      <button
        type="button"
        onClick={() => onConfirm(pin)}
        className="flex-1 min-h-[46px] py-3 px-4 rounded-xl bg-[#95C11F] hover:bg-[#84AD18] text-[#1C1C1E] font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
      >
        <Navigation className="w-4 h-4" />
        <span>اعتماد هذا الموقع</span>
      </button>
      <button
        type="button"
        onClick={onClose}
        className="min-h-[46px] px-5 py-3 rounded-xl bg-[#F3F1EC] dark:bg-[#27272B] text-sm font-bold cursor-pointer"
      >
        إلغاء
      </button>
    </div>
  );

  return (
    <SwipeableSheet
      open={open}
      onClose={onClose}
      ariaLabel="تحديد موقع التوصيل على الخريطة"
      backId="map-picker-modal"
      backPriority={40}
      maxWidthClass="sm:max-w-xl"
      dragOnBody={false}
      header={header}
      footer={footer}
    >
      {/* Quick GPS & District Chips */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <button
          type="button"
          onClick={handleUseGps}
          disabled={gpsLoading}
          className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#E31E24] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          <Crosshair className="w-3.5 h-3.5" />
          <span>{gpsLoading ? 'جاري التحديد...' : 'موقعي الحالي (GPS)'}</span>
        </button>
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {KEY_DISTRICTS.map((dName) => {
            const zone = zones.find((z) => z.name === dName);
            if (!zone) return null;
            return (
              <button
                key={dName}
                type="button"
                onClick={() => {
                  setPin({ lat: zone.lat, lng: zone.lng });
                  setPan({ x: 0, y: 0 });
                  setStatusMsg(`تم توجيه الدبوس إلى ${zone.name}`);
                }}
                className="px-2.5 py-1.5 rounded-lg border border-[#E8E5DF] dark:border-[#2E2E34] text-[11px] font-bold whitespace-nowrap hover:border-[#E31E24] cursor-pointer"
              >
                {dName}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Aden Coordinate Map Surface (Protected via SystemGestureExclusionRects) */}
      <div
        ref={mapSurfaceRef}
        data-gesture-exclude="true"
        onPointerDown={handleMapPointerDown}
        onPointerMove={handleMapPointerMove}
        onPointerUp={handleMapPointerUp}
        onPointerCancel={handleMapPointerUp}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
        role="application"
        aria-label="خريطة عدن التفاعلية لاختيار الموقع"
        className="relative w-full h-64 sm:h-72 rounded-2xl overflow-hidden border border-[#E8E5DF] dark:border-[#2E2E34] bg-[#ECE8DF] dark:bg-[#232429] cursor-grab active:cursor-grabbing select-none touch-none overscroll-none"
      >
        <div
          className="absolute inset-0 transition-transform duration-75 ease-out origin-center"
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
          }}
        >
          {/* Subtle grid & coastline stylization of Aden */}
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
            <path
              d="M 15 88 Q 35 60 65 42 L 85 20"
              fill="none"
              className="stroke-white/70 dark:stroke-white/15"
              strokeWidth="1.2"
            />
            <path
              d="M 50 10 L 65 42 L 82 78"
              fill="none"
              className="stroke-white/70 dark:stroke-white/15"
              strokeWidth="1.2"
            />
          </svg>

          {/* District reference labels */}
          {KEY_DISTRICTS.map((dName) => {
            const zone = zones.find((z) => z.name === dName);
            if (!zone) return null;
            const pos = coordsToPercent(zone.lat, zone.lng);
            return (
              <div
                key={dName}
                style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none text-[10px] font-bold text-[#4A4945] dark:text-[#A1A1AA] bg-white/75 dark:bg-black/45 px-1.5 py-0.5 rounded"
              >
                {dName}
              </div>
            );
          })}

          {/* Restaurant Pin */}
          <div
            style={{ left: `${restPos.x}%`, top: `${restPos.y}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center"
          >
            <span className="px-1.5 py-0.5 rounded bg-[#1C1C1E] text-white text-[9px] font-bold whitespace-nowrap mb-0.5">
              مطعم {settings.restaurantName}
            </span>
            <span className="w-3 h-3 rounded-full bg-[#F39200] border-2 border-white shadow" />
          </div>

          {/* Selected Customer Pin */}
          <div
            style={{ left: `${pinPos.x}%`, top: `${pinPos.y}%` }}
            className="absolute -translate-x-1/2 -translate-y-full pointer-events-none transition-all duration-150 flex flex-col items-center"
          >
            <MapPin className="w-8 h-8 text-[#E31E24] fill-[#E31E24] drop-shadow-md" />
          </div>
        </div>

        {/* Zoom & Recenter Controls */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          className="absolute left-2.5 bottom-2.5 flex flex-col gap-1.5 z-10"
        >
          <button
            type="button"
            aria-label="تكبير الخريطة"
            onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.35).toFixed(2))))}
            className="w-9 h-9 rounded-xl bg-white/95 dark:bg-[#1D1D20]/95 border border-[#E8E5DF] dark:border-[#2E2E34] flex items-center justify-center shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="تصغير الخريطة"
            onClick={() => {
              const nextZoom = Math.max(1, Number((zoom - 0.35).toFixed(2)));
              setZoom(nextZoom);
              setPan((p) => clampPan(p.x, p.y, nextZoom));
            }}
            className="w-9 h-9 rounded-xl bg-white/95 dark:bg-[#1D1D20]/95 border border-[#E8E5DF] dark:border-[#2E2E34] flex items-center justify-center shadow-sm cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>
          {(zoom > 1 || pan.x !== 0 || pan.y !== 0) && (
            <button
              type="button"
              aria-label="إعادة توسيط الخريطة"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className="w-9 h-9 rounded-xl bg-white/95 dark:bg-[#1D1D20]/95 border border-[#E8E5DF] dark:border-[#2E2E34] flex items-center justify-center shadow-sm cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[#6E6D68] dark:text-[#A1A1AA]">
        <ShieldCheck className="w-3.5 h-3.5 text-[#6F9610] shrink-0" />
        <span>حواف الخريطة محمية من إيماءة الرجوع لتسهيل التحريك والتكبير بحرية.</span>
      </p>

      {/* Paste Google Maps link helper */}
      <div className="mt-3">
        <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
          أو الصق رابط/إحداثيات من خرائط جوجل (اختياري)
        </label>
        <input
          type="text"
          dir="ltr"
          value={pasteInput}
          onChange={(e) => handleParseLink(e.target.value)}
          placeholder="https://maps.google.com/?q=12.8468,45.0021"
          className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-xs font-mono-num text-[#1C1C1E] dark:text-[#F5F3EF] border border-transparent focus:outline-none focus:border-[#F39200]"
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="font-mono-num text-[#6E6D68] dark:text-[#A1A1AA]">
          الإحداثيات: {pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}
        </div>
        {statusMsg && (
          <span className="text-[#6F9610] dark:text-[#95C11F] font-bold">
            {statusMsg}
          </span>
        )}
      </div>
    </SwipeableSheet>
  );
}
