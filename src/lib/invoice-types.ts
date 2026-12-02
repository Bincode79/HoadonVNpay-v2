import { formatVndInput, parseVndAmount } from "./currency";
import { toUpperCaseNoAccent } from "./string-utils";

export type InvoicePaymentStatus =
  | "draft"
  | "pending_payment"
  | "awaiting_reconciliation"
  | "paid_reconciled"
  | "cancelled";

export const INVOICE_STATUS_LABELS: Record<InvoicePaymentStatus, string> = {
  draft: "Bản nháp",
  pending_payment: "Chờ thanh toán",
  awaiting_reconciliation: "Chờ đối soát",
  paid_reconciled: "Đã đối soát",
  cancelled: "Đã hủy",
};

export interface PassengerItem {
  id: string;
  fullName: string;
  documentId: string;
  phone: string;
  email: string;
  baggage: string;
}

export interface FlightSegment {
  id: string;
  airline: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departureDate: string;
  departureTime: string;
  seatClass: string;
  baggage: string;
}

export interface InvoiceRevision {
  version: number;
  updatedAt: string;
  reason: string;
  totalAmount: number;
  status: InvoicePaymentStatus;
}

export const AIRLINE_CARRIERS = [
  "Vietnam Airlines",
  "Vietjet Air",
  "Bamboo Airways",
  "Vietravel Airlines",
  "Pacific Airlines",
  "VASCO",
  "Hãng hàng không quốc tế",
] as const;

export const SEAT_CLASSES = [
  "Economy",
  "Premium Economy",
  "Business",
  "First Class",
] as const;

export const BAGGAGE_OPTIONS = [
  "7kg xách tay",
  "7kg xách tay + 20kg ký gửi",
  "7kg xách tay + 23kg ký gửi",
  "10kg xách tay + 32kg ký gửi",
  "18kg xách tay + 40kg ký gửi",
] as const;

export interface InvoiceTotals {
  ticketQuantity: number;
  unitPrice: number;
  fareSubtotal: number;
  taxesAndFees: number;
  serviceFee: number;
  computedTotal: number;
  finalTotal: number;
  hasCustomOverride: boolean;
}

