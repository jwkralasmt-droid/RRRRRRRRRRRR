import {
  EmailAuthProvider,
  GoogleAuthProvider,
  PhoneAuthProvider,
  createUserWithEmailAndPassword,
  linkWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  clearRecaptchaVerifier,
  createRecaptchaVerifier,
  db,
  handleFirestoreError,
  isOfflineOrTimeoutError,
  isPermissionError,
} from './firebase';
import {
  restCommitDocument,
  restGetDocument,
  restQueryAllOrders,
  restQueryOrdersByUser,
} from './firestoreRest';
import { getActivePriceMap, getActiveStorefrontConfig } from './storefrontService';
import { toLatinDigits } from '../utils/digits';

export { toLatinDigits };

export interface UserProfile {
  uid: string;
  name: string;
  email?: string;
  phone: string;
  phoneVerified?: boolean;
  defaultAreaIndex?: number;
  defaultStreet?: string;
  defaultNeighborhood?: string;
  defaultLandmark?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CountryCodeOption {
  code: string;
  label: string;
  flag: string;
}

export const COUNTRY_CODES: CountryCodeOption[] = [
  { code: '+967', label: 'اليمن (+967)', flag: '🇾🇪' },
  { code: '+966', label: 'السعودية (+966)', flag: '🇸🇦' },
  { code: '+971', label: 'الإمارات (+971)', flag: '🇦🇪' },
  { code: '+965', label: 'الكويت (+965)', flag: '🇰🇼' },
  { code: '+974', label: 'قطر (+974)', flag: '🇶🇦' },
  { code: '+973', label: 'البحرين (+973)', flag: '🇧🇭' },
  { code: '+968', label: 'عُمان (+968)', flag: '🇴🇲' },
  { code: '+962', label: 'الأردن (+962)', flag: '🇯🇴' },
  { code: '+20', label: 'مصر (+20)', flag: '🇪🇬' },
  { code: '+964', label: 'العراق (+964)', flag: '🇮🇶' },
  { code: '+961', label: 'لبنان (+961)', flag: '🇱🇧' },
  { code: '+90', label: 'تركيا (+90)', flag: '🇹🇷' },
  { code: '+44', label: 'بريطانيا (+44)', flag: '🇬🇧' },
  { code: '+1', label: 'أمريكا / كندا (+1)', flag: '🇺🇸' },
];

export interface PendingVerificationState {
  uid: string;
  phone: string;
  verificationId: string | null;
  smsSending?: boolean;
  smsSentAt: number | null;
  emailSentAt: number | null;
  initialSmsError: string | null;
}

let pendingVerificationState: PendingVerificationState | null = null;
const pendingVerificationListeners = new Set<
  (state: PendingVerificationState | null) => void
>();

function notifyPendingVerificationListeners(): void {
  for (const listener of pendingVerificationListeners) {
    listener(pendingVerificationState);
  }
}

export function getPendingVerificationState(uid?: string): PendingVerificationState | null {
  if (!pendingVerificationState) return null;
  if (uid && pendingVerificationState.uid !== uid) return null;
  return pendingVerificationState;
}

export function subscribePendingVerificationState(
  uid: string,
  listener: (state: PendingVerificationState | null) => void
): () => void {
  const wrapped = (state: PendingVerificationState | null) => {
    if (!state || state.uid === uid) {
      listener(state);
    }
  };
  pendingVerificationListeners.add(wrapped);
  wrapped(getPendingVerificationState(uid));
  return () => {
    pendingVerificationListeners.delete(wrapped);
  };
}

export function setPendingVerificationState(next: PendingVerificationState | null): void {
  pendingVerificationState = next;
  notifyPendingVerificationListeners();
}

export function clearPendingVerificationState(): void {
  pendingVerificationState = null;
  notifyPendingVerificationListeners();
}

export interface OrderItemPayload {
  name: string;
  price: number;
  qty: number;
  note?: string;
}

export interface OrderRecord {
  id?: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerPhone: string;
  areaName: string;
  areaIndex: number;
  street: string;
  neighborhood: string;
  landmark: string;
  locationLat?: number;
  locationLng?: number;
  items: OrderItemPayload[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  paymentMethod: 'cash' | 'transfer';
  bankAccountName?: string;
  transferRef?: string;
  orderNote?: string;
  status: 'sent_to_whatsapp' | 'confirmed' | 'cancelled';
  createdAt?: unknown;
  updatedAt?: unknown;
}

const SDK_FAST_TIMEOUT_MS = 3200;

function withTimeout<T>(promise: Promise<T>, ms = SDK_FAST_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error('Firestore client timeout'));
    }, ms);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function makeTimestampWrapper(ms: number) {
  return {
    toDate: () => new Date(ms),
    toMillis: () => ms,
  };
}

function extractTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'object' && val !== null) {
    const withToMillis = val as { toMillis?: () => number; __tsMs?: number };
    if (typeof withToMillis.toMillis === 'function') {
      return withToMillis.toMillis();
    }
    if (typeof withToMillis.__tsMs === 'number') {
      return withToMillis.__tsMs;
    }
  }
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

const profileMemoryCache = new Map<string, UserProfile>();
const ordersMemoryCache = new Map<string, OrderRecord[]>();

function isValidDocumentId(id: string): boolean {
  return typeof id === 'string' && /^[a-zA-Z0-9_\-]{1,128}$/.test(id);
}

function purgeLegacyLocalStoragePII(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && (k.startsWith('joker_profile_') || k.startsWith('joker_orders_'))) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
}

purgeLegacyLocalStoragePII();

