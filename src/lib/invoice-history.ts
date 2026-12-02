import { formatVndInput, parseVndAmount } from "./currency";
import {
  calculateInvoiceTotals,
  type FlightSegment,
  type InvoicePaymentStatus,
  type InvoiceRevision,
  type PassengerItem,
} from "./invoice-types";

export const RECENT_INVOICES_STORAGE_KEY = "vnpay_airline_recent_invoices_v1";
export const MAX_RECENT_INVOICES = 200;

export interface InvoiceFormSnapshot {
  bankCode: string;
  accountNumber: string;
  accountName: string;
  amount: string;
  message: string;
  bookingCode: string;
  invoiceNumber?: string;
  airline?: string;
  origin?: string;
  destination?: string;
  baggage?: string;
  taxesAndFees?: string;
  serviceFee?: string;
  notes?: string;
  passengers?: PassengerItem[];
  segments?: FlightSegment[];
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
  qrData: string;
  useLocalQR: boolean;
  paymentStatus?: InvoicePaymentStatus;
  reconciliationRef?: string;
  reconciledAt?: string;
}

export interface SavedInvoice extends InvoiceFormSnapshot {
  id: string;
  createdAt: string;
  updatedAt?: string;
  version?: number;
  paymentStatus: InvoicePaymentStatus;
  revisionHistory?: InvoiceRevision[];
}

export interface StorageStats {
  count: number;
  maxCount: number;
  usedBytes: number;
  estimatedQuotaBytes: number;
  usagePercent: number;
}

/**
 * Storage Repository Interface enabling drop-in migration from browser localStorage
 * to a centralized REST / PostgreSQL / Firebase backend without rewriting UI components.
 */
export interface InvoiceRepository {
  list(): SavedInvoice[];
  save(snapshot: InvoiceFormSnapshot, options?: { id?: string; createdAt?: string }): SavedInvoice[];
  saveBatch(snapshots: InvoiceFormSnapshot[]): SavedInvoice[];
  updateStatus(
    id: string,
    status: InvoicePaymentStatus,
    options?: { reconciliationRef?: string; reason?: string }
  ): SavedInvoice[];
  createRevision(id: string, snapshot: InvoiceFormSnapshot, reason: string): SavedInvoice[];
  delete(id: string): SavedInvoice[];
  clear(): SavedInvoice[];
}

