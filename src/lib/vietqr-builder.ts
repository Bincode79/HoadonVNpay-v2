import { BANKS } from "@/data/banks";
import { parseVndAmount } from "@/lib/currency";
import { normalizeTransferMessage } from "@/lib/invoice-types";
import { toUpperCaseNoAccent } from "@/lib/string-utils";

export interface VietQrBuildParams {
  bankCode: string;
  accountNumber: string;
  accountName?: string;
  amount?: string | number;
  message?: string;
}

export interface VietQrBuildResult {
  valid: boolean;
  payload: string;
  amountNumber: number;
  normalizedAccountName: string;
  normalizedMessage: string;
  errors: string[];
}

function formatTlv(tag: string, value: string): string {
  const len = String(value.length).padStart(2, "0");
  return `${tag}${len}${value}`;
}

/**
 * Computes EMVCo CRC-16/CCITT-FALSE checksum (polynomial 0x1021, initial 0xFFFF).
 */
export function crc16CcittFalse(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= (input.charCodeAt(i) & 0xff) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/**
 * Verifies the trailing EMVCo Tag 63 CRC-16 checksum on a VietQR string.
 */
export function verifyVietQrCrc(payload: string): boolean {
  const trimmed = payload.trim();
  const crcIndex = trimmed.lastIndexOf("6304");
  if (crcIndex === -1 || crcIndex + 8 !== trimmed.length) {
    return false;
  }
  const bodyWithTagAndLen = trimmed.slice(0, crcIndex + 4);
  const actualCrc = trimmed.slice(crcIndex + 4).toUpperCase();
  if (!/^[0-9A-F]{4}$/.test(actualCrc)) {
    return false;
  }
  return crc16CcittFalse(bodyWithTagAndLen) === actualCrc;
}

export function isValidNapasBin(bankCode: string): boolean {
  const trimmed = bankCode.trim();
  if (!/^\d{6}$/.test(trimmed)) return false;
  return BANKS.some((b) => b.code === trimmed);
}

/**
 * Sanitizes beneficiary name strictly per EMVCo/VietQR ASCII rules without guessing.
 */
export function sanitizeVietQrAccountName(accountName: string): string {
  return toUpperCaseNoAccent(accountName)
    .replace(/[^A-Z0-9\s.\-/]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 25);
}

/**
 * Validates beneficiary & invoice data and builds a canonical EMVCo / NAPAS VietQR TLV string
 * with CRC-16/CCITT-FALSE checksum. Never fabricates missing bank/account values.
 */
export function buildVietQrPayload(params: VietQrBuildParams): VietQrBuildResult {
  const errors: string[] = [];
  const cleanBin = (params.bankCode || "").trim();
  const cleanAccount = (params.accountNumber || "").trim().replace(/\s+/g, "");

  if (!isValidNapasBin(cleanBin)) {
    errors.push("Mã BIN ngân hàng không hợp lệ theo chuẩn NAPAS 6 chữ số.");
  }

  if (!cleanAccount || !/^[A-Za-z0-9]{1,19}$/.test(cleanAccount)) {
    errors.push("Số tài khoản thụ hưởng không hợp lệ (1–19 ký tự chữ/số).");
  }

  if (typeof params.amount === "string" && params.amount.trim().startsWith("-")) {
    errors.push("Số tiền thanh toán không được âm.");
  } else if (typeof params.amount === "number" && (!Number.isFinite(params.amount) || params.amount < 0)) {
    errors.push("Số tiền thanh toán không hợp lệ.");
  }

  const amountNumber = parseVndAmount(params.amount);
  const normalizedAccountName = sanitizeVietQrAccountName(params.accountName || "");
  const normalizedMessage = normalizeTransferMessage(params.message || "");

  if (errors.length > 0) {
    return {
      valid: false,
      payload: "",
      amountNumber,
      normalizedAccountName,
      normalizedMessage,
      errors,
    };
  }

  const merchantBeneficiary = formatTlv("00", cleanBin) + formatTlv("01", cleanAccount);
  const tag38Value =
    formatTlv("00", "A000000727") +
    formatTlv("01", merchantBeneficiary) +
    formatTlv("02", "QRIBFTTA");

  const isDynamic = amountNumber > 0;
  const parts: string[] = [
    formatTlv("00", "01"),
    formatTlv("01", isDynamic ? "12" : "11"),
    formatTlv("38", tag38Value),
    formatTlv("53", "704"),
  ];

  if (isDynamic) {
    parts.push(formatTlv("54", String(amountNumber)));
  }

  parts.push(formatTlv("58", "VN"));

  if (normalizedAccountName) {
    parts.push(formatTlv("59", normalizedAccountName));
  }

  if (normalizedMessage) {
    parts.push(formatTlv("62", formatTlv("08", normalizedMessage)));
  }

  const unsignedPayload = `${parts.join("")}6304`;
  const crc = crc16CcittFalse(unsignedPayload);

  return {
    valid: true,
    payload: `${unsignedPayload}${crc}`,
    amountNumber,
    normalizedAccountName,
    normalizedMessage,
    errors: [],
  };
}