export function clearSensitiveSessionCaches(): void {
  profileMemoryCache.clear();
  ordersMemoryCache.clear();
  purgeLegacyLocalStoragePII();
}

function readCachedProfile(uid: string): UserProfile | null {
  return profileMemoryCache.get(uid) ?? null;
}

function writeCachedProfile(uid: string, profile: UserProfile): void {
  profileMemoryCache.set(uid, { ...profile });
}

function readCachedOrders(uid: string): OrderRecord[] {
  return ordersMemoryCache.get(uid) ?? [];
}

function writeCachedOrders(uid: string, orders: OrderRecord[]): void {
  ordersMemoryCache.set(uid, orders.slice(0, 50));
}

function mergeAndSortOrders(primary: OrderRecord[], secondary: OrderRecord[]): OrderRecord[] {
  const byKey = new Map<string, OrderRecord>();
  for (const item of secondary) {
    const key = item.id || item.orderNumber;
    byKey.set(key, item);
  }
  for (const item of primary) {
    const key = item.id || item.orderNumber;
    byKey.set(key, item);
  }
  const merged = Array.from(byKey.values());
  merged.sort((a, b) => extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt));
  return merged;
}

const orderListenersByUid = new Map<string, Set<(orders: OrderRecord[]) => void>>();

function notifyOrderSubscribers(uid: string, orders: OrderRecord[]) {
  const listeners = orderListenersByUid.get(uid);
  if (!listeners) return;
  for (const cb of listeners) {
    cb(orders);
  }
}

/** Formats a dial code (e.g. "+967") and local phone digits into strict E.164 format */
export function formatE164Phone(dialCode: string, rawInput: string): string {
  const cleanDial = `+${toLatinDigits(dialCode).replace(/\D/g, '')}`;
  let localDigits = toLatinDigits(rawInput).replace(/\D/g, '');
  const dialDigits = cleanDial.slice(1);
  if (localDigits.startsWith(`00${dialDigits}`)) {
    localDigits = localDigits.slice(dialDigits.length + 2);
  } else if (localDigits.startsWith(dialDigits) && localDigits.length > 9) {
    localDigits = localDigits.slice(dialDigits.length);
  }
  if (localDigits.startsWith('0') && localDigits.length > 7) {
    localDigits = localDigits.slice(1);
  }
  return `${cleanDial}${localDigits}`;
}

export function isValidE164Phone(e164: string): boolean {
  return /^\+[1-9]\d{6,14}$/.test(e164);
}

export function splitE164Phone(e164?: string | null): { dialCode: string; localNumber: string } {
  const clean = (e164 || '').trim();
  if (!clean) return { dialCode: '+967', localNumber: '' };
  const sorted = [...COUNTRY_CODES].sort((a, b) => b.code.length - a.code.length);
  const matched = sorted.find((c) => clean.startsWith(c.code));
  if (matched) {
    return {
      dialCode: matched.code,
      localNumber: clean.slice(matched.code.length),
    };
  }
  if (clean.startsWith('+')) {
    const match = clean.match(/^(\+\d{1,3})(\d+)$/);
    if (match) {
      return { dialCode: match[1], localNumber: match[2] };
    }
  }
  return { dialCode: '+967', localNumber: normalizePhone(clean) };
}

