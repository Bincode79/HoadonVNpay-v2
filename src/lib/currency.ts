/**
 * Extracts raw numeric digits from a currency string and trims redundant leading zeros.
 */
export function parseVndDigits(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";
  return digits.replace(/^0+(?=\d)/, "");
}

/**
 * Parses a currency string or number into a safe non-negative integer (VND).
 * Negative inputs or non-finite values safely clamp to 0.
 */
export function parseVndAmount(value: string | number | undefined | null): number {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return 0;
    return Math.trunc(value);
  }
  if (typeof value !== "string") return 0;
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith("-")) return 0;
  const digits = parseVndDigits(trimmed);
  if (!digits) return 0;
  const parsed = Number(digits);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.trunc(parsed);
}

/**
 * Formats a numeric or partially-formatted currency input string into
 * Vietnamese Dong (VND) format with dot (.) thousands separators while typing.
 *
 * Examples:
 * - "1500000" -> "1.500.000"
 * - "123abc456" -> "123.456"
 * - "0" -> "0"
 * - "" -> ""
 */
export function formatVndInput(value: string): string {
  const digits = parseVndDigits(value);
  if (!digits) return "";
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/**
 * Formats a currency value with an explicit currency suffix (default: "VNĐ").
 */
export function formatVndCurrency(value: string | number, suffix = "VNĐ"): string {
  const raw = typeof value === "number" ? String(Math.max(0, Math.trunc(value))) : value;
  const formatted = formatVndInput(raw);
  if (!formatted) return "";
  return suffix ? `${formatted} ${suffix}` : formatted;
}

export interface VndCursorFormatResult {
  raw: string;
  formatted: string;
  cursorPosition: number | null;
}

/**
 * Formats user currency input into VND while preserving the relative caret position
 * based on the number of digits before the cursor.
 */
export function formatVndWithCursor(
  inputValue: string,
  selectionStart: number | null
): VndCursorFormatResult {
  const raw = parseVndDigits(inputValue);
  const formatted = formatVndInput(raw);

  if (selectionStart === null) {
    return { raw, formatted, cursorPosition: null };
  }

  const digitsBeforeCursor = parseVndDigits(inputValue.slice(0, selectionStart)).length;
  if (digitsBeforeCursor === 0) {
    return { raw, formatted, cursorPosition: 0 };
  }

  let seenDigits = 0;
  let nextCursor = formatted.length;
  for (let i = 0; i < formatted.length; i++) {
    if (/\d/.test(formatted[i])) {
      seenDigits++;
      if (seenDigits === digitsBeforeCursor) {
        nextCursor = i + 1;
        break;
      }
    }
  }

  return { raw, formatted, cursorPosition: nextCursor };
}
