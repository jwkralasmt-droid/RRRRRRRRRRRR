/** Converts Arabic-Indic & Eastern Arabic digits to Latin 0-9 */
export function toLatinDigits(input: string): string {
  const ar = '٠١٢٣٤٥٦٧٨٩';
  const fa = '۰۱۲۳۴۵۶۷۸۹';
  return input
    .split('')
    .map((ch) => {
      const i = ar.indexOf(ch);
      if (i >= 0) return String(i);
      const j = fa.indexOf(ch);
      if (j >= 0) return String(j);
      return ch;
    })
    .join('');
}