export function isValidEmailAddress(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

/**
 * Checks whether the Firebase user has confirmed BOTH Email Verification and Phone Verification.
 */
export function isAccountFullyVerified(user: User | null): boolean {
  if (!user) return false;
  return Boolean(user.emailVerified) && Boolean(user.phoneNumber);
}

/** Normalizes any Yemeni phone format (+967 77..., 00967..., 077...) to 9 local digits */
export function normalizePhone(input: string): string {
  let d = toLatinDigits(input).replace(/\D/g, '');
  if (d.startsWith('00967')) {
    d = d.slice(5);
  } else if (d.startsWith('967')) {
    d = d.slice(3);
  }
  if (d.length === 10 && d.startsWith('0')) {
    d = d.slice(1);
  }
  return d;
}

/** Valid Yemeni mobile: 9 digits starting with 70, 71, 73, 77, or 78 */
export function isValidYemeniMobile(local: string): boolean {
  return /^(70|71|73|77|78)\d{7}$/.test(local);
}

export function internalEmailForPhone(local: string): string {
  return `${local}@phone.jokercapital.app`;
}

export function extractLocalPhoneFromUser(user: User | null, profilePhone?: string): string {
  const candidate = user?.phoneNumber || profilePhone || '';
  if (candidate) {
    if (candidate.startsWith('+967')) {
      const norm = normalizePhone(candidate);
      if (isValidYemeniMobile(norm)) return norm;
    }
    return splitE164Phone(candidate).localNumber;
  }
  if (user?.email?.endsWith('@phone.jokercapital.app')) {
    const local = user.email.split('@')[0];
    if (isValidYemeniMobile(local)) return local;
  }
  return '';
}

function ensurePersistentRecaptchaAnchor(containerId = 'joker-recaptcha-anchor'): string {
  if (typeof document !== 'undefined') {
    let el = document.getElementById(containerId);
    if (!el) {
      el = document.createElement('div');
      el.id = containerId;
      el.setAttribute('aria-hidden', 'true');
      el.style.position = 'fixed';
      el.style.bottom = '0';
      el.style.left = '0';
      el.style.zIndex = '60';
      document.body.appendChild(el);
    }
  }
  return containerId;
}

export function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code)
      : '';

  switch (code) {
    case 'auth/email-already-in-use':
      return 'هذا البريد الإلكتروني مسجّل مسبقاً. سجّل الدخول أو استخدم استعادة كلمة المرور.';
    case 'auth/credential-already-in-use':
      return 'رقم الهاتف هذا مرتبط مسبقاً بحساب آخر.';
    case 'auth/provider-already-linked':
      return 'تم ربط وتوثيق رقم الهاتف بهذا الحساب مسبقاً.';
    case 'auth/weak-password':
      return 'كلمة المرور ضعيفة، يجب أن تكون 6 أحرف أو أرقام على الأقل.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'بيانات الدخول غير صحيحة، تأكد من البريد الإلكتروني وكلمة المرور.';
    case 'auth/invalid-email':
      return 'صيغة البريد الإلكتروني غير صحيحة.';
    case 'auth/invalid-phone-number':
      return 'رقم الهاتف غير صحيح، تحقق من رمز الدولة والأرقام المدخلة.';
    case 'auth/invalid-verification-code':
      return 'رمز التحقق المكوّن من 6 أرقام غير صحيح، يرجى التأكد والمحاولة مجدداً.';
    case 'auth/code-expired':
    case 'auth/session-expired':
      return 'انتهت صلاحية رمز التحقق، يرجى طلب رمز جديد.';
    case 'auth/missing-verification-code':
      return 'يرجى إدخال رمز التحقق المكوّن من 6 أرقام كاملاً.';
    case 'auth/requires-recent-login':
      return 'لأمان حسابك، يرجى إعادة التحقق من الرمز قبل تحديث كلمة المرور.';
    case 'auth/user-disabled':
      return 'تم إيقاف هذا الحساب، تواصل مع إدارة المطعم.';
    case 'auth/too-many-requests':
      return 'تم إرسال محاولات كثيرة، يرجى الانتظار قليلاً ثم إعادة المحاولة.';
    case 'auth/quota-exceeded':
      return 'تم بلوغ الحد اليومي لإرسال رسائل التحقق القصيرة SMS في Firebase.';
    case 'auth/network-request-failed':
      return 'تعذّر الاتصال بالإنترنت، تحقق من الشبكة ثم أعد المحاولة.';
    case 'auth/operation-not-allowed':
      return 'مزود تسجيل الدخول أو التحقق عبر SMS غير مفعّل في Firebase Authentication.';
    case 'auth/captcha-check-failed':
    case 'auth/missing-recaptcha-token':
    case 'auth/invalid-app-credential':
      return 'تعذّر إتمام التحقق الأمني (reCAPTCHA)، أعد المحاولة أو تأكد من إضافة النطاق في Firebase Console.';
    case 'auth/popup-closed-by-user':
      return 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.';
    case 'auth/popup-blocked':
      return 'المتصفح منع النافذة المنبثقة، اسمح بها ثم حاول مجدداً.';
    default:
      return code ? `حدث خطأ في المصادقة (${code})` : 'حدث خطأ غير متوقع، حاول مرة أخرى.';
  }
}

