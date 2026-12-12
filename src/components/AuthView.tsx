import { useEffect, useState, type FormEvent } from 'react';
import type { ConfirmationResult } from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Phone,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useStorefront } from '../context/StorefrontContext';
import {
  COUNTRY_CODES,
  completePhonePasswordReset,
  confirmPasswordResetPhoneOtp,
  confirmPhoneLoginOtp,
  formatE164Phone,
  isValidE164Phone,
  isValidEmailAddress,
  sendPasswordResetByEmail,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmailPhoneAndTriggerVerifications,
  startPasswordResetPhoneOtp,
  startPhoneLoginOtp,
  toLatinDigits,
} from '../services/authService';
import { JokerAvatar, type JokerMood } from './JokerAvatar';
import { OtpInput } from './OtpInput';
import { SwipeableSheet } from './SwipeableSheet';

interface AuthViewProps {
  onSuccess: () => void;
  onContinueAsGuest: () => void;
  onOpenAdmin?: () => void;
  onRecoveryStateChange?: (active: boolean) => void;
}

type LoginMethod = 'email' | 'phone';
type RecoveryMethod = 'email' | 'phone';
type PhoneRecoveryStep = 'request' | 'verify' | 'new_password' | 'done';

const RESEND_COOLDOWN_SEC = 60;