function getStorage(storage?: Storage): Storage | null {
  if (storage) return storage;
  if (typeof window !== "undefined" && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

function createInvoiceId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `inv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const VALID_STATUSES: ReadonlySet<InvoicePaymentStatus> = new Set([
  "draft",
  "pending_payment",
  "awaiting_reconciliation",
  "paid_reconciled",
  "cancelled",
]);

function normalizePassengers(raw: unknown): PassengerItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = raw
    .filter(isRecord)
    .map((item, idx) => ({
      id: typeof item.id === "string" && item.id ? item.id : `pax_${idx + 1}`,
      fullName: typeof item.fullName === "string" ? item.fullName : "",
      documentId: typeof item.documentId === "string" ? item.documentId : "",
      phone: typeof item.phone === "string" ? item.phone : "",
      email: typeof item.email === "string" ? item.email : "",
      baggage: typeof item.baggage === "string" ? item.baggage : "",
    }));
  return list.length > 0 ? list : undefined;
}

function normalizeSegments(raw: unknown): FlightSegment[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = raw
    .filter(isRecord)
    .map((item, idx) => ({
      id: typeof item.id === "string" && item.id ? item.id : `seg_${idx + 1}`,
      airline: typeof item.airline === "string" ? item.airline : "",
      flightNumber: typeof item.flightNumber === "string" ? item.flightNumber : "",
      origin: typeof item.origin === "string" ? item.origin : "",
      destination: typeof item.destination === "string" ? item.destination : "",
      departureDate: typeof item.departureDate === "string" ? item.departureDate : "",
      departureTime: typeof item.departureTime === "string" ? item.departureTime : "",
      seatClass: typeof item.seatClass === "string" ? item.seatClass : "Economy",
      baggage: typeof item.baggage === "string" ? item.baggage : "",
    }));
  return list.length > 0 ? list : undefined;
}

function normalizeRevisions(raw: unknown): InvoiceRevision[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = raw
    .filter(isRecord)
    .map((item) => ({
      version: typeof item.version === "number" ? item.version : 1,
      updatedAt: typeof item.updatedAt === "string" ? item.updatedAt : "",
      reason: typeof item.reason === "string" ? item.reason : "",
      totalAmount: typeof item.totalAmount === "number" ? item.totalAmount : 0,
      status:
        typeof item.status === "string" && VALID_STATUSES.has(item.status as InvoicePaymentStatus)
          ? (item.status as InvoicePaymentStatus)
          : "pending_payment",
    }));
  return list.length > 0 ? list : undefined;
}

function normalizeSavedInvoice(raw: unknown): SavedInvoice | null {
  if (!isRecord(raw)) return null;
  if (
    typeof raw.id !== "string" ||
    !raw.id ||
    typeof raw.bankCode !== "string" ||
    !raw.bankCode ||
    typeof raw.accountNumber !== "string" ||
    !raw.accountNumber
  ) {
    return null;
  }

  const str = (key: string, fallback = ""): string =>
    typeof raw[key] === "string" ? (raw[key] as string) : fallback;

  const rawStatus = str("paymentStatus", "pending_payment") as InvoicePaymentStatus;
  const paymentStatus: InvoicePaymentStatus = VALID_STATUSES.has(rawStatus)
    ? rawStatus
    : "pending_payment";

  return {
    id: raw.id,
    createdAt: str("createdAt", new Date(0).toISOString()),
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : undefined,
    version: typeof raw.version === "number" && raw.version >= 1 ? raw.version : 1,
    bankCode: raw.bankCode,
    accountNumber: raw.accountNumber,
    accountName: str("accountName"),
    amount: formatVndInput(str("amount")),
    message: str("message"),
    bookingCode: str("bookingCode"),
    invoiceNumber: typeof raw.invoiceNumber === "string" && raw.invoiceNumber ? raw.invoiceNumber : undefined,
    airline: str("airline") || undefined,
    origin: str("origin") || undefined,
    destination: str("destination") || undefined,
    baggage: str("baggage") || undefined,
    taxesAndFees: formatVndInput(str("taxesAndFees")) || undefined,
    serviceFee: formatVndInput(str("serviceFee")) || undefined,
    notes: str("notes") || undefined,
    passengers: normalizePassengers(raw.passengers),
    segments: normalizeSegments(raw.segments),
    passengerName: str("passengerName"),
    passengerId: str("passengerId"),
    passengerPhone: str("passengerPhone"),
    passengerEmail: str("passengerEmail"),
    flightNumber: str("flightNumber"),
    route: str("route"),
    flightDate: str("flightDate"),
    flightTime: str("flightTime"),
    seatClass: str("seatClass", "Economy"),
    ticketQuantity: str("ticketQuantity", "1"),
    unitPrice: formatVndInput(str("unitPrice")),
    qrData: str("qrData"),
    useLocalQR: typeof raw.useLocalQR === "boolean" ? raw.useLocalQR : true,
    paymentStatus,
    reconciliationRef: str("reconciliationRef") || undefined,
    reconciledAt: str("reconciledAt") || undefined,
    revisionHistory: normalizeRevisions(raw.revisionHistory),
  };
}

function isDuplicateContent(a: InvoiceFormSnapshot, b: InvoiceFormSnapshot): boolean {
  return (
    a.bankCode === b.bankCode &&
    a.accountNumber === b.accountNumber &&
    a.amount.replace(/\D/g, "") === b.amount.replace(/\D/g, "") &&
    a.message.trim() === b.message.trim() &&
    a.bookingCode.trim() === b.bookingCode.trim() &&
    a.passengerName.trim() === b.passengerName.trim() &&
    a.flightNumber.trim() === b.flightNumber.trim() &&
    a.route.trim() === b.route.trim() &&
    a.flightDate === b.flightDate
  );
}

function isDuplicateInvoice(a: InvoiceFormSnapshot, b: InvoiceFormSnapshot): boolean {
  if (a.invoiceNumber && b.invoiceNumber) {
    return a.invoiceNumber.trim().toUpperCase() === b.invoiceNumber.trim().toUpperCase();
  }
  return isDuplicateContent(a, b);
}

function writeRecentInvoices(invoices: SavedInvoice[], storage?: Storage): void {
  const target = getStorage(storage);
  if (!target) return;
  try {
    target.setItem(RECENT_INVOICES_STORAGE_KEY, JSON.stringify(invoices));
  } catch (err) {
    if (err instanceof DOMException && err.name === "QuotaExceededError") {
      throw new Error("Bộ nhớ trình duyệt đã đầy. Vui lòng sao lưu và dọn bớt hóa đơn cũ.", {
        cause: err,
      });
    }
  }
}

export function loadRecentInvoices(storage?: Storage): SavedInvoice[] {
  const target = getStorage(storage);
  if (!target) return [];
  try {
    const raw = target.getItem(RECENT_INVOICES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeSavedInvoice)
      .filter((item): item is SavedInvoice => item !== null)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, MAX_RECENT_INVOICES);
  } catch {
    return [];
  }
}

/**
 * Generates a collision-free sequential invoice number (VE-YYYYMM-XXXX)
 * checking against all existing records in storage.
 */
export function generateUniqueInvoiceNumber(storage?: Storage, prefix?: string): string {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}`;
  const effectivePrefix = prefix || `VE-${ym}-`;
  const existing = loadRecentInvoices(storage);
  const existingNumbers = new Set(
    existing.map((inv) => (inv.invoiceNumber || "").trim().toUpperCase()).filter(Boolean)
  );

  let maxSeq = 0;
  for (const num of existingNumbers) {
    if (num.startsWith(effectivePrefix.toUpperCase())) {
      const tail = num.slice(effectivePrefix.length);
      const parsed = parseInt(tail, 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }

  let candidateSeq = maxSeq + 1;
  while (candidateSeq < maxSeq + 10000) {
    const candidate = `${effectivePrefix}${String(candidateSeq).padStart(4, "0")}`;
    if (!existingNumbers.has(candidate.toUpperCase())) {
      return candidate;
    }
    candidateSeq++;
  }

  return `${effectivePrefix}${Date.now().toString(36).toUpperCase()}`;
}

export function saveRecentInvoice(
  snapshot: InvoiceFormSnapshot,
  storage?: Storage,
  options?: { id?: string; createdAt?: string }
): SavedInvoice[] {
  const existing = loadRecentInvoices(storage);
  const explicitInvoiceNo = snapshot.invoiceNumber?.trim();
  const matchedExisting = existing.find((item) =>
    explicitInvoiceNo
      ? item.invoiceNumber?.trim().toUpperCase() === explicitInvoiceNo.toUpperCase()
      : isDuplicateContent(item, snapshot)
  );
  const resolvedInvoiceNumber =
    explicitInvoiceNo || matchedExisting?.invoiceNumber || generateUniqueInvoiceNumber(storage);

  const normalizedSnapshot: InvoiceFormSnapshot = {
    ...snapshot,
    invoiceNumber: resolvedInvoiceNumber,
    amount: formatVndInput(snapshot.amount),
    unitPrice: formatVndInput(snapshot.unitPrice),
    taxesAndFees: snapshot.taxesAndFees ? formatVndInput(snapshot.taxesAndFees) : undefined,
    serviceFee: snapshot.serviceFee ? formatVndInput(snapshot.serviceFee) : undefined,
  };

  const nowIso = options?.createdAt || new Date().toISOString();

  const entry: SavedInvoice = {
    ...normalizedSnapshot,
    id: options?.id || matchedExisting?.id || createInvoiceId(),
    createdAt: options?.createdAt || matchedExisting?.createdAt || nowIso,
    updatedAt: matchedExisting ? nowIso : undefined,
    version: matchedExisting ? (matchedExisting.version || 1) : 1,
    paymentStatus: normalizedSnapshot.paymentStatus || matchedExisting?.paymentStatus || "pending_payment",
    revisionHistory: matchedExisting?.revisionHistory,
  };

  const deduplicated = existing.filter(
    (item) => item.id !== entry.id && item.id !== matchedExisting?.id && !isDuplicateInvoice(item, entry)
  );
  const next = [entry, ...deduplicated]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, MAX_RECENT_INVOICES);
  writeRecentInvoices(next, storage);
  return next;
}

/**
 * Persists multiple batch invoices in a single atomic read/write transaction.
 */
export function saveRecentInvoicesBatch(
  snapshots: InvoiceFormSnapshot[],
  storage?: Storage
): SavedInvoice[] {
  if (snapshots.length === 0) return loadRecentInvoices(storage);
  const existing = loadRecentInvoices(storage);
  const baseTime = Date.now();

  const newEntries: SavedInvoice[] = snapshots.map((snapshot, idx) => ({
    ...snapshot,
    invoiceNumber: snapshot.invoiceNumber?.trim() || undefined,
    amount: formatVndInput(snapshot.amount),
    unitPrice: formatVndInput(snapshot.unitPrice),
    taxesAndFees: snapshot.taxesAndFees ? formatVndInput(snapshot.taxesAndFees) : undefined,
    serviceFee: snapshot.serviceFee ? formatVndInput(snapshot.serviceFee) : undefined,
    id: createInvoiceId(),
    createdAt: new Date(baseTime + idx).toISOString(),
    version: 1,
    paymentStatus: snapshot.paymentStatus || "pending_payment",
  }));

  const existingFiltered = existing.filter(
    (oldItem) => !newEntries.some((newItem) => isDuplicateInvoice(oldItem, newItem))
  );

  const next = [...newEntries.reverse(), ...existingFiltered]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, MAX_RECENT_INVOICES);
  writeRecentInvoices(next, storage);
  return next;
}

export function updateInvoiceStatus(
  id: string,
  status: InvoicePaymentStatus,
  options?: { reconciliationRef?: string; reason?: string },
  storage?: Storage
): SavedInvoice[] {
  const existing = loadRecentInvoices(storage);
  const nowIso = new Date().toISOString();

  const next = existing.map((inv) => {
    if (inv.id !== id) return inv;

    if (status === "paid_reconciled" && !options?.reconciliationRef?.trim()) {
      throw new Error("Cần nhập mã đối soát ngân hàng (FT/Ref) để xác nhận đã thanh toán.");
    }

    const prevRevision: InvoiceRevision = {
      version: inv.version || 1,
      updatedAt: inv.updatedAt || inv.createdAt,
      reason: options?.reason || `Chuyển trạng thái sang ${status}`,
      totalAmount: resolveInvoiceTotalAmount(inv),
      status: inv.paymentStatus,
    };

    return {
      ...inv,
      paymentStatus: status,
      reconciliationRef:
        status === "paid_reconciled"
          ? options?.reconciliationRef?.trim().toUpperCase()
          : inv.reconciliationRef,
      reconciledAt: status === "paid_reconciled" ? nowIso : inv.reconciledAt,
      updatedAt: nowIso,
      revisionHistory: [...(inv.revisionHistory || []), prevRevision],
    };
  });

  writeRecentInvoices(next, storage);
  return next;
}

export function createInvoiceRevision(
  id: string,
  snapshot: InvoiceFormSnapshot,
  reason: string,
  storage?: Storage
): SavedInvoice[] {
  const existing = loadRecentInvoices(storage);
  const nowIso = new Date().toISOString();

  const next = existing.map((inv) => {
    if (inv.id !== id) return inv;
    const currentVersion = inv.version || 1;
    const prevRevision: InvoiceRevision = {
      version: currentVersion,
      updatedAt: inv.updatedAt || inv.createdAt,
      reason: reason.trim() || "Cập nhật phiên bản hóa đơn",
      totalAmount: resolveInvoiceTotalAmount(inv),
      status: inv.paymentStatus,
    };

    return {
      ...inv,
      ...snapshot,
      invoiceNumber: inv.invoiceNumber || snapshot.invoiceNumber,
      amount: formatVndInput(snapshot.amount),
      unitPrice: formatVndInput(snapshot.unitPrice),
      taxesAndFees: snapshot.taxesAndFees ? formatVndInput(snapshot.taxesAndFees) : undefined,
      serviceFee: snapshot.serviceFee ? formatVndInput(snapshot.serviceFee) : undefined,
      id: inv.id,
      createdAt: inv.createdAt,
      updatedAt: nowIso,
      version: currentVersion + 1,
      paymentStatus: snapshot.paymentStatus || "pending_payment",
      revisionHistory: [...(inv.revisionHistory || []), prevRevision],
    };
  });

  writeRecentInvoices(next, storage);
  return next;
}

export function deleteRecentInvoice(id: string, storage?: Storage): SavedInvoice[] {
  const existing = loadRecentInvoices(storage);
  const next = existing.filter((item) => item.id !== id);
  writeRecentInvoices(next, storage);
  return next;
}

export function clearRecentInvoices(storage?: Storage): SavedInvoice[] {
  const target = getStorage(storage);
  if (target) {
    try {
      target.removeItem(RECENT_INVOICES_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
  return [];
}

export function resolveInvoiceTotalAmount(
  invoice: Pick<SavedInvoice, "amount" | "unitPrice" | "ticketQuantity" | "taxesAndFees" | "serviceFee">
): number {
  const explicitAmount = parseVndAmount(invoice.amount);
  if (explicitAmount > 0) return explicitAmount;
  const totals = calculateInvoiceTotals({
    ticketQuantity: invoice.ticketQuantity,
    unitPrice: invoice.unitPrice,
    taxesAndFees: invoice.taxesAndFees,
    serviceFee: invoice.serviceFee,
    amount: invoice.amount,
  });
  return totals.finalTotal;
}

export function getInvoiceStorageStats(
  storage?: Storage,
  cachedList?: SavedInvoice[]
): StorageStats {
  const target = getStorage(storage);
  const list = cachedList || loadRecentInvoices(storage);
  let usedBytes = 0;
  if (cachedList) {
    usedBytes = new Blob([JSON.stringify(cachedList)]).size;
  } else if (target) {
    try {
      const raw = target.getItem(RECENT_INVOICES_STORAGE_KEY) || "";
      usedBytes = new Blob([raw]).size;
    } catch {
      usedBytes = 0;
    }
  }
  const estimatedQuotaBytes = 5 * 1024 * 1024;
  return {
    count: list.length,
    maxCount: MAX_RECENT_INVOICES,
    usedBytes,
    estimatedQuotaBytes,
    usagePercent: Math.min(100, Math.round((usedBytes / estimatedQuotaBytes) * 1000) / 10),
  };
}

export function exportInvoicesBackupJson(storage?: Storage): string {
  const invoices = loadRecentInvoices(storage);
  return JSON.stringify(
    {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      invoices,
    },
    null,
    2
  );
}

export function importInvoicesBackupJson(
  jsonText: string,
  storage?: Storage
): { importedCount: number; invoices: SavedInvoice[] } {
  const parsed: unknown = JSON.parse(jsonText);
  const candidateArray = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed) && Array.isArray(parsed.invoices)
      ? parsed.invoices
      : null;

  if (!candidateArray) {
    throw new Error("Tệp sao lưu không đúng định dạng danh sách hóa đơn.");
  }

  const normalized = candidateArray
    .map(normalizeSavedInvoice)
    .filter((item): item is SavedInvoice => item !== null);

  if (normalized.length === 0) {
    throw new Error("Không tìm thấy hóa đơn hợp lệ trong tệp sao lưu.");
  }

  const existing = loadRecentInvoices(storage);
  const mergedMap = new Map<string, SavedInvoice>();
  for (const inv of existing) {
    mergedMap.set(inv.id, inv);
  }
  for (const inv of normalized) {
    mergedMap.set(inv.id, inv);
  }

  const merged = Array.from(mergedMap.values())
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, MAX_RECENT_INVOICES);

  writeRecentInvoices(merged, storage);
  return {
    importedCount: normalized.length,
    invoices: merged,
  };
}

export function createLocalStorageInvoiceRepository(storage?: Storage): InvoiceRepository {
  return {
    list: () => loadRecentInvoices(storage),
    save: (snapshot, options) => saveRecentInvoice(snapshot, storage, options),
    saveBatch: (snapshots) => saveRecentInvoicesBatch(snapshots, storage),
    updateStatus: (id, status, options) => updateInvoiceStatus(id, status, options, storage),
    createRevision: (id, snapshot, reason) => createInvoiceRevision(id, snapshot, reason, storage),
    delete: (id) => deleteRecentInvoice(id, storage),
    clear: () => clearRecentInvoices(storage),
  };
}