async function createProfileDocWithFallback(params: {
  uid: string;
  name: string;
  email?: string;
  phone: string;
  phoneVerified?: boolean;
}): Promise<void> {
  const profilePath = `users/${params.uid}`;
  const baseFields: UserProfile = {
    uid: params.uid,
    name: params.name,
    phone: params.phone,
    ...(params.email ? { email: params.email } : {}),
    ...(typeof params.phoneVerified === 'boolean'
      ? { phoneVerified: params.phoneVerified }
      : {}),
  };
  writeCachedProfile(params.uid, baseFields);

  try {
    await withTimeout(
      setDoc(doc(db, 'users', params.uid), {
        ...baseFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  } catch (fsErr) {
    if (isPermissionError(fsErr)) {
      handleFirestoreError(fsErr, OperationType.CREATE, profilePath);
    }
    try {
      await restCommitDocument({
        docPath: profilePath,
        fields: baseFields as unknown as Record<string, unknown>,
        serverTimestampFields: ['createdAt', 'updatedAt'],
      });
    } catch (restErr) {
      if (isPermissionError(restErr)) {
        handleFirestoreError(restErr, OperationType.CREATE, profilePath);
      }
      // Keep local cached profile if offline
    }
  }
}

async function updateProfileFieldsWithFallback(
  uid: string,
  fields: Record<string, unknown>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await withTimeout(
      updateDoc(doc(db, 'users', uid), {
        ...fields,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (fsErr) {
    if (isPermissionError(fsErr)) {
      handleFirestoreError(fsErr, OperationType.UPDATE, path);
    }
    try {
      await restCommitDocument({
        docPath: path,
        fields,
        serverTimestampFields: ['updatedAt'],
        updateMaskFields: Object.keys(fields),
      });
    } catch (restErr) {
      if (isPermissionError(restErr)) {
        handleFirestoreError(restErr, OperationType.UPDATE, path);
      }
    }
  }
}

/**
 * Complete Sign Up Flow:
 * 1) createUserWithEmailAndPassword
 * 2) Save full profile (with phone) to Firestore
 * 3) Trigger sendEmailVerification
 * 4) Trigger Phone SMS OTP via PhoneAuthProvider + RecaptchaVerifier
 */
export async function signUpWithEmailPhoneAndTriggerVerifications(params: {
  name: string;
  email: string;
  e164Phone: string;
  password: string;
}): Promise<{
  ok: boolean;
  error?: string;
  smsError?: string;
  verificationId?: string;
}> {
  const cleanName = params.name.trim().slice(0, 80);
  const cleanEmail = params.email.trim().toLowerCase().slice(0, 160);
  const cleanPhone = params.e164Phone.trim().slice(0, 20);

  try {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, params.password);

    setPendingVerificationState({
      uid: cred.user.uid,
      phone: cleanPhone,
      verificationId: null,
      smsSending: true,
      smsSentAt: null,
      emailSentAt: null,
      initialSmsError: null,
    });

    await updateProfile(cred.user, {
      displayName: cleanName.length >= 2 ? cleanName : 'عميل جوكر العاصمة',
    }).catch(() => {});

    await createProfileDocWithFallback({
      uid: cred.user.uid,
      name: cleanName.length >= 2 ? cleanName : 'عميل جوكر العاصمة',
      email: cleanEmail,
      phone: cleanPhone,
      phoneVerified: false,
    });

    let emailSentAt: number | null = null;
    try {
      await sendEmailVerification(cred.user);
      emailSentAt = Date.now();
    } catch {
      // User can tap Resend Email on the Verification Screen
    }

    setPendingVerificationState({
      uid: cred.user.uid,
      phone: cleanPhone,
      verificationId: null,
      smsSending: true,
      smsSentAt: null,
      emailSentAt,
      initialSmsError: null,
    });

    let verificationId: string | null = null;
    let smsSentAt: number | null = null;
    let initialSmsError: string | null = null;

    try {
      const anchorId = ensurePersistentRecaptchaAnchor();
      const verifier = createRecaptchaVerifier(anchorId, 'invisible');
      const phoneProvider = new PhoneAuthProvider(auth);
      verificationId = await phoneProvider.verifyPhoneNumber(cleanPhone, verifier);
      smsSentAt = Date.now();
    } catch (smsErr) {
      clearRecaptchaVerifier();
      initialSmsError = mapFirebaseAuthError(smsErr);
    }

    setPendingVerificationState({
      uid: cred.user.uid,
      phone: cleanPhone,
      verificationId,
      smsSending: false,
      smsSentAt,
      emailSentAt,
      initialSmsError,
    });

    return {
      ok: true,
      verificationId: verificationId || undefined,
      smsError: initialSmsError || undefined,
    };
  } catch (err) {
    return {
      ok: false,
      error: mapFirebaseAuthError(err),
    };
  }
}

export async function sendPhoneVerificationCode(
  e164Phone: string
): Promise<{ verificationId?: string; error?: string }> {
  try {
    const anchorId = ensurePersistentRecaptchaAnchor();
    const verifier = createRecaptchaVerifier(anchorId, 'invisible');
    const phoneProvider = new PhoneAuthProvider(auth);
    const verificationId = await phoneProvider.verifyPhoneNumber(e164Phone.trim(), verifier);
    if (auth.currentUser) {
      setPendingVerificationState({
        uid: auth.currentUser.uid,
        phone: e164Phone.trim(),
        verificationId,
        smsSentAt: Date.now(),
        emailSentAt: pendingVerificationState?.emailSentAt ?? null,
        initialSmsError: null,
      });
    }
    return { verificationId };
  } catch (err) {
    clearRecaptchaVerifier();
    return { error: mapFirebaseAuthError(err) };
  }
}

export async function verifyAndLinkPhoneCode(params: {
  verificationId: string;
  smsCode: string;
  e164Phone: string;
}): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user) {
    return { ok: false, error: 'يرجى تسجيل الدخول أولاً لإتمام التحقق من الهاتف.' };
  }

  const cleanCode = toLatinDigits(params.smsCode).replace(/\D/g, '');
  if (cleanCode.length !== 6) {
    return { ok: false, error: 'يرجى إدخال رمز التحقق المكوّن من 6 أرقام كاملاً.' };
  }

  try {
    const credential = PhoneAuthProvider.credential(params.verificationId, cleanCode);
    await linkWithCredential(user, credential);
    await user.reload();
    const resolvedPhone = auth.currentUser?.phoneNumber || params.e164Phone;

    const existing = readCachedProfile(user.uid);
    if (existing) {
      writeCachedProfile(user.uid, {
        ...existing,
        phone: resolvedPhone,
        phoneVerified: true,
      });
    }
    await updateProfileFieldsWithFallback(user.uid, {
      phone: resolvedPhone,
      phoneVerified: true,
    });
    return { ok: true };
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code)
        : '';
    if (code === 'auth/provider-already-linked' && user.phoneNumber) {
      await updateProfileFieldsWithFallback(user.uid, {
        phone: user.phoneNumber,
        phoneVerified: true,
      });
      return { ok: true };
    }
    return { ok: false, error: mapFirebaseAuthError(err) };
  }
}

export async function resendAccountEmailVerification(): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user) {
    return { ok: false, error: 'لا يوجد حساب مسجّل حالياً.' };
  }
  try {
    await sendEmailVerification(user);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: mapFirebaseAuthError(err) };
  }
}

export async function checkEmailVerificationStatus(): Promise<{
  emailVerified: boolean;
  error?: string;
}> {
  const user = auth.currentUser;
  if (!user) {
    return { emailVerified: false, error: 'انتهت الجلسة، يرجى إعادة تسجيل الدخول.' };
  }
  try {
    await user.reload();
    return { emailVerified: Boolean(auth.currentUser?.emailVerified) };
  } catch (err) {
    return { emailVerified: false, error: mapFirebaseAuthError(err) };
  }
}

