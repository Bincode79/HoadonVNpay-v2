import { formatVndInput } from "@/lib/currency";
import type { FlightSegment, PassengerItem } from "@/lib/invoice-types";

export const FORM_DRAFT_STORAGE_KEY = "vnpay_airline_form_draft_v1";

export interface FormDraftData {
  bankCode: string;
  accountNumber: string;
  accountName: string;
  amount: string;
  message: string;
  bookingCode: string;
  invoiceNumber: string;
  airline?: string;
  origin?: string;
  destination?: string;
  baggage?: string;
  taxesAndFees?: string;
  serviceFee?: string;
  notes?: string;
  passengers?: PassengerItem[];
  segments?: FlightSegment[];
  editingInvoiceId?: string;
  editingVersion?: number;
  passengerName: string;
  passengerId: string;
  passengerPhone: string;
  passengerEmail: string;
  flightNumber: string;
  route: string;
  flightDate: string;
  flightTime: string;
  seatClass: string;
  ticketQuantity: string;
  unitPrice: string;
}

export interface FormDraftSnapshot extends FormDraftData {
  updatedAt: string;
}

function getStorage(storage?: Storage): Storage | null {
  if (storage) return storage;
  if (typeof window !== "undefined" && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function hasMeaningfulDraftContent(draft: FormDraftData): boolean {
  return Boolean(
    draft.bankCode.trim() ||
      draft.accountNumber.trim() ||
      draft.accountName.trim() ||
      draft.amount.trim() ||
      draft.message.trim() ||
      draft.bookingCode.trim() ||
      draft.invoiceNumber.trim() ||
      (draft.airline || "").trim() ||
      (draft.origin || "").trim() ||
      (draft.destination || "").trim() ||
      (draft.baggage || "").trim() ||
      (draft.taxesAndFees || "").trim() ||
      (draft.serviceFee || "").trim() ||
      (draft.notes || "").trim() ||
      draft.passengerName.trim() ||
      draft.passengerId.trim() ||
      draft.passengerPhone.trim() ||
      draft.passengerEmail.trim() ||
      draft.flightNumber.trim() ||
      draft.route.trim() ||
      draft.flightDate.trim() ||
      draft.flightTime.trim() ||
      draft.unitPrice.trim() ||
      (draft.passengers && draft.passengers.some((p) => p.fullName.trim() || p.documentId.trim())) ||
      (draft.segments && draft.segments.some((s) => s.flightNumber.trim() || s.origin.trim() || s.destination.trim())) ||
      (draft.seatClass && draft.seatClass !== "Economy") ||
      (draft.ticketQuantity && draft.ticketQuantity !== "1")
  );
}

export function loadFormDraft(storage?: Storage): FormDraftSnapshot | null {
  const target = getStorage(storage);
  if (!target) return null;

  try {
    const raw = target.getItem(FORM_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;

    const str = (key: string, fallback = ""): string =>
      typeof parsed[key] === "string" ? (parsed[key] as string) : fallback;

    const passengers = Array.isArray(parsed.passengers)
      ? (parsed.passengers as PassengerItem[])
      : undefined;
    const segments = Array.isArray(parsed.segments)
      ? (parsed.segments as FlightSegment[])
      : undefined;

    const data: FormDraftData = {
      bankCode: str("bankCode"),
      accountNumber: str("accountNumber"),
      accountName: str("accountName"),
      amount: formatVndInput(str("amount")),
      message: str("message"),
      bookingCode: str("bookingCode"),
      invoiceNumber: str("invoiceNumber"),
      airline: str("airline") || undefined,
      origin: str("origin") || undefined,
      destination: str("destination") || undefined,
      baggage: str("baggage") || undefined,
      taxesAndFees: formatVndInput(str("taxesAndFees")) || undefined,
      serviceFee: formatVndInput(str("serviceFee")) || undefined,
      notes: str("notes") || undefined,
      passengers,
      segments,
      editingInvoiceId: str("editingInvoiceId") || undefined,
      editingVersion: typeof parsed.editingVersion === "number" ? parsed.editingVersion : undefined,
      passengerName: str("passengerName"),
      passengerId: str("passengerId"),
      passengerPhone: str("passengerPhone"),
      passengerEmail: str("passengerEmail"),
      flightNumber: str("flightNumber"),
      route: str("route"),
      flightDate: str("flightDate"),
      flightTime: str("flightTime"),
      seatClass: str("seatClass", "Economy") || "Economy",
      ticketQuantity: str("ticketQuantity", "1") || "1",
      unitPrice: formatVndInput(str("unitPrice")),
    };

    if (!hasMeaningfulDraftContent(data)) {
      return null;
    }

    return {
      ...data,
      updatedAt: str("updatedAt", new Date().toISOString()),
    };
  } catch {
    return null;
  }
}

export function saveFormDraft(
  draft: FormDraftData,
  storage?: Storage,
  updatedAt?: string
): FormDraftSnapshot | null {
  const target = getStorage(storage);
  if (!hasMeaningfulDraftContent(draft)) {
    clearFormDraft(storage);
    return null;
  }

  const snapshot: FormDraftSnapshot = {
    ...draft,
    amount: formatVndInput(draft.amount),
    unitPrice: formatVndInput(draft.unitPrice),
    taxesAndFees: draft.taxesAndFees ? formatVndInput(draft.taxesAndFees) : undefined,
    serviceFee: draft.serviceFee ? formatVndInput(draft.serviceFee) : undefined,
    updatedAt: updatedAt || new Date().toISOString(),
  };

  if (target) {
    try {
      target.setItem(FORM_DRAFT_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore storage quota or private browsing errors
    }
  }

  return snapshot;
}

export function clearFormDraft(storage?: Storage): void {
  const target = getStorage(storage);
  if (!target) return;
  try {
    target.removeItem(FORM_DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