export function createClientItemId(prefix = "item"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function splitRouteEndpoints(routeStr: string): { origin: string; destination: string } {
  const cleaned = routeStr.trim();
  if (!cleaned) return { origin: "", destination: "" };
  const parts = cleaned.split(/\s*(?:-|–|—|->|→|\/)\s*/).filter(Boolean);
  if (parts.length >= 2) {
    return {
      origin: parts[0].toUpperCase(),
      destination: parts[1].toUpperCase(),
    };
  }
  return { origin: cleaned.toUpperCase(), destination: "" };
}

export function joinRouteEndpoints(origin: string, destination: string): string {
  const cleanOrigin = origin.trim().toUpperCase();
  const cleanDest = destination.trim().toUpperCase();
  if (cleanOrigin && cleanDest) return `${cleanOrigin} - ${cleanDest}`;
  return cleanOrigin || cleanDest;
}

export function calculateInvoiceTotals(params: {
  ticketQuantity?: string | number;
  unitPrice?: string | number;
  taxesAndFees?: string | number;
  serviceFee?: string | number;
  amount?: string | number;
}): InvoiceTotals {
  const parsedQty =
    typeof params.ticketQuantity === "number"
      ? params.ticketQuantity
      : parseInt(String(params.ticketQuantity || "1").replace(/\D/g, ""), 10);
  const ticketQuantity = Math.min(999, Math.max(1, Number.isFinite(parsedQty) ? parsedQty : 1));
  const unitPrice = parseVndAmount(params.unitPrice);
  const taxesAndFees = parseVndAmount(params.taxesAndFees);
  const serviceFee = parseVndAmount(params.serviceFee);
  const fareSubtotal = unitPrice * ticketQuantity;
  const computedTotal = fareSubtotal + taxesAndFees + serviceFee;
  const explicitAmount = parseVndAmount(params.amount);

  if (computedTotal > 0) {
    const finalTotal = explicitAmount > 0 ? explicitAmount : computedTotal;
    return {
      ticketQuantity,
      unitPrice,
      fareSubtotal,
      taxesAndFees,
      serviceFee,
      computedTotal,
      finalTotal,
      hasCustomOverride: explicitAmount > 0 && explicitAmount !== computedTotal,
    };
  }

  return {
    ticketQuantity,
    unitPrice,
    fareSubtotal,
    taxesAndFees,
    serviceFee,
    computedTotal: explicitAmount,
    finalTotal: explicitAmount,
    hasCustomOverride: false,
  };
}

export interface InvoiceValidationInput {
  invoiceNumber?: string;
  bookingCode?: string;
  bankCode: string;
  accountNumber: string;
  accountName?: string;
  flightDate?: string;
  flightTime?: string;
  passengerEmail?: string;
  passengerPhone?: string;
  ticketQuantity?: string;
  unitPrice?: string;
  taxesAndFees?: string;
  serviceFee?: string;
  amount?: string;
  origin?: string;
  destination?: string;
}

export interface InvoiceValidationResult {
  valid: boolean;
  errors: Record<string, string>;
  errorList: string[];
}

export function isValidIsoDate(value: string): boolean {
  if (!value.trim()) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

export function isValidTime24h(value: string): boolean {
  if (!value.trim()) return true;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim());
}

export function isValidEmailFormat(value: string): boolean {
  if (!value.trim()) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

export function isValidPhoneFormat(value: string): boolean {
  if (!value.trim()) return true;
  const cleaned = value.replace(/[\s().-]/g, "");
  return /^\+?\d{8,15}$/.test(cleaned);
}

export function validateInvoiceForm(input: InvoiceValidationInput): InvoiceValidationResult {
  const errors: Record<string, string> = {};

  if (!input.bankCode || !/^\d{6}$/.test(input.bankCode.trim())) {
    errors.bankCode = "Vui lòng chọn ngân hàng có mã BIN VietQR hợp lệ (6 chữ số).";
  }

  const cleanAcc = (input.accountNumber || "").trim();
  if (!cleanAcc) {
    errors.accountNumber = "Vui lòng nhập số tài khoản thụ hưởng.";
  } else if (!/^[A-Za-z0-9]{1,19}$/.test(cleanAcc)) {
    errors.accountNumber = "Số tài khoản chỉ gồm chữ/số (tối đa 19 ký tự theo chuẩn VietQR).";
  }

  if (input.bookingCode && !/^[A-Z0-9-]{3,12}$/.test(input.bookingCode.trim().toUpperCase())) {
    errors.bookingCode = "Mã đặt chỗ PNR chỉ gồm chữ in hoa, số và dấu gạch ngang (3–12 ký tự).";
  }

  if (input.flightDate && !isValidIsoDate(input.flightDate)) {
    errors.flightDate = "Ngày khởi hành không hợp lệ (định dạng YYYY-MM-DD).";
  }

  if (input.flightTime && !isValidTime24h(input.flightTime)) {
    errors.flightTime = "Giờ khởi hành không hợp lệ (định dạng HH:mm 24h).";
  }

  if (input.origin && input.destination && input.origin.trim().toUpperCase() === input.destination.trim().toUpperCase()) {
    errors.destination = "Điểm đến không được trùng với điểm khởi hành.";
  }

  if (input.passengerEmail && !isValidEmailFormat(input.passengerEmail)) {
    errors.passengerEmail = "Email hành khách không đúng định dạng.";
  }

  if (input.passengerPhone && !isValidPhoneFormat(input.passengerPhone)) {
    errors.passengerPhone = "Số điện thoại phải gồm 8–15 chữ số.";
  }

  const checkNonNegative = (raw: string | undefined, key: string, label: string) => {
    if (!raw) return;
    if (raw.trim().startsWith("-")) {
      errors[key] = `${label} không được là số âm.`;
    }
  };
  checkNonNegative(input.unitPrice, "unitPrice", "Giá vé");
  checkNonNegative(input.taxesAndFees, "taxesAndFees", "Thuế & phụ phí");
  checkNonNegative(input.serviceFee, "serviceFee", "Phí dịch vụ");
  checkNonNegative(input.amount, "amount", "Tổng thanh toán");

  const qtyNum = parseInt(String(input.ticketQuantity || "1"), 10);
  if (input.ticketQuantity && (Number.isNaN(qtyNum) || qtyNum < 1 || qtyNum > 999)) {
    errors.ticketQuantity = "Số lượng vé phải từ 1 đến 999.";
  }

  const errorList = Object.values(errors);
  return {
    valid: errorList.length === 0,
    errors,
    errorList,
  };
}

export function normalizeTransferMessage(raw: string): string {
  const cleaned = toUpperCaseNoAccent(raw)
    .replace(/[^A-Z0-9\s\-./]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, 50);
}

export function formatAmountInputOrEmpty(val: string | number | undefined): string {
  if (val === undefined || val === null) return "";
  return formatVndInput(String(val));
}