export async function linkEmailAndSendVerification(params: {
  email: string;
  password: string;
}): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user) {
    return { ok: false, error: 'لا يوجد حساب مسجّل حالياً.' };
  }
  const cleanEmail = params.email.trim().toLowerCase();
  try {
    const cred = EmailAuthProvider.credential(cleanEmail, params.password);
    await linkWithCredential(user, cred);
    await sendEmailVerification(user);
    const existing = readCachedProfile(user.uid);
    if (existing) {
      writeCachedProfile(user.uid, { ...existing, email: cleanEmail });
    }
    await updateProfileFieldsWithFallback(user.uid, { email: cleanEmail });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: mapFirebaseAuthError(err) };
  }
}

export async function signInWithEmail(params: {
  email: string;
  password: string;
}): Promise<string | null> {
  try {
    await signInWithEmailAndPassword(auth, params.email.trim(), params.password);
    return null;
  } catch (err) {
    return mapFirebaseAuthError(err);
  }
}

export async function startPhoneLoginOtp(
  e164Phone: string
): Promise<{ confirmationResult?: ConfirmationResult; error?: string }> {
  try {
    const anchorId = ensurePersistentRecaptchaAnchor();
    const verifier = createRecaptchaVerifier(anchorId, 'invisible');
    const confirmationResult = await signInWithPhoneNumber(
      auth,
      e164Phone.trim(),
      verifier
    );
    return { confirmationResult };
  } catch (err) {
    clearRecaptchaVerifier();
    return { error: mapFirebaseAuthError(err) };
  }
}

export async function confirmPhoneLoginOtp(
  confirmationResult: ConfirmationResult,
  smsCode: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanCode = toLatinDigits(smsCode).replace(/\D/g, '');
  if (cleanCode.length !== 6) {
    return { ok: false, error: 'يرجى إدخال رمز التحقق المكوّن من 6 أرقام كاملاً.' };
  }
  try {
    const cred = await confirmationResult.confirm(cleanCode);
    const uid = cred.user.uid;
    const phone = cred.user.phoneNumber || '';
    const existing = await fetchUserProfile(uid);
    if (!existing) {
      await createProfileDocWithFallback({
        uid,
        name: cred.user.displayName || 'عميل جوكر العاصمة',
        email: cred.user.email || undefined,
        phone,
        phoneVerified: true,
      });
    } else if (!existing.phoneVerified && phone) {
      await updateProfileFieldsWithFallback(uid, { phone, phoneVerified: true });
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: mapFirebaseAuthError(err) };
  }
}

export async function sendPasswordResetByEmail(
  email: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    await sendPasswordResetEmail(auth, email.trim());
    return { ok: true };
  } catch (err) {
    return { ok: false, error: mapFirebaseAuthError(err) };
  }
}

export async function startPasswordResetPhoneOtp(
  e164Phone: string
): Promise<{ confirmationResult?: ConfirmationResult; error?: string }> {
  return startPhoneLoginOtp(e164Phone);
}

export async function confirmPasswordResetPhoneOtp(
  confirmationResult: ConfirmationResult,
  smsCode: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanCode = toLatinDigits(smsCode).replace(/\D/g, '');
  if (cleanCode.length !== 6) {
    return { ok: false, error: 'يرجى إدخال رمز التحقق المكوّن من 6 أرقام كاملاً.' };
  }
  try {
    await confirmationResult.confirm(cleanCode);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: mapFirebaseAuthError(err) };
  }
}

export async function completePhonePasswordReset(
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user) {
    return { ok: false, error: 'انتهت جلسة التحقق، أعد طلب رمز SMS.' };
  }
  try {
    await updatePassword(user, newPassword);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: mapFirebaseAuthError(err) };
  }
}

export async function signUpWithPhone(params: {
  name: string;
  localPhone: string;
  password: string;
}): Promise<string | null> {
  const cleanName = params.name.trim().slice(0, 80);
  try {
    const cred = await createUserWithEmailAndPassword(
      auth,
      internalEmailForPhone(params.localPhone),
      params.password
    );
    await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
    await createProfileDocWithFallback({
      uid: cred.user.uid,
      name: cleanName.length >= 2 ? cleanName : 'عميل جوكر العاصمة',
      phone: `+967${params.localPhone}`,
      phoneVerified: false,
    });
    return null;
  } catch (err) {
    return mapFirebaseAuthError(err);
  }
}

export async function signInWithPhone(params: {
  localPhone: string;
  password: string;
}): Promise<string | null> {
  try {
    await signInWithEmailAndPassword(
      auth,
      internalEmailForPhone(params.localPhone),
      params.password
    );
    return null;
  } catch (err) {
    return mapFirebaseAuthError(err);
  }
}

export async function signInWithGoogle(): Promise<string | null> {
  try {
    const provider = new GoogleAuthProvider();
    const cred = await signInWithPopup(auth, provider);
    const uid = cred.user.uid;
    const profilePath = `users/${uid}`;

    let existing: UserProfile | null = null;
    try {
      const snap = await withTimeout(getDoc(doc(db, 'users', uid)), 2800);
      existing = snap.exists() ? (snap.data() as UserProfile) : null;
    } catch (sdkErr) {
      if (isPermissionError(sdkErr)) {
        handleFirestoreError(sdkErr, OperationType.GET, profilePath);
      }
      try {
        existing = await restGetDocument<UserProfile>(profilePath);
      } catch (restErr) {
        if (isPermissionError(restErr)) {
          handleFirestoreError(restErr, OperationType.GET, profilePath);
        }
        existing = readCachedProfile(uid);
      }
    }

    if (existing) {
      writeCachedProfile(uid, existing);
    } else {
      const displayName = (cred.user.displayName || 'عميل جوكر العاصمة').trim().slice(0, 80);
      await createProfileDocWithFallback({
        uid,
        name: displayName.length >= 2 ? displayName : 'عميل جوكر العاصمة',
        email: cred.user.email || undefined,
        phone: cred.user.phoneNumber || '',
        phoneVerified: Boolean(cred.user.phoneNumber),
      });
    }
    return null;
  } catch (err) {
    return mapFirebaseAuthError(err);
  }
}