export function AuthView({
  onSuccess,
  onContinueAsGuest,
  onOpenAdmin,
  onRecoveryStateChange,
}: AuthViewProps) {
  const { settings } = useStorefront();

  // Primary mode: Login vs Sign Up
  const [isSignup, setIsSignup] = useState(false);
  const [loginMethod, setLoginMethod] = useState<LoginMethod>('email');

  // Shared / Sign Up / Email Login fields
  const [name, setName] = useState('');
  const [dialCode, setDialCode] = useState('+967');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [obscure, setObscure] = useState(true);

  // Phone SMS Login state
  const [phoneLoginConfirm, setPhoneLoginConfirm] =
    useState<ConfirmationResult | null>(null);
  const [phoneLoginOtp, setPhoneLoginOtp] = useState('');
  const [phoneLoginCooldown, setPhoneLoginCooldown] = useState(0);
  const [phoneLoginNotice, setPhoneLoginNotice] = useState<string | null>(null);

  // Submission & Errors
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Forgot Password Sheet state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [recoveryMethod, setRecoveryMethod] = useState<RecoveryMethod>('email');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryEmailCooldown, setRecoveryEmailCooldown] = useState(0);
  const [recoveryEmailSent, setRecoveryEmailSent] = useState(false);

  const [recoveryDialCode, setRecoveryDialCode] = useState('+967');
  const [recoveryPhone, setRecoveryPhone] = useState('');
  const [recoveryStep, setRecoveryStep] = useState<PhoneRecoveryStep>('request');
  const [recoveryConfirm, setRecoveryConfirm] =
    useState<ConfirmationResult | null>(null);
  const [recoveryOtp, setRecoveryOtp] = useState('');
  const [recoveryCooldown, setRecoveryCooldown] = useState(0);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);

  // Joker animation state
  const [focusedField, setFocusedField] = useState<
    'none' | 'name' | 'phone' | 'email' | 'pass'
  >('none');
  const [mood, setMood] = useState<JokerMood>('neutral');
  const [fxKey, setFxKey] = useState(0);

  const lookX = (() => {
    if (focusedField === 'phone') {
      const p = Math.min(1, Math.max(0, phone.length / 9));
      return -1 + 2 * p;
    }
    if (focusedField === 'email') {
      const p = Math.min(1, Math.max(0, email.length / 22));
      return -1 + 2 * p;
    }
    if (focusedField === 'name') {
      const p = Math.min(1, Math.max(0, name.length / 18));
      return 1 - 2 * p;
    }
    return 0;
  })();

  const handsUp = focusedField === 'pass' && obscure;

  const triggerReaction = (nextMood: JokerMood) => {
    setMood(nextMood);
    setFxKey((k) => k + 1);
    window.setTimeout(() => setMood('neutral'), 1700);
  };

  // Independent 60-second countdown timers
  useEffect(() => {
    if (phoneLoginCooldown <= 0) return;
    const t = window.setInterval(() => {
      setPhoneLoginCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [phoneLoginCooldown]);

  useEffect(() => {
    if (recoveryEmailCooldown <= 0) return;
    const t = window.setInterval(() => {
      setRecoveryEmailCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [recoveryEmailCooldown]);

  useEffect(() => {
    if (recoveryCooldown <= 0) return;
    const t = window.setInterval(() => {
      setRecoveryCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [recoveryCooldown]);

  const switchMode = (signup: boolean) => {
    if (isSignup === signup) return;
    setIsSignup(signup);
    setError(null);
    setFieldErrors({});
    setFocusedField('none');
    setPhoneLoginConfirm(null);
    setPhoneLoginOtp('');
    setPhoneLoginNotice(null);
  };

  const switchLoginMethod = (method: LoginMethod) => {
    if (loginMethod === method) return;
    setLoginMethod(method);
    setError(null);
    setFieldErrors({});
    setFocusedField('none');
    setPhoneLoginConfirm(null);
    setPhoneLoginOtp('');
    setPhoneLoginNotice(null);
  };

  // Sign Up & Email Login submission
  const handleEmailOrSignupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const nextErrors: Record<string, string> = {};

    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const e164Phone = formatE164Phone(dialCode, phone);

    if (isSignup) {
      if (cleanName.length < 3) {
        nextErrors.name = 'أدخل اسمك الكامل (3 أحرف على الأقل)';
      }
      if (!phone.trim()) {
        nextErrors.phone = 'أدخل رقم هاتفك';
      } else if (!isValidE164Phone(e164Phone)) {
        nextErrors.phone = 'رقم الهاتف غير صحيح، تأكد من رمز الدولة والأرقام';
      }
    }

    if (!cleanEmail) {
      nextErrors.email = 'أدخل البريد الإلكتروني';
    } else if (!isValidEmailAddress(cleanEmail)) {
      nextErrors.email = 'صيغة البريد الإلكتروني غير صحيحة';
    }

    if (!password) {
      nextErrors.password = 'أدخل كلمة المرور';
    } else if (isSignup && password.length < 6) {
      nextErrors.password = 'كلمة المرور 6 أحرف أو أرقام على الأقل';
    }

    if (isSignup && confirmPassword !== password) {
      nextErrors.confirm = 'كلمتا المرور غير متطابقتين';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      triggerReaction('sad');
      return;
    }

    setFieldErrors({});
    setFocusedField('none');
    setBusy(true);

    if (isSignup) {
      const res = await signUpWithEmailPhoneAndTriggerVerifications({
        name: cleanName,
        email: cleanEmail,
        e164Phone,
        password,
      });
      setBusy(false);

      if (!res.ok) {
        setError(res.error || 'تعذّر إنشاء الحساب، حاول مجدداً.');
        triggerReaction('sad');
        return;
      }

      triggerReaction('happy');
      window.setTimeout(() => onSuccess(), 320);
      return;
    }

    const err = await signInWithEmail({ email: cleanEmail, password });
    setBusy(false);

    if (err) {
      setError(err);
      triggerReaction('sad');
    } else {
      triggerReaction('happy');
      window.setTimeout(() => onSuccess(), 320);
    }
  };

  // Phone SMS Login: Step 1 -> Send OTP
  const handleSendPhoneLoginOtp = async () => {
    setError(null);
    setPhoneLoginNotice(null);
    const e164Phone = formatE164Phone(dialCode, phone);
    if (!phone.trim() || !isValidE164Phone(e164Phone)) {
      setFieldErrors({ phone: 'أدخل رقم هاتف صحيحاً مع رمز الدولة' });
      triggerReaction('sad');
      return;
    }

    setFieldErrors({});
    setFocusedField('none');
    setBusy(true);
    const res = await startPhoneLoginOtp(e164Phone);
    setBusy(false);

    if (res.error || !res.confirmationResult) {
      setError(res.error || 'تعذّر إرسال رمز التحقق عبر SMS.');
      triggerReaction('sad');
      return;
    }

    setPhoneLoginConfirm(res.confirmationResult);
    setPhoneLoginCooldown(RESEND_COOLDOWN_SEC);
    setPhoneLoginNotice(`تم إرسال رمز التحقق إلى ${e164Phone}`);
    triggerReaction('happy');
  };

  // Phone SMS Login: Step 2 -> Confirm 6-digit OTP
  const handleConfirmPhoneLoginOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!phoneLoginConfirm) {
      await handleSendPhoneLoginOtp();
      return;
    }

    const cleanCode = toLatinDigits(phoneLoginOtp).replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      setError('يرجى إدخال رمز التحقق المكوّن من 6 أرقام كاملاً.');
      triggerReaction('sad');
      return;
    }

    setBusy(true);
    const res = await confirmPhoneLoginOtp(phoneLoginConfirm, cleanCode);
    setBusy(false);

    if (!res.ok) {
      setError(res.error || 'رمز التحقق غير صحيح.');
      triggerReaction('sad');
      return;
    }

    triggerReaction('happy');
    window.setTimeout(() => onSuccess(), 320);
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setGoogleBusy(true);
    const err = await signInWithGoogle();
    setGoogleBusy(false);
    if (err) {
      setError(err);
      triggerReaction('sad');
    } else {
      triggerReaction('happy');
      window.setTimeout(() => onSuccess(), 320);
    }
  };

  // Forgot Password Sheet handlers
  const openForgotSheet = () => {
    setRecoveryMethod(loginMethod === 'phone' ? 'phone' : 'email');
    setRecoveryEmail(email.trim());
    setRecoveryDialCode(dialCode);
    setRecoveryPhone(phone);
    setRecoveryEmailSent(false);
    setRecoveryStep('request');
    setRecoveryConfirm(null);
    setRecoveryOtp('');
    setNewPassword('');
    setConfirmNewPassword('');
    setRecoveryError(null);
    setRecoveryNotice(null);
    setForgotOpen(true);
  };

  const closeForgotSheet = () => {
    setForgotOpen(false);
    onRecoveryStateChange?.(false);
  };

  const handleRecoveryEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setRecoveryError(null);
    setRecoveryNotice(null);

    const targetEmail = recoveryEmail.trim();
    if (!isValidEmailAddress(targetEmail)) {
      setRecoveryError('أدخل بريداً إلكترونياً صحيحاً.');
      return;
    }

    setRecoveryBusy(true);
    const res = await sendPasswordResetByEmail(targetEmail);
    setRecoveryBusy(false);

    if (!res.ok) {
      setRecoveryError(res.error || 'تعذّر إرسال رابط إعادة التعيين.');
      return;
    }

    setRecoveryEmailSent(true);
    setRecoveryEmailCooldown(RESEND_COOLDOWN_SEC);
    setRecoveryNotice(
      `تم إرسال رابط إعادة تعيين كلمة المرور إلى ${targetEmail}. تفقد بريدك الإلكتروني (والرسائل غير المرغوب فيها).`
    );
  };

  const handleSendRecoverySms = async () => {
    setRecoveryError(null);
    setRecoveryNotice(null);
    const e164 = formatE164Phone(recoveryDialCode, recoveryPhone);
    if (!recoveryPhone.trim() || !isValidE164Phone(e164)) {
      setRecoveryError('أدخل رقم هاتف صحيحاً مع رمز الدولة.');
      return;
    }

    setRecoveryBusy(true);
    const res = await startPasswordResetPhoneOtp(e164);
    setRecoveryBusy(false);

    if (res.error || !res.confirmationResult) {
      setRecoveryError(res.error || 'تعذّر إرسال رمز التحقق عبر SMS.');
      return;
    }

    setRecoveryConfirm(res.confirmationResult);
    setRecoveryCooldown(RESEND_COOLDOWN_SEC);
    setRecoveryStep('verify');
    setRecoveryNotice(`تم إرسال رمز استعادة المكوّن من 6 أرقام إلى ${e164}`);
  };

  const handleVerifyRecoverySms = async (e: FormEvent) => {
    e.preventDefault();
    setRecoveryError(null);
    if (!recoveryConfirm) {
      setRecoveryError('اطلب رمز التحقق أولاً.');
      return;
    }
    const cleanCode = toLatinDigits(recoveryOtp).replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      setRecoveryError('أدخل جميع الأرقام الستة لرمز التحقق.');
      return;
    }

    // Lock App view inside AuthView before confirmation signs the user in
    onRecoveryStateChange?.(true);
    setRecoveryBusy(true);
    const res = await confirmPasswordResetPhoneOtp(recoveryConfirm, cleanCode);
    setRecoveryBusy(false);

    if (!res.ok) {
      onRecoveryStateChange?.(false);
      setRecoveryError(res.error || 'رمز التحقق غير صحيح.');
      return;
    }

    setRecoveryNotice('تم التحقق من رقم هاتفك بنجاح. عيّن كلمة المرور الجديدة الآن.');
    setRecoveryStep('new_password');
  };

  const handleSaveNewPassword = async (e: FormEvent) => {
    e.preventDefault();
    setRecoveryError(null);

    if (newPassword.length < 6) {
      setRecoveryError('كلمة المرور الجديدة يجب أن تكون 6 أحرف أو أرقام على الأقل.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setRecoveryError('كلمتا المرور غير متطابقتين.');
      return;
    }

    setRecoveryBusy(true);
    const res = await completePhonePasswordReset(newPassword);
    setRecoveryBusy(false);

    if (!res.ok) {
      setRecoveryError(res.error || 'تعذّر تحديث كلمة المرور.');
      return;
    }

    setRecoveryStep('done');
    setRecoveryNotice('تم تحديث كلمة المرور بنجاح.');
    triggerReaction('happy');
    window.setTimeout(() => {
      setForgotOpen(false);
      onRecoveryStateChange?.(false);
      onSuccess();
    }, 900);
  };

  const renderPhoneInputWithCountry = (opts: {
    dialValue: string;
    onDialChange: (val: string) => void;
    phoneValue: string;
    onPhoneChange: (val: string) => void;
    disabled?: boolean;
    hasError?: boolean;
    onFocus?: () => void;
    onBlur?: () => void;
  }) => (
    <div dir="ltr" className="grid grid-cols-[124px_1fr] gap-2">
      <select
        aria-label="رمز الدولة"
        value={opts.dialValue}
        disabled={opts.disabled}
        onChange={(e) => opts.onDialChange(e.target.value)}
        className="px-2.5 py-3 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-xs font-bold text-[#1C1C1E] dark:text-[#F5F3EF] border border-transparent focus:outline-none focus:border-[#F39200]"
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
          value={opts.phoneValue}
          disabled={opts.disabled}
          onFocus={opts.onFocus}
          onBlur={opts.onBlur}
          onChange={(e) =>
            opts.onPhoneChange(
              toLatinDigits(e.target.value).replace(/[^\d]/g, '').slice(0, 15)
            )
          }
          placeholder="7X XXX XXXX"
          autoComplete="tel-national"
          className={`w-full pl-9 pr-3.5 py-3 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm font-mono-num text-[#1C1C1E] dark:text-[#F5F3EF] border transition-colors focus:outline-none focus:border-[#F39200] ${
            opts.hasError ? 'border-[#E31E24]' : 'border-transparent'
          }`}
        />
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh flex items-center justify-center bg-[#FAF9F6] dark:bg-[#141416] pl-[calc(1rem+var(--safe-left))] pr-[calc(1rem+var(--safe-right))] pt-[calc(2rem+var(--safe-top))] pb-[calc(2rem+var(--safe-bottom))]">
      <div className="w-full max-w-[440px] bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-3xl p-6 sm:p-8 shadow-sm">
        {/* Interactive Joker Character */}
        <JokerAvatar
          lookX={lookX}
          handsUp={handsUp}
          mood={mood}
          fxKey={fxKey}
          height={150}
        />

        <div className="text-center mt-1 mb-5">
          <h1 className="text-2xl font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
            {settings.restaurantName}
          </h1>
          <p className="text-sm text-[#6E6D68] dark:text-[#A1A1AA] mt-1">
            {isSignup
              ? 'أنشئ حسابك مع التحقق المزدوج لحماية طلباتك'
              : 'سجّل دخولك لتطلب وجبتك بسرعة'}
          </p>
          <p className="text-xs text-[#8E8C86] dark:text-[#71717A] mt-0.5">
            {settings.restaurantSubtitle}
          </p>
        </div>

        {/* Mode Segmented Tabs */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#F3F1EC] dark:bg-[#27272B] rounded-2xl mb-4">
          <button
            type="button"
            onClick={() => switchMode(false)}
            className={`py-2.5 rounded-xl text-sm font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
              !isSignup
                ? 'bg-[#E31E24] text-white shadow-xs'
                : 'text-[#1C1C1E] dark:text-[#E4E4E7] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            تسجيل الدخول
          </button>
          <button
            type="button"
            onClick={() => switchMode(true)}
            className={`py-2.5 rounded-xl text-sm font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
              isSignup
                ? 'bg-[#E31E24] text-white shadow-xs'
                : 'text-[#1C1C1E] dark:text-[#E4E4E7] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            حساب جديد
          </button>
        </div>

        {/* Login Method Selector (Email vs Phone OTP) */}
        {!isSignup && (
          <div className="grid grid-cols-2 gap-2 mb-4">
            <button
              type="button"
              onClick={() => switchLoginMethod('email')}
              className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                loginMethod === 'email'
                  ? 'border-[#E31E24] bg-[#FFF6D9] dark:bg-[#2A2418] text-[#E31E24]'
                  : 'border-[#E8E5DF] dark:border-[#2E2E34] text-[#6E6D68] dark:text-[#A1A1AA]'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>البريد الإلكتروني</span>
            </button>
            <button
              type="button"
              onClick={() => switchLoginMethod('phone')}
              className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                loginMethod === 'phone'
                  ? 'border-[#E31E24] bg-[#FFF6D9] dark:bg-[#2A2418] text-[#E31E24]'
                  : 'border-[#E8E5DF] dark:border-[#2E2E34] text-[#6E6D68] dark:text-[#A1A1AA]'
              }`}
            >
              <Phone className="w-3.5 h-3.5" />
              <span>رقم الهاتف (SMS)</span>
            </button>
          </div>
        )}

        {/* Phone OTP Login Form */}
        {!isSignup && loginMethod === 'phone' ? (
          <form onSubmit={handleConfirmPhoneLoginOtp} className="space-y-3.5" noValidate>
            <div>
              <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                رقم الهاتف
              </label>
              {renderPhoneInputWithCountry({
                dialValue: dialCode,
                onDialChange: setDialCode,
                phoneValue: phone,
                onPhoneChange: setPhone,
                disabled: busy || Boolean(phoneLoginConfirm),
                hasError: Boolean(fieldErrors.phone),
                onFocus: () => setFocusedField('phone'),
                onBlur: () => setFocusedField('none'),
              })}
              {fieldErrors.phone && (
                <p className="text-xs text-[#E31E24] font-semibold mt-1">
                  {fieldErrors.phone}
                </p>
              )}
            </div>

            {phoneLoginConfirm && (
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA]">
                    رمز التحقق (6 أرقام)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setPhoneLoginConfirm(null);
                      setPhoneLoginOtp('');
                      setPhoneLoginNotice(null);
                      setError(null);
                    }}
                    className="text-[11px] font-bold text-[#E31E24] cursor-pointer"
                  >
                    تغيير الرقم
                  </button>
                </div>
                <OtpInput
                  value={phoneLoginOtp}
                  onChange={setPhoneLoginOtp}
                  disabled={busy}
                  hasError={Boolean(error)}
                  label="رمز الدخول عبر SMS"
                />
              </div>
            )}

            {phoneLoginNotice && (
              <p className="text-xs font-bold text-[#6F9610] dark:text-[#95C11F]">
                {phoneLoginNotice}
              </p>
            )}

            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[#E31E24]/10 border border-[#E31E24]/30 text-xs font-bold text-[#E31E24] leading-relaxed"
              >
                {error}
              </div>
            )}

            {!phoneLoginConfirm ? (
              <button
                type="button"
                onClick={() => void handleSendPhoneLoginOtp()}
                disabled={busy || googleBusy}
                className="w-full py-3.5 rounded-xl bg-[#E31E24] hover:bg-[#C8191F] disabled:opacity-60 text-white font-extrabold text-sm transition-colors cursor-pointer"
              >
                {busy ? 'جاري إرسال الرمز...' : 'إرسال رمز التحقق عبر SMS'}
              </button>
            ) : (
              <div className="space-y-2">
                <button
                  type="submit"
                  disabled={busy || googleBusy || phoneLoginOtp.length !== 6}
                  className="w-full py-3.5 rounded-xl bg-[#E31E24] hover:bg-[#C8191F] disabled:opacity-60 text-white font-extrabold text-sm transition-colors cursor-pointer"
                >
                  {busy ? 'جاري تسجيل الدخول...' : 'تأكيد رمز الدخول'}
                </button>
                <button
                  type="button"
                  disabled={busy || phoneLoginCooldown > 0}
                  onClick={() => void handleSendPhoneLoginOtp()}
                  className="w-full py-2.5 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] hover:border-[#E31E24] disabled:opacity-50 cursor-pointer font-mono-num"
                >
                  {phoneLoginCooldown > 0
                    ? `إعادة إرسال الرمز بعد ${phoneLoginCooldown} ثانية`
                    : 'إعادة إرسال رمز التحقق'}
                </button>
              </div>
            )}
          </form>
        ) : (
          /* Sign Up Form OR Email & Password Login Form */
          <form onSubmit={handleEmailOrSignupSubmit} className="space-y-3.5" noValidate>
            {isSignup && (
              <>
                {/* Full Name */}
                <div>
                  <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                    الاسم الكامل
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-[#8E8C86] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={name}
                      onFocus={() => setFocusedField('name')}
                      onBlur={() => setFocusedField('none')}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="الاسم الثلاثي"
                      autoComplete="name"
                      className={`w-full pr-10 pl-3.5 py-3 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm text-[#1C1C1E] dark:text-[#F5F3EF] border transition-colors focus:outline-none focus:border-[#F39200] ${
                        fieldErrors.name ? 'border-[#E31E24]' : 'border-transparent'
                      }`}
                    />
                  </div>
                  {fieldErrors.name && (
                    <p className="text-xs text-[#E31E24] font-semibold mt-1">
                      {fieldErrors.name}
                    </p>
                  )}
                </div>

                {/* Phone Number with Country Code Selector */}
                <div>
                  <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                    رقم الهاتف (لتلقي رمز التحقق SMS)
                  </label>
                  {renderPhoneInputWithCountry({
                    dialValue: dialCode,
                    onDialChange: setDialCode,
                    phoneValue: phone,
                    onPhoneChange: setPhone,
                    disabled: busy,
                    hasError: Boolean(fieldErrors.phone),
                    onFocus: () => setFocusedField('phone'),
                    onBlur: () => setFocusedField('none'),
                  })}
                  {fieldErrors.phone && (
                    <p className="text-xs text-[#E31E24] font-semibold mt-1">
                      {fieldErrors.phone}
                    </p>
                  )}
                </div>
              </>
            )}

            {/* Email Address */}
            <div>
              <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                البريد الإلكتروني
              </label>
              <div dir="ltr" className="relative flex items-center">
                <Mail className="w-4 h-4 text-[#8E8C86] absolute left-3.5 pointer-events-none" />
                <input
                  type="email"
                  value={email}
                  onFocus={() => setFocusedField('email')}
                  onBlur={() => setFocusedField('none')}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  autoComplete="email"
                  className={`w-full pl-10 pr-3.5 py-3 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm font-mono-num text-[#1C1C1E] dark:text-[#F5F3EF] border transition-colors focus:outline-none focus:border-[#F39200] ${
                    fieldErrors.email ? 'border-[#E31E24]' : 'border-transparent'
                  }`}
                />
              </div>
              {fieldErrors.email && (
                <p className="text-xs text-[#E31E24] font-semibold mt-1">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            {/* Password */}
            <div>
              <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                كلمة المرور
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8E8C86] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={obscure ? 'password' : 'text'}
                  value={password}
                  onFocus={() => setFocusedField('pass')}
                  onBlur={() => setFocusedField('none')}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                  className={`w-full pr-10 pl-11 py-3 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm text-[#1C1C1E] dark:text-[#F5F3EF] border transition-colors focus:outline-none focus:border-[#F39200] ${
                    fieldErrors.password ? 'border-[#E31E24]' : 'border-transparent'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setObscure((v) => !v)}
                  aria-label={obscure ? 'إظهار كلمة المرور' : 'إخفاء كلمة المرور'}
                  className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-lg text-[#6E6D68] dark:text-[#A1A1AA] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                >
                  {obscure ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="text-xs text-[#E31E24] font-semibold mt-1">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            {isSignup && (
              <div>
                <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                  تأكيد كلمة المرور
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#8E8C86] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={obscure ? 'password' : 'text'}
                    value={confirmPassword}
                    onFocus={() => setFocusedField('pass')}
                    onBlur={() => setFocusedField('none')}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    className={`w-full pr-10 pl-3.5 py-3 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm text-[#1C1C1E] dark:text-[#F5F3EF] border transition-colors focus:outline-none focus:border-[#F39200] ${
                      fieldErrors.confirm ? 'border-[#E31E24]' : 'border-transparent'
                    }`}
                  />
                </div>
                {fieldErrors.confirm && (
                  <p className="text-xs text-[#E31E24] font-semibold mt-1">
                    {fieldErrors.confirm}
                  </p>
                )}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[#E31E24]/10 border border-[#E31E24]/30 text-xs font-bold text-[#E31E24] leading-relaxed"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy || googleBusy}
              className="w-full py-3.5 rounded-xl bg-[#E31E24] hover:bg-[#C8191F] disabled:opacity-60 text-white font-extrabold text-sm transition-colors cursor-pointer"
            >
              {busy
                ? isSignup
                  ? 'جاري إنشاء الحساب وإرسال رموز التأكيد...'
                  : 'جاري تسجيل الدخول...'
                : isSignup
                ? 'إنشاء الحساب'
                : 'تسجيل الدخول'}
            </button>
          </form>
        )}

        {!isSignup && (
          <div className="text-center mt-2.5">
            <button
              type="button"
              onClick={openForgotSheet}
              className="text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] hover:text-[#E31E24] py-1.5 px-3 cursor-pointer"
            >
              نسيت كلمة المرور؟
            </button>
          </div>
        )}

        <div className="relative my-4 flex items-center justify-center">
          <div className="border-t border-[#E8E5DF] dark:border-[#2E2E34] w-full" />
          <span className="bg-white dark:bg-[#1D1D20] px-3 text-xs text-[#8E8C86] shrink-0">
            أو المتابعة عبر
          </span>
          <div className="border-t border-[#E8E5DF] dark:border-[#2E2E34] w-full" />
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={busy || googleBusy}
            className="w-full py-3 px-4 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] bg-[#FAF9F6] dark:bg-[#27272B] hover:bg-[#F1EFEA] dark:hover:bg-[#313137] text-sm font-bold text-[#1C1C1E] dark:text-[#F5F3EF] flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 5c1.6 0 3 .6 4.1 1.7l3.1-3.1C17.3 1.8 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"
              />
              <path
                fill="#4285F4"
                d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"
              />
              <path
                fill="#FBBC05"
                d="M5.3 14.8c-.2-.8-.4-1.6-.4-2.5s.1-1.7.4-2.5L1.6 7C.6 9 0 10.6 0 12.3s.6 3.4 1.6 5.3l3.7-2.8z"
              />
              <path
                fill="#34A853"
                d="M12 23.6c3.2 0 6-1.1 8-2.9l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 20.9 7.4 23.6 12 23.6z"
              />
            </svg>
            <span>{googleBusy ? 'جاري الاتصال بـ Google...' : 'المتابعة بحساب Google'}</span>
          </button>

          <button
            type="button"
            onClick={onContinueAsGuest}
            className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] hover:text-[#1C1C1E] dark:hover:text-white hover:bg-[#F3F1EC] dark:hover:bg-[#27272B] transition-colors cursor-pointer"
          >
            تصفح القائمة والطلب مباشرة كضيف
          </button>

          {onOpenAdmin && (
            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={onOpenAdmin}
                className="text-[11px] font-bold text-[#8E8C86] hover:text-[#E31E24] transition-colors cursor-pointer py-1 px-2"
              >
                دخول لوحة الإدارة
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Forgot Password & Recovery Swipeable Sheet */}
      <SwipeableSheet
        open={forgotOpen}
        onClose={closeForgotSheet}
        ariaLabel="استعادة كلمة المرور"
        backId="forgot-password-sheet"
        backPriority={25}
        maxWidthClass="sm:max-w-md"
        header={
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#E31E24]" />
              <h3 className="text-lg font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
                استعادة كلمة المرور
              </h3>
            </div>
            <button
              type="button"
              onClick={closeForgotSheet}
              aria-label="إغلاق"
              className="w-10 h-10 rounded-full bg-[#F3F1EC] dark:bg-[#27272B] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          {recoveryStep !== 'new_password' && recoveryStep !== 'done' && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#F3F1EC] dark:bg-[#27272B] rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setRecoveryMethod('email');
                  setRecoveryError(null);
                  setRecoveryNotice(null);
                }}
                className={`py-2 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                  recoveryMethod === 'email'
                    ? 'bg-white dark:bg-[#1D1D20] text-[#E31E24] shadow-2xs'
                    : 'text-[#6E6D68] dark:text-[#A1A1AA]'
                }`}
              >
                عبر البريد الإلكتروني
              </button>
              <button
                type="button"
                onClick={() => {
                  setRecoveryMethod('phone');
                  setRecoveryError(null);
                  setRecoveryNotice(null);
                }}
                className={`py-2 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                  recoveryMethod === 'phone'
                    ? 'bg-white dark:bg-[#1D1D20] text-[#E31E24] shadow-2xs'
                    : 'text-[#6E6D68] dark:text-[#A1A1AA]'
                }`}
              >
                عبر رقم الهاتف (SMS)
              </button>
            </div>
          )}

          {/* Email Password Reset */}
          {recoveryMethod === 'email' ? (
            <form onSubmit={handleRecoveryEmailSubmit} className="space-y-3.5" noValidate>
              <p className="text-xs sm:text-sm text-[#6E6D68] dark:text-[#A1A1AA] leading-relaxed">
                أدخل بريدك الإلكتروني المسجّل وسنرسل لك رابطاً آمناً لإنشاء كلمة مرور جديدة.
              </p>

              <div dir="ltr" className="relative flex items-center">
                <Mail className="w-4 h-4 text-[#8E8C86] absolute left-3.5 pointer-events-none" />
                <input
                  type="email"
                  value={recoveryEmail}
                  onChange={(e) => setRecoveryEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full pl-10 pr-3.5 py-3 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm font-mono-num border border-transparent focus:outline-none focus:border-[#F39200]"
                />
              </div>

              {recoveryNotice && (
                <div className="p-3 rounded-xl bg-[#95C11F]/15 border border-[#95C11F]/40 text-xs font-bold text-[#4D6B06] dark:text-[#A3E635] leading-relaxed">
                  {recoveryNotice}
                </div>
              )}

              {recoveryError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-[#E31E24]/10 border border-[#E31E24]/30 text-xs font-bold text-[#E31E24]"
                >
                  {recoveryError}
                </div>
              )}

              <button
                type="submit"
                disabled={recoveryBusy || recoveryEmailCooldown > 0}
                className="w-full min-h-[46px] py-3 px-4 rounded-xl bg-[#E31E24] hover:bg-[#C8191F] disabled:opacity-50 text-white font-extrabold text-sm transition-colors cursor-pointer font-mono-num"
              >
                {recoveryBusy
                  ? 'جاري الإرسال...'
                  : recoveryEmailCooldown > 0
                  ? `إعادة إرسال الرابط (${recoveryEmailCooldown}ث)`
                  : recoveryEmailSent
                  ? 'إعادة إرسال رابط إعادة التعيين'
                  : 'إرسال رابط إعادة التعيين'}
              </button>
            </form>
          ) : (
            /* Phone SMS OTP Recovery -> Create New Password */
            <div className="space-y-3.5">
              {recoveryStep === 'request' && (
                <>
                  <p className="text-xs sm:text-sm text-[#6E6D68] dark:text-[#A1A1AA] leading-relaxed">
                    أدخل رقم هاتفك المرتبط بحسابك وسنرسل رمز تحقق مكوّناً من 6 أرقام عبر SMS لتعيين كلمة مرور جديدة.
                  </p>
                  {renderPhoneInputWithCountry({
                    dialValue: recoveryDialCode,
                    onDialChange: setRecoveryDialCode,
                    phoneValue: recoveryPhone,
                    onPhoneChange: setRecoveryPhone,
                    disabled: recoveryBusy,
                    hasError: Boolean(recoveryError),
                  })}

                  {recoveryError && (
                    <div
                      role="alert"
                      className="p-3 rounded-xl bg-[#E31E24]/10 border border-[#E31E24]/30 text-xs font-bold text-[#E31E24]"
                    >
                      {recoveryError}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={recoveryBusy}
                    onClick={() => void handleSendRecoverySms()}
                    className="w-full min-h-[46px] py-3 px-4 rounded-xl bg-[#E31E24] hover:bg-[#C8191F] disabled:opacity-60 text-white font-extrabold text-sm cursor-pointer"
                  >
                    {recoveryBusy ? 'جاري إرسال الرمز...' : 'إرسال رمز الاستعادة عبر SMS'}
                  </button>
                </>
              )}

              {recoveryStep === 'verify' && (
                <form onSubmit={handleVerifyRecoverySms} className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA]">
                      أدخل الرمز المكوّن من 6 أرقام:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setRecoveryStep('request');
                        setRecoveryOtp('');
                        setRecoveryError(null);
                      }}
                      className="text-xs font-bold text-[#E31E24] flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      <span>تعديل الرقم</span>
                    </button>
                  </div>

                  <OtpInput
                    value={recoveryOtp}
                    onChange={setRecoveryOtp}
                    disabled={recoveryBusy}
                    hasError={Boolean(recoveryError)}
                    label="رمز استعادة الحساب"
                  />

                  {recoveryNotice && (
                    <p className="text-xs font-bold text-[#6F9610] dark:text-[#95C11F]">
                      {recoveryNotice}
                    </p>
                  )}

                  {recoveryError && (
                    <p role="alert" className="text-xs font-bold text-[#E31E24]">
                      {recoveryError}
                    </p>
                  )}

                  <div className="space-y-2">
                    <button
                      type="submit"
                      disabled={recoveryBusy || recoveryOtp.length !== 6}
                      className="w-full min-h-[46px] py-3 px-4 rounded-xl bg-[#E31E24] hover:bg-[#C8191F] disabled:opacity-60 text-white font-extrabold text-sm cursor-pointer"
                    >
                      {recoveryBusy ? 'جاري التحقق...' : 'التحقق من الرمز'}
                    </button>
                    <button
                      type="button"
                      disabled={recoveryBusy || recoveryCooldown > 0}
                      onClick={() => void handleSendRecoverySms()}
                      className="w-full min-h-[42px] py-2.5 px-4 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] disabled:opacity-50 cursor-pointer font-mono-num"
                    >
                      {recoveryCooldown > 0
                        ? `إعادة إرسال الرمز (${recoveryCooldown}ث)`
                        : 'إعادة إرسال رمز SMS'}
                    </button>
                  </div>
                </form>
              )}

              {recoveryStep === 'new_password' && (
                <form onSubmit={handleSaveNewPassword} className="space-y-3.5">
                  <div className="p-3 rounded-xl bg-[#95C11F]/15 border border-[#95C11F]/40 text-xs font-bold text-[#4D6B06] dark:text-[#A3E635]">
                    {recoveryNotice}
                  </div>
                  <h4 className="text-base font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
                    إنشاء كلمة مرور جديدة
                  </h4>

                  <div>
                    <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                      كلمة المرور الجديدة
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#8E8C86] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="6 أحرف أو أرقام على الأقل"
                        autoComplete="new-password"
                        className="w-full pr-10 pl-3.5 py-3 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm border border-transparent focus:outline-none focus:border-[#F39200]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1">
                      تأكيد كلمة المرور الجديدة
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#8E8C86] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="password"
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder="أعد إدخال كلمة المرور"
                        autoComplete="new-password"
                        className="w-full pr-10 pl-3.5 py-3 rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-sm border border-transparent focus:outline-none focus:border-[#F39200]"
                      />
                    </div>
                  </div>

                  {recoveryError && (
                    <p role="alert" className="text-xs font-bold text-[#E31E24]">
                      {recoveryError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={recoveryBusy}
                    className="w-full min-h-[46px] py-3 px-4 rounded-xl bg-[#95C11F] hover:bg-[#84AD18] disabled:opacity-60 text-[#1C1C1E] font-extrabold text-sm cursor-pointer"
                  >
                    {recoveryBusy ? 'جاري الحفظ...' : 'حفظ كلمة المرور الجديدة'}
                  </button>
                </form>
              )}

              {recoveryStep === 'done' && (
                <div className="py-5 text-center space-y-2.5">
                  <div className="w-12 h-12 rounded-full bg-[#95C11F]/20 text-[#6F9610] dark:text-[#95C11F] flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
                    تم تحديث كلمة المرور بنجاح!
                  </p>
                  <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA]">
                    جاري نقلك تلقائياً...
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </SwipeableSheet>
    </div>
  );
}
