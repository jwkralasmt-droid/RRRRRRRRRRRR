import { useEffect, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  CheckCircle2,
  Lock,
  LogOut,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useStorefront } from '../context/StorefrontContext';
import {
  COUNTRY_CODES,
  checkEmailVerificationStatus,
  clearPendingVerificationState,
  formatE164Phone,
  getPendingVerificationState,
  isValidE164Phone,
  isValidEmailAddress,
  linkEmailAndSendVerification,
  logout,
  resendAccountEmailVerification,
  sendPhoneVerificationCode,
  splitE164Phone,
  subscribePendingVerificationState,
  verifyAndLinkPhoneCode,
  type UserProfile,
} from '../services/authService';
import { auth } from '../services/firebase';
import { toLatinDigits } from '../utils/digits';
import { JokerAvatar, type JokerMood } from './JokerAvatar';
import { OtpInput } from './OtpInput';

interface VerificationViewProps {
  user: User;
  userProfile: UserProfile | null;
  onVerified: (verifiedPhone?: string) => void;
  onSignedOut: () => void;
}

const RESEND_COOLDOWN_SEC = 60;

export function VerificationView({
  user,
  userProfile,
  onVerified,
  onSignedOut,
}: VerificationViewProps) {
  const { settings } = useStorefront();
  const pending = getPendingVerificationState(user.uid);

  const initialE164 =
    user.phoneNumber || pending?.phone || userProfile?.phone || '';
  const initialSplit = splitE164Phone(initialE164);

  const [emailVerified, setEmailVerified] = useState(Boolean(user.emailVerified));
  const [phoneVerified, setPhoneVerified] = useState(Boolean(user.phoneNumber));
  const [verifiedPhoneText, setVerifiedPhoneText] = useState(user.phoneNumber || '');

  // Phone verification state
  const [dialCode, setDialCode] = useState(initialSplit.dialCode);
  const [localPhone, setLocalPhone] = useState(initialSplit.localNumber);
  const [verificationId, setVerificationId] = useState<string | null>(
    pending?.verificationId ?? null
  );
  const [smsCode, setSmsCode] = useState('');
  const [smsSending, setSmsSending] = useState(Boolean(pending?.smsSending));
  const [smsVerifying, setSmsVerifying] = useState(false);
  const [smsError, setSmsError] = useState<string | null>(
    pending?.initialSmsError ?? null
  );
  const [smsNotice, setSmsNotice] = useState<string | null>(
    pending?.verificationId
      ? `تم إرسال رمز مكوّن من 6 أرقام إلى ${pending.phone}`
      : pending?.smsSending
      ? `جاري إرسال رمز SMS إلى ${pending.phone}...`
      : null
  );

  // Email verification state
  const [emailChecking, setEmailChecking] = useState(false);
  const [emailSending, setEmailSending] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailNotice, setEmailNotice] = useState<string | null>(
    user.email && !user.emailVerified
      ? `تم إرسال رابط التفعيل إلى ${user.email}`
      : null
  );

  // Fallback form when a user logged in via Phone OTP without an email linked yet
  const [linkEmailInput, setLinkEmailInput] = useState('');
  const [linkPasswordInput, setLinkPasswordInput] = useState('');

  // Independent 60-second countdown timers
  const [smsCooldown, setSmsCooldown] = useState<number>(() => {
    if (!pending?.smsSentAt) return 0;
    const elapsed = Math.floor((Date.now() - pending.smsSentAt) / 1000);
    return Math.max(0, RESEND_COOLDOWN_SEC - elapsed);
  });

  const [emailCooldown, setEmailCooldown] = useState<number>(() => {
    if (!pending?.emailSentAt) return 0;
    const elapsed = Math.floor((Date.now() - pending.emailSentAt) / 1000);
    return Math.max(0, RESEND_COOLDOWN_SEC - elapsed);
  });

  // Joker Avatar mood feedback
  const [mood, setMood] = useState<JokerMood>('neutral');
  const [fxKey, setFxKey] = useState(0);

  const triggerReaction = (nextMood: JokerMood) => {
    setMood(nextMood);
    setFxKey((k) => k + 1);
    window.setTimeout(() => setMood('neutral'), 1700);
  };

  useEffect(() => {
    setEmailVerified(Boolean(user.emailVerified));
    setPhoneVerified(Boolean(user.phoneNumber));
    if (user.phoneNumber) {
      setVerifiedPhoneText(user.phoneNumber);
    }
  }, [user.emailVerified, user.phoneNumber]);

  useEffect(() => {
    const unsub = subscribePendingVerificationState(user.uid, (state) => {
      if (!state) return;
      if (state.phone && !localPhone) {
        const sp = splitE164Phone(state.phone);
        setDialCode(sp.dialCode);
        setLocalPhone(sp.localNumber);
      }
      if (typeof state.smsSending === 'boolean') {
        setSmsSending(state.smsSending);
        if (state.smsSending) {
          setSmsNotice(`جاري إرسال رمز SMS إلى ${state.phone}...`);
        }
      }
      if (state.verificationId) {
        setVerificationId(state.verificationId);
        setSmsError(null);
        setSmsNotice(`تم إرسال رمز مكوّن من 6 أرقام إلى ${state.phone}`);
      }
      if (state.initialSmsError) {
        setSmsError(state.initialSmsError);
        setSmsNotice(null);
      }
      if (state.smsSentAt) {
        const remaining = Math.max(
          0,
          RESEND_COOLDOWN_SEC - Math.floor((Date.now() - state.smsSentAt) / 1000)
        );
        setSmsCooldown((prev) => Math.max(prev, remaining));
      }
      if (state.emailSentAt) {
        const remaining = Math.max(
          0,
          RESEND_COOLDOWN_SEC - Math.floor((Date.now() - state.emailSentAt) / 1000)
        );
        setEmailCooldown((prev) => Math.max(prev, remaining));
        setEmailNotice((prev) =>
          prev || (user.email ? `تم إرسال رابط التفعيل إلى ${user.email}` : null)
        );
      }
    });
    return () => unsub();
  }, [user.uid, user.email, localPhone]);

  useEffect(() => {
    if (!initialE164 || localPhone) return;
    const sp = splitE164Phone(initialE164);
    setDialCode(sp.dialCode);
    setLocalPhone(sp.localNumber);
  }, [initialE164, localPhone]);

  useEffect(() => {
    if (smsCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setSmsCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [smsCooldown]);

  useEffect(() => {
    if (emailCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setEmailCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [emailCooldown]);

  const currentE164Phone = formatE164Phone(dialCode, localPhone);
  const canContinue = emailVerified && phoneVerified;

  const handleSendSms = async () => {
    setSmsError(null);
    setSmsNotice(null);
    if (!isValidE164Phone(currentE164Phone)) {
      setSmsError('يرجى إدخال رقم هاتف صحيح مع رمز الدولة قبل إرسال الرمز.');
      triggerReaction('sad');
      return;
    }

    setSmsSending(true);
    const res = await sendPhoneVerificationCode(currentE164Phone);
    setSmsSending(false);

    if (res.error || !res.verificationId) {
      setSmsError(res.error || 'تعذّر إرسال رمز التحقق عبر SMS، حاول مجدداً.');
      triggerReaction('sad');
      return;
    }

    setVerificationId(res.verificationId);
    setSmsCooldown(RESEND_COOLDOWN_SEC);
    setSmsNotice(`تم إرسال رمز مكوّن من 6 أرقام إلى ${currentE164Phone}`);
  };

  const handleVerifySmsCode = async (e: FormEvent) => {
    e.preventDefault();
    setSmsError(null);
    setSmsNotice(null);

    if (!verificationId) {
      setSmsError('اضغط على «إرسال رمز SMS» أولاً للحصول على رمز التحقق.');
      return;
    }

    const cleanCode = toLatinDigits(smsCode).replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      setSmsError('أدخل جميع الأرقام الستة لرمز التحقق.');
      triggerReaction('sad');
      return;
    }

    setSmsVerifying(true);
    const res = await verifyAndLinkPhoneCode({
      verificationId,
      smsCode: cleanCode,
      e164Phone: currentE164Phone,
    });
    setSmsVerifying(false);

    if (!res.ok) {
      setSmsError(res.error || 'رمز التحقق غير صحيح.');
      triggerReaction('sad');
      return;
    }

    setPhoneVerified(true);
    setVerifiedPhoneText(
      auth.currentUser?.phoneNumber || user.phoneNumber || currentE164Phone
    );
    setSmsNotice('تم تأكيد وتوثيق رقم الهاتف بنجاح.');
    triggerReaction('happy');
  };

  const handleCheckEmailVerified = async () => {
    setEmailError(null);
    setEmailNotice(null);
    setEmailChecking(true);
    const res = await checkEmailVerificationStatus();
    setEmailChecking(false);

    if (res.error) {
      setEmailError(res.error);
      triggerReaction('sad');
      return;
    }

    if (res.emailVerified) {
      setEmailVerified(true);
      setEmailNotice('تم تأكيد البريد الإلكتروني بنجاح.');
      triggerReaction('happy');
    } else {
      setEmailError(
        'لم يتم تأكيد البريد الإلكتروني بعد. افتح بريدك (أو الرسائل غير المرغوب فيها) واضغط على رابط التفعيل ثم اضغط هنا مجدداً.'
      );
      triggerReaction('sad');
    }
  };

  const handleResendEmail = async () => {
    setEmailError(null);
    setEmailNotice(null);
    setEmailSending(true);
    const res = await resendAccountEmailVerification();
    setEmailSending(false);

    if (!res.ok) {
      setEmailError(res.error || 'تعذّر إعادة إرسال رسالة التأكيد.');
      triggerReaction('sad');
      return;
    }

    setEmailCooldown(RESEND_COOLDOWN_SEC);
    setEmailNotice(`تمت إعادة إرسال رابط التفعيل إلى ${user.email}`);
  };

  const handleAttachEmail = async (e: FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    setEmailNotice(null);

    if (!isValidEmailAddress(linkEmailInput)) {
      setEmailError('أدخل بريداً إلكترونياً صحيحاً.');
      return;
    }
    if (linkPasswordInput.length < 6) {
      setEmailError('أدخل كلمة مرور من 6 أحرف على الأقل لحماية حسابك.');
      return;
    }

    setEmailSending(true);
    const res = await linkEmailAndSendVerification({
      email: linkEmailInput,
      password: linkPasswordInput,
    });
    setEmailSending(false);

    if (!res.ok) {
      setEmailError(res.error || 'تعذّر ربط البريد الإلكتروني.');
      triggerReaction('sad');
      return;
    }

    setEmailCooldown(RESEND_COOLDOWN_SEC);
    setEmailNotice(`تم إرسال رابط التفعيل إلى ${linkEmailInput.trim()}`);
  };

  const handleContinue = () => {
    if (!canContinue) return;
    clearPendingVerificationState();
    onVerified(verifiedPhoneText || currentE164Phone);
  };

  const handleLogout = async () => {
    await logout();
    onSignedOut();
  };

  const completedCount = (phoneVerified ? 1 : 0) + (emailVerified ? 1 : 0);

  return (
    <div className="min-h-dvh flex items-center justify-center bg-[#FAF9F6] dark:bg-[#141416] pl-[calc(1rem+var(--safe-left))] pr-[calc(1rem+var(--safe-right))] pt-[calc(2rem+var(--safe-top))] pb-[calc(2rem+var(--safe-bottom))]">
      <div className="w-full max-w-[480px] bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] rounded-3xl p-5 sm:p-7 shadow-sm space-y-5">
        {/* Header & Avatar */}
        <div className="text-center">
          <JokerAvatar
            lookX={0}
            handsUp={false}
            mood={mood}
            fxKey={fxKey}
            height={110}
          />
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF6D9] dark:bg-[#2A2418] text-[#B45309] dark:text-[#FBBF24] text-xs font-extrabold mt-2">
            <ShieldCheck className="w-4 h-4" />
            <span>توثيق الحساب الإلزامي ({completedCount} / 2)</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF] mt-2">
            فعّل حسابك في {settings.restaurantName}
          </h1>
          <p className="text-xs sm:text-sm text-[#6E6D68] dark:text-[#A1A1AA] mt-1 leading-relaxed">
            لأمان حسابك وطلباتك، أكمل تأكيد رقم الهاتف والبريد الإلكتروني معاً للمتابعة.
          </p>
        </div>

        {/* Section 1: Phone SMS 6-Digit OTP Verification */}
        <section
          className={`rounded-2xl border p-4 space-y-3 transition-colors ${
            phoneVerified
              ? 'border-[#95C11F]/50 bg-[#95C11F]/10'
              : 'border-[#E8E5DF] dark:border-[#2E2E34] bg-[#FAF9F6] dark:bg-[#27272B]/50'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                  phoneVerified
                    ? 'bg-[#95C11F] text-[#1C1C1E]'
                    : 'bg-[#E31E24]/10 text-[#E31E24]'
                }`}
              >
                {phoneVerified ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <Phone className="w-4 h-4" />
                )}
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
                  1. تأكيد رقم الهاتف (رمز SMS)
                </h2>
                <p className="text-[11px] text-[#6E6D68] dark:text-[#A1A1AA] font-mono-num" dir="ltr">
                  {phoneVerified ? verifiedPhoneText : currentE164Phone || 'أدخل رقم هاتفك'}
                </p>
              </div>
            </div>
            <span
              className={`text-xs font-extrabold px-2.5 py-1 rounded-lg ${
                phoneVerified
                  ? 'bg-[#95C11F]/25 text-[#4D6B06] dark:text-[#A3E635]'
                  : 'bg-[#F3F1EC] dark:bg-[#1D1D20] text-[#6E6D68] dark:text-[#A1A1AA]'
              }`}
            >
              {phoneVerified ? 'مؤكد ✓' : 'قيد الانتظار'}
            </span>
          </div>

          {!phoneVerified && (
            <form onSubmit={handleVerifySmsCode} className="space-y-3">
              {/* Editable Phone + Country Code (for logins without saved phone or corrections) */}
              <div dir="ltr" className="grid grid-cols-[120px_1fr] gap-2">
                <select
                  aria-label="رمز الدولة"
                  value={dialCode}
                  onChange={(e) => setDialCode(e.target.value)}
                  disabled={smsSending || smsVerifying}
                  className="px-2 py-2.5 rounded-xl bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] text-xs font-bold text-[#1C1C1E] dark:text-[#F5F3EF] focus:outline-none focus:border-[#F39200]"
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
                  value={localPhone}
                  onChange={(e) =>
                    setLocalPhone(
                      toLatinDigits(e.target.value).replace(/[^\d]/g, '').slice(0, 15)
                    )
                  }
                  placeholder="7X XXX XXXX"
                  disabled={smsSending || smsVerifying}
                  className="px-3 py-2.5 rounded-xl bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] text-sm font-mono-num text-[#1C1C1E] dark:text-[#F5F3EF] focus:outline-none focus:border-[#F39200]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] mb-1.5">
                  أدخل الرمز المكوّن من 6 أرقام المرسل لهاتفك:
                </label>
                <OtpInput
                  value={smsCode}
                  onChange={setSmsCode}
                  disabled={smsVerifying}
                  hasError={Boolean(smsError)}
                  label="رمز التحقق للهاتف"
                />
              </div>

              {smsNotice && (
                <p className="text-xs font-bold text-[#6F9610] dark:text-[#95C11F]">
                  {smsNotice}
                </p>
              )}
              {smsError && (
                <p role="alert" className="text-xs font-bold text-[#E31E24] leading-relaxed">
                  {smsError}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={smsVerifying || !verificationId || smsCode.length !== 6}
                  className="flex-1 min-h-[42px] px-4 py-2.5 rounded-xl bg-[#E31E24] hover:bg-[#C8191F] disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold cursor-pointer transition-colors"
                >
                  {smsVerifying ? 'جاري التحقق...' : 'تأكيد رمز الهاتف'}
                </button>
                <button
                  type="button"
                  disabled={smsSending || smsCooldown > 0}
                  onClick={() => void handleSendSms()}
                  className="min-h-[42px] px-3.5 py-2.5 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] bg-white dark:bg-[#1D1D20] text-xs font-bold text-[#1C1C1E] dark:text-[#F5F3EF] hover:border-[#E31E24] disabled:opacity-50 cursor-pointer whitespace-nowrap font-mono-num"
                >
                  {smsSending
                    ? 'جاري الإرسال...'
                    : smsCooldown > 0
                    ? `إعادة الإرسال (${smsCooldown}ث)`
                    : verificationId
                    ? 'إعادة إرسال رمز SMS'
                    : 'إرسال رمز SMS'}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Section 2: Email Verification */}
        <section
          className={`rounded-2xl border p-4 space-y-3 transition-colors ${
            emailVerified
              ? 'border-[#95C11F]/50 bg-[#95C11F]/10'
              : 'border-[#E8E5DF] dark:border-[#2E2E34] bg-[#FAF9F6] dark:bg-[#27272B]/50'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  emailVerified
                    ? 'bg-[#95C11F] text-[#1C1C1E]'
                    : 'bg-[#E31E24]/10 text-[#E31E24]'
                }`}
              >
                {emailVerified ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <Mail className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold text-[#1C1C1E] dark:text-[#F5F3EF]">
                  2. تأكيد البريد الإلكتروني
                </h2>
                <p
                  className="text-[11px] text-[#6E6D68] dark:text-[#A1A1AA] truncate font-mono-num"
                  dir="ltr"
                >
                  {user.email || 'لم يتم ربط بريد إلكتروني بعد'}
                </p>
              </div>
            </div>
            <span
              className={`text-xs font-extrabold px-2.5 py-1 rounded-lg shrink-0 ${
                emailVerified
                  ? 'bg-[#95C11F]/25 text-[#4D6B06] dark:text-[#A3E635]'
                  : 'bg-[#F3F1EC] dark:bg-[#1D1D20] text-[#6E6D68] dark:text-[#A1A1AA]'
              }`}
            >
              {emailVerified ? 'مؤكد ✓' : 'قيد الانتظار'}
            </span>
          </div>

          {!emailVerified && (
            user.email ? (
              <div className="space-y-3">
                <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA] leading-relaxed">
                  افتح رسالة التأكيد المرسلة إلى بريدك الإلكتروني واضغط على رابط التفعيل، ثم اضغط على زر التحقق أدناه.
                </p>

                {emailNotice && (
                  <p className="text-xs font-bold text-[#6F9610] dark:text-[#95C11F]">
                    {emailNotice}
                  </p>
                )}
                {emailError && (
                  <p role="alert" className="text-xs font-bold text-[#E31E24] leading-relaxed">
                    {emailError}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={emailChecking}
                    onClick={() => void handleCheckEmailVerified()}
                    className="flex-1 min-h-[42px] px-4 py-2.5 rounded-xl bg-[#1C1C1E] dark:bg-[#F5F3EF] text-white dark:text-[#1C1C1E] text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${emailChecking ? 'animate-spin' : ''}`} />
                    <span>{emailChecking ? 'جاري الفحص...' : 'لقد قمت بتأكيد البريد'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={emailSending || emailCooldown > 0}
                    onClick={() => void handleResendEmail()}
                    className="min-h-[42px] px-3.5 py-2.5 rounded-xl border border-[#E8E5DF] dark:border-[#2E2E34] bg-white dark:bg-[#1D1D20] text-xs font-bold text-[#1C1C1E] dark:text-[#F5F3EF] hover:border-[#E31E24] disabled:opacity-50 cursor-pointer whitespace-nowrap font-mono-num"
                  >
                    {emailSending
                      ? 'جاري الإرسال...'
                      : emailCooldown > 0
                      ? `إعادة الإرسال (${emailCooldown}ث)`
                      : 'إعادة إرسال الرابط'}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleAttachEmail} className="space-y-2.5">
                <p className="text-xs text-[#6E6D68] dark:text-[#A1A1AA] leading-relaxed">
                  بما أنك سجّلت الدخول برقم الهاتف مباشرة، أضف بريدك الإلكتروني وكلمة مرور لتأكيد الحساب كاملاً:
                </p>
                <input
                  type="email"
                  dir="ltr"
                  value={linkEmailInput}
                  onChange={(e) => setLinkEmailInput(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] text-sm font-mono-num focus:outline-none focus:border-[#F39200]"
                />
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#8E8C86] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="password"
                    value={linkPasswordInput}
                    onChange={(e) => setLinkPasswordInput(e.target.value)}
                    placeholder="كلمة مرور للحساب (6 أحرف+)"
                    className="w-full pr-9 pl-3.5 py-2.5 rounded-xl bg-white dark:bg-[#1D1D20] border border-[#E8E5DF] dark:border-[#2E2E34] text-sm focus:outline-none focus:border-[#F39200]"
                  />
                </div>
                {emailError && (
                  <p role="alert" className="text-xs font-bold text-[#E31E24]">
                    {emailError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={emailSending}
                  className="w-full min-h-[42px] py-2.5 px-4 rounded-xl bg-[#1C1C1E] dark:bg-[#F5F3EF] text-white dark:text-[#1C1C1E] text-xs font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {emailSending ? 'جاري الربط والإرسال...' : 'ربط البريد وإرسال رابط التأكيد'}
                </button>
              </form>
            )
          )}
        </section>

        {/* Continue to App CTA + Sign Out */}
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={!canContinue}
            onClick={handleContinue}
            className="w-full min-h-[48px] py-3.5 px-4 rounded-xl bg-[#95C11F] hover:bg-[#84AD18] disabled:bg-[#E8E5DF] dark:disabled:bg-[#2E2E34] disabled:text-[#8E8C86] text-[#1C1C1E] font-extrabold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <span>المتابعة إلى التطبيق</span>
            <ArrowLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-[#6E6D68] dark:text-[#A1A1AA] hover:text-[#E31E24] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>تسجيل الخروج واستخدام حساب آخر</span>
          </button>
        </div>
      </div>
    </div>
  );
}