export async function logout(): Promise<void> {
  clearSensitiveSessionCaches();
  clearPendingVerificationState();
  clearRecaptchaVerifier();
  await signOut(auth);
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  if (!isValidDocumentId(uid) || auth.currentUser?.uid !== uid) {
    return null;
  }
  const path = `users/${uid}`;
  const cached = readCachedProfile(uid);

  try {
    const snap = await withTimeout(getDoc(doc(db, 'users', uid)), 2800);
    if (snap.exists()) {
      const profile = snap.data() as UserProfile;
      writeCachedProfile(uid, profile);
      return profile;
    }
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.GET, path);
    }
    // Fall through to REST API when Firestore WebChannel is offline or timed out
  }

  try {
    const restProfile = await restGetDocument<UserProfile>(path);
    if (restProfile) {
      writeCachedProfile(uid, restProfile);
      return restProfile;
    }
    return cached;
  } catch (restErr) {
    if (isPermissionError(restErr)) {
      handleFirestoreError(restErr, OperationType.GET, path);
    }
    return cached;
  }
}

export async function saveUserProfile(
  uid: string,
  payload: {
    name: string;
    localPhone?: string;
    e164Phone?: string;
    defaultAreaIndex?: number;
    defaultStreet?: string;
    defaultNeighborhood?: string;
    defaultLandmark?: string;
  }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !isValidDocumentId(uid)) {
    throw new Error('Unauthorized profile update');
  }
  const path = `users/${uid}`;
  const cleanName = payload.name.trim().slice(0, 80);
  const formattedPhone =
    payload.e164Phone && isValidE164Phone(payload.e164Phone)
      ? payload.e164Phone.trim()
      : payload.localPhone && isValidYemeniMobile(payload.localPhone)
      ? `+967${payload.localPhone}`
      : '';

  const activeZones = getActiveStorefrontConfig().zones;
  const optionalFields: Record<string, unknown> = {};
  if (
    typeof payload.defaultAreaIndex === 'number' &&
    Number.isFinite(payload.defaultAreaIndex) &&
    payload.defaultAreaIndex >= 0 &&
    payload.defaultAreaIndex <= activeZones.length - 1
  ) {
    optionalFields.defaultAreaIndex = Math.trunc(payload.defaultAreaIndex);
  }
  if (payload.defaultStreet !== undefined) {
    optionalFields.defaultStreet = payload.defaultStreet.trim().slice(0, 120);
  }
  if (payload.defaultNeighborhood !== undefined) {
    optionalFields.defaultNeighborhood = payload.defaultNeighborhood.trim().slice(0, 120);
  }
  if (payload.defaultLandmark !== undefined) {
    optionalFields.defaultLandmark = payload.defaultLandmark.trim().slice(0, 250);
  }

  const cached = readCachedProfile(uid);
  const resolvedName =
    cleanName.length >= 2 ? cleanName : cached?.name || 'عميل جوكر العاصمة';
  const resolvedPhone = formattedPhone || cached?.phone || '';

  writeCachedProfile(uid, {
    uid,
    name: resolvedName,
    phone: resolvedPhone,
    ...optionalFields,
  });

  const saveViaRest = async () => {
    const existing = await restGetDocument<UserProfile>(path);
    if (!existing) {
      await restCommitDocument({
        docPath: path,
        fields: {
          uid,
          name: resolvedName,
          phone: formattedPhone,
          ...optionalFields,
        },
        serverTimestampFields: ['createdAt', 'updatedAt'],
      });
    } else {
      const updateFields: Record<string, unknown> = {
        name: cleanName.length >= 2 ? cleanName : existing.name,
        phone: formattedPhone || existing.phone || '',
        ...optionalFields,
      };
      await restCommitDocument({
        docPath: path,
        fields: updateFields,
        serverTimestampFields: ['updatedAt'],
        updateMaskFields: Object.keys(updateFields),
      });
    }
  };

  try {
    const ref = doc(db, 'users', uid);
    const snap = await withTimeout(getDoc(ref), 2800);

    if (!snap.exists()) {
      await withTimeout(
        setDoc(ref, {
          uid,
          name: resolvedName,
          phone: formattedPhone,
          ...optionalFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await withTimeout(
        updateDoc(ref, {
          name: cleanName.length >= 2 ? cleanName : (snap.data().name as string),
          phone: formattedPhone || (snap.data().phone as string) || '',
          ...optionalFields,
          updatedAt: serverTimestamp(),
        })
      );
    }
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
    try {
      await saveViaRest();
    } catch (restErr) {
      if (isPermissionError(restErr)) {
        handleFirestoreError(restErr, OperationType.WRITE, path);
      }
      if (!isOfflineOrTimeoutError(restErr)) {
        throw restErr;
      }
    }
  }

  if (auth.currentUser && cleanName.length >= 2) {
    await updateProfile(auth.currentUser, { displayName: cleanName }).catch(() => {});
  }
}

export async function saveOrderToFirestore(
  order: Omit<OrderRecord, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  if (!auth.currentUser || auth.currentUser.uid !== order.userId || !isValidDocumentId(order.userId)) {
    throw new Error('Unauthorized order creation');
  }
  const cleanOrderNumber = order.orderNumber.trim().slice(0, 20);
  if (!/^JC-[0-9]{5,10}$/.test(cleanOrderNumber)) {
    throw new Error('Invalid order number');
  }
  const cleanPhone = order.customerPhone.trim().slice(0, 20);
  if (!isValidE164Phone(cleanPhone)) {
    throw new Error('Invalid customer phone');
  }
  if (!Number.isFinite(order.areaIndex)) {
    throw new Error('Invalid delivery zone');
  }
  const activeConfig = getActiveStorefrontConfig();
  const activePriceMap = getActivePriceMap();
  const cleanAreaIdx = Math.trunc(order.areaIndex);
  const selectedZone = activeConfig.zones[cleanAreaIdx];
  if (!Number.isInteger(cleanAreaIdx) || !selectedZone) {
    throw new Error('Invalid delivery zone');
  }

  const orderId = `${cleanOrderNumber}_${Date.now()}`.replace(/[^a-zA-Z0-9_\-]/g, '');
  if (!isValidDocumentId(orderId)) {
    throw new Error('Invalid order ID');
  }
  const path = `orders/${orderId}`;

  const cleanItems: OrderItemPayload[] = order.items
    .filter((item) => item && typeof item.name === 'string' && item.name.trim().length > 0)
    .slice(0, 60)
    .map((item) => {
      const cleanName = item.name.trim().slice(0, 120);
      const catalogPrice = activePriceMap[cleanName];
      if (catalogPrice === undefined) {
        throw new Error(`Unknown menu item: ${cleanName}`);
      }
      const safeQty = Number.isFinite(item.qty)
        ? Math.min(99, Math.max(1, Math.trunc(item.qty)))
        : 1;
      const clean: OrderItemPayload = {
        name: cleanName,
        price: catalogPrice,
        qty: safeQty,
      };
      if (item.note && item.note.trim()) {
        clean.note = item.note.trim().slice(0, 200);
      }
      return clean;
    });

  if (cleanItems.length === 0) {
    throw new Error('Order must contain at least one item');
  }

  const computedSubtotal = cleanItems.reduce((sum, item) => sum + item.price * item.qty, 0);
  if (!Number.isFinite(computedSubtotal) || computedSubtotal < 100 || computedSubtotal > 5000000) {
    throw new Error('Invalid order subtotal');
  }
  const authoritativeDeliveryFee = Math.min(200000, Math.max(0, selectedZone.fee));

  const baseFields: Record<string, unknown> = {
    orderNumber: cleanOrderNumber,
    userId: order.userId,
    customerName: order.customerName.trim().slice(0, 80),
    customerPhone: cleanPhone,
    areaName: selectedZone.name.slice(0, 80),
    areaIndex: cleanAreaIdx,
    street: order.street.trim().slice(0, 120),
    neighborhood: order.neighborhood.trim().slice(0, 120),
    landmark: order.landmark.trim().slice(0, 300),
    items: cleanItems,
    subtotal: computedSubtotal,
    deliveryFee: authoritativeDeliveryFee,
    total: computedSubtotal + authoritativeDeliveryFee,
    paymentMethod: order.paymentMethod === 'transfer' ? 'transfer' : 'cash',
    status: 'sent_to_whatsapp',
  };

  if (
    typeof order.locationLat === 'number' &&
    typeof order.locationLng === 'number' &&
    Number.isFinite(order.locationLat) &&
    Number.isFinite(order.locationLng) &&
    order.locationLat >= -90 &&
    order.locationLat <= 90 &&
    order.locationLng >= -180 &&
    order.locationLng <= 180
  ) {
    baseFields.locationLat = Number(order.locationLat.toFixed(6));
    baseFields.locationLng = Number(order.locationLng.toFixed(6));
  }
  if (order.bankAccountName?.trim()) {
    baseFields.bankAccountName = order.bankAccountName.trim().slice(0, 80);
  }
  if (order.transferRef?.trim()) {
    baseFields.transferRef = order.transferRef.trim().slice(0, 100);
  }
  if (order.orderNote?.trim()) {
    baseFields.orderNote = order.orderNote.trim().slice(0, 400);
  }

  const nowTs = makeTimestampWrapper(Date.now());
  const localOrder: OrderRecord = {
    id: orderId,
    ...(baseFields as Omit<OrderRecord, 'id' | 'createdAt' | 'updatedAt'>),
    createdAt: nowTs,
    updatedAt: nowTs,
  };
  const updatedLocalList = mergeAndSortOrders([localOrder], readCachedOrders(order.userId));
  writeCachedOrders(order.userId, updatedLocalList);
  notifyOrderSubscribers(order.userId, updatedLocalList);

  try {
    await withTimeout(
      setDoc(doc(db, 'orders', orderId), {
        ...baseFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      3800
    );
    return orderId;
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
    try {
      await restCommitDocument({
        docPath: path,
        fields: baseFields,
        serverTimestampFields: ['createdAt', 'updatedAt'],
      });
      return orderId;
    } catch (restErr) {
      if (isPermissionError(restErr)) {
        handleFirestoreError(restErr, OperationType.CREATE, path);
      }
      throw restErr;
    }
  }
}

export function subscribeToUserOrders(
  uid: string,
  onOrders: (orders: OrderRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!isValidDocumentId(uid) || auth.currentUser?.uid !== uid) {
    if (onError) {
      onError(new Error('Unauthorized order subscription'));
    }
    return () => {};
  }
  const path = 'orders';
  let active = true;

  let listeners = orderListenersByUid.get(uid);
  if (!listeners) {
    listeners = new Set();
    orderListenersByUid.set(uid, listeners);
  }
  listeners.add(onOrders);

  const initialCache = readCachedOrders(uid);
  if (initialCache.length > 0) {
    onOrders(initialCache);
  }

  // Query via HTTPS REST immediately so orders load cleanly even if WebChannel is blocked
  void restQueryOrdersByUser<OrderRecord>(uid)
    .then((restOrders) => {
      if (!active) return;
      const merged = mergeAndSortOrders(restOrders, readCachedOrders(uid));
      writeCachedOrders(uid, merged);
      onOrders(merged);
    })
    .catch((restErr) => {
      if (!active) return;
      if (isPermissionError(restErr)) {
        if (onError) onError(restErr);
        try {
          handleFirestoreError(restErr, OperationType.LIST, path);
        } catch {
          // Logged by handleFirestoreError
        }
        return;
      }
      if (initialCache.length === 0 && onError) {
        onError(restErr);
      }
    });

  const q = query(collection(db, path), where('userId', '==', uid));
  const sdkUnsub = onSnapshot(
    q,
    (snapshot) => {
      if (!active) return;
      const sdkList: OrderRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<OrderRecord, 'id'>),
      }));
      const merged = mergeAndSortOrders(sdkList, readCachedOrders(uid));
      writeCachedOrders(uid, merged);
      onOrders(merged);
    },
    (error) => {
      if (!active) return;
      if (isPermissionError(error)) {
        if (onError) onError(error);
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch {
          // Logged by handleFirestoreError
        }
      }
      // Offline/timeout errors from WebChannel are handled gracefully via REST + local cache
    }
  );

  return () => {
    active = false;
    listeners?.delete(onOrders);
    sdkUnsub();
  };
}

