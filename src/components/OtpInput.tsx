import {
  useRef,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react';
import { toLatinDigits } from '../utils/digits';

interface OtpInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  disabled?: boolean;
  hasError?: boolean;
  label?: string;
}

export function OtpInput({
  value,
  onChange,
  disabled = false,
  hasError = false,
  label = 'رمز التحقق المكوّن من 6 أرقام',
}: OtpInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const normalized = toLatinDigits(value).replace(/\D/g, '').slice(0, 6);
  const digits = Array.from({ length: 6 }, (_, i) => normalized[i] ?? '');

  const setDigitAt = (index: number, char: string) => {
    const clean = toLatinDigits(char).replace(/\D/g, '');
    if (!clean) {
      const next = [...digits];
      next[index] = '';
      onChange(next.join(''));
      return;
    }

    if (clean.length > 1) {
      const merged = clean.slice(0, 6);
      onChange(merged);
      const focusIdx = Math.min(5, merged.length - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = clean;
    onChange(next.join(''));
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        const next = [...digits];
        next[index] = '';
        onChange(next.join(''));
      } else if (index > 0) {
        const next = [...digits];
        next[index - 1] = '';
        onChange(next.join(''));
        inputRefs.current[index - 1]?.focus();
      }
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = toLatinDigits(e.clipboardData.getData('text'))
      .replace(/\D/g, '')
      .slice(0, 6);
    if (!pasted) return;
    onChange(pasted);
    const targetIdx = Math.min(5, Math.max(0, pasted.length - 1));
    inputRefs.current[targetIdx]?.focus();
  };

  return (
    <div dir="ltr" role="group" aria-label={label} className="grid grid-cols-6 gap-2">
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            inputRefs.current[index] = el;
          }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          maxLength={6}
          disabled={disabled}
          value={digit}
          aria-label={`الرقم ${index + 1} من 6`}
          onChange={(e) => setDigitAt(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.target.select()}
          className={`h-12 w-full rounded-xl bg-[#F6F4EF] dark:bg-[#27272B] text-center text-lg font-extrabold font-mono-num text-[#1C1C1E] dark:text-[#F5F3EF] border transition-colors focus:outline-none focus:border-[#E31E24] focus:bg-white dark:focus:bg-[#1D1D20] disabled:opacity-50 ${
            hasError
              ? 'border-[#E31E24]'
              : digit
              ? 'border-[#E31E24]/50'
              : 'border-[#E8E5DF] dark:border-[#2E2E34]'
          }`}
        />
      ))}
    </div>
  );
}