export async function cancelUserOrder(orderId: string): Promise<void> {
  if (!auth.currentUser || !isValidDocumentId(orderId)) {
    throw new Error('Unauthorized or invalid order cancellation');
  }
  const path = `orders/${orderId}`;
  const uid = auth.currentUser.uid;
  const updatedLocal = readCachedOrders(uid).map((o) =>
    o.id === orderId
      ? { ...o, status: 'cancelled' as const, updatedAt: makeTimestampWrapper(Date.now()) }
      : o
  );
  writeCachedOrders(uid, updatedLocal);
  notifyOrderSubscribers(uid, updatedLocal);

  try {
    await withTimeout(
      updateDoc(doc(db, 'orders', orderId), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
    try {
      await restCommitDocument({
        docPath: path,
        fields: { status: 'cancelled' },
        serverTimestampFields: ['updatedAt'],
        updateMaskFields: ['status'],
      });
    } catch (restErr) {
      if (isPermissionError(restErr)) {
        handleFirestoreError(restErr, OperationType.UPDATE, path);
      }
      if (!isOfflineOrTimeoutError(restErr)) {
        throw restErr;
      }
    }
  }
}

export const ADMIN_PRIMARY_EMAIL = 'jwkralasmt@gmail.com';

export async function signInAdminWithEmail(email: string, password: string): Promise<string | null> {
  try {
    await signInWithEmailAndPassword(auth, email.trim(), password);
    return null;
  } catch (err) {
    return mapFirebaseAuthError(err);
  }
}

export async function checkIsAdminUser(user: User | null): Promise<boolean> {
  if (!user) return false;
  if (user.email?.toLowerCase() === ADMIN_PRIMARY_EMAIL && user.emailVerified) {
    return true;
  }
  const adminPath = `admins/${user.uid}`;
  try {
    const snap = await withTimeout(getDoc(doc(db, 'admins', user.uid)), 2400);
    if (snap.exists()) return true;
  } catch {
    // Fallback to REST check
  }
  try {
    const restAdmin = await restGetDocument<Record<string, unknown>>(adminPath);
    return Boolean(restAdmin);
  } catch {
    return false;
  }
}

export async function fetchRecentOrdersForAdmin(limitCount = 50): Promise<OrderRecord[]> {
  if (!auth.currentUser) {
    throw new Error('Unauthorized admin order query');
  }
  const safeLimit = Math.min(100, Math.max(1, Math.trunc(limitCount)));
  try {
    const q = query(
      collection(db, 'orders'),
      orderBy('createdAt', 'desc'),
      limit(safeLimit)
    );
    const snap = await withTimeout(getDocs(q), 3200);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<OrderRecord, 'id'>),
    }));
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.LIST, 'orders');
    }
    try {
      return await restQueryAllOrders<OrderRecord>(safeLimit);
    } catch (restErr) {
      if (isPermissionError(restErr)) {
        handleFirestoreError(restErr, OperationType.LIST, 'orders');
      }
      throw restErr;
    }
  }
}

export async function updateOrderStatusAsAdmin(
  orderId: string,
  status: OrderRecord['status']
): Promise<void> {
  if (!auth.currentUser || !isValidDocumentId(orderId)) {
    throw new Error('Unauthorized order status update');
  }
  const path = `orders/${orderId}`;
  try {
    await withTimeout(
      updateDoc(doc(db, 'orders', orderId), {
        status,
        updatedAt: serverTimestamp(),
      }),
      3200
    );
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
    try {
      await restCommitDocument({
        docPath: path,
        fields: { status },
        serverTimestampFields: ['updatedAt'],
        updateMaskFields: ['status'],
      });
    } catch (restErr) {
      if (isPermissionError(restErr)) {
        handleFirestoreError(restErr, OperationType.UPDATE, path);
      }
      throw restErr;
    }
  }
}
