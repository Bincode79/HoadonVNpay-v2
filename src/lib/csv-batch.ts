import { BANKS } from "@/data/banks";
import { formatVndInput, parseVndAmount } from "@/lib/currency";
import {
  calculateInvoiceTotals,
  isValidEmailFormat,
  isValidIsoDate,
  isValidPhoneFormat,
  isValidTime24h,
  joinRouteEndpoints,
  normalizeTransferMessage,
  splitRouteEndpoints,
} from "@/lib/invoice-types";
import { toUpperCaseNoAccent } from "@/lib/string-utils";
import { buildVietQrPayload } from "@/lib/vietqr-builder";

export const MAX_BATCH_CSV_BYTES = 5 * 1024 * 1024;
export const MAX_BATCH_CSV_ROWS = 500;

export interface BatchNumberingConfig {
  prefix: string;
  startNumber: number;
  padding: number;
}

export interface BatchCellError {
  column: string;
  message: string;
}

export interface BatchInvoiceRow {
  rowIndex: number;
  invoiceNumber: string;
  hasExplicitInvoiceNumber: boolean;
  bookingCode: string;
  hasExplicitBookingCode: boolean;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  airline: string;
  origin: string;
  destination: string;
  baggage: string;
  taxesAndFees: string;
  serviceFee: string;
  notes: string;
  amount: string;
  message: string;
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
  errors: string[];
  cellErrors: BatchCellError[];
  isDuplicate: boolean;
  status: "ready" | "invalid" | "generated";
  qrData: string;
  useLocalQR: boolean;
}

export interface ParseBatchOptions {
  numbering: BatchNumberingConfig;
  defaultBankCode?: string;
  defaultAccountNumber?: string;
  defaultAccountName?: string;
  existingInvoiceNumbers?: string[];
}

const BANK_ALIAS_MAP: Record<string, string> = {
  VCB: "970436",
  VIETCOMBANK: "970436",
  TCB: "970407",
  TECHCOMBANK: "970407",
  MB: "970422",
  MBBANK: "970422",
  VTB: "970415",
  VIETINBANK: "970415",
  BIDV: "970418",
  AGRIBANK: "970405",
  ACB: "970416",
  VPB: "970432",
  VPBANK: "970432",
  TPB: "970423",
  TPBANK: "970423",
  STB: "970403",
  SACOMBANK: "970403",
  HDB: "970437",
  HDBANK: "970437",
  VIB: "970441",
  OCB: "970448",
  SHB: "970443",
  MSB: "970426",
  EIB: "970431",
  EXIMBANK: "970431",
  LPB: "970449",
  LPBANK: "970449",
  SEAB: "970440",
  SEABANK: "970440",
  VIETTELMONEY: "971005",
  VTLMONEY: "971005",
  VNPTMONEY: "971011",
};

function normalizeKey(raw: string): string {
  return toUpperCaseNoAccent(raw).replace(/[^A-Z0-9]/g, "");
}

/**
 * Neutralizes leading formula-triggering characters (=, +, -, @, tab, CR)
 * to protect spreadsheets against CSV Formula Injection.
 */
function stripControlChars(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (
      (code >= 0x20 && code !== 0x7f) ||
      code === 0x09 ||
      code === 0x0a ||
      code === 0x0d
    ) {
      out += input[i];
    }
  }
  return out;
}

export function sanitizeCsvTextValue(raw: string): string {
  const cleaned = stripControlChars(raw).trim();
  if (!cleaned) return "";
  if (/^[=+\-@\t\r]/.test(cleaned)) {
    return cleaned.replace(/^[=+\-@\t\r]+/, "").trim();
  }
  return cleaned;
}

export function escapeCsvCellForExport(cell: string): string {
  const str = String(cell ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

const HEADER_FIELD_MAP: Record<string, keyof RawMappedFields> = {
  INVOICENUMBER: "invoiceNumber",
  MAHOADON: "invoiceNumber",
  SOHOADON: "invoiceNumber",
  BANKCODE: "bankCode",
  BANK: "bankCode",
  MANGANHANG: "bankCode",
  NGANHANG: "bankCode",
  BIN: "bankCode",
  ACCOUNTNUMBER: "accountNumber",
  ACCOUNTNO: "accountNumber",
  ACCOUNT: "accountNumber",
  ACC: "accountNumber",
  SOTAIKHOAN: "accountNumber",
  STK: "accountNumber",
  ACCOUNTNAME: "accountName",
  CHUTAIKHOAN: "accountName",
  TENTAIKHOAN: "accountName",
  TENTK: "accountName",
  BOOKINGCODE: "bookingCode",
  PNR: "bookingCode",
  MADATCHO: "bookingCode",
  CODE: "bookingCode",
  BOOKING: "bookingCode",
  PASSENGERNAME: "passengerName",
  PASSENGER: "passengerName",
  HANHKHACH: "passengerName",
  HOTEN: "passengerName",
  TENKHACH: "passengerName",
  CUSTOMER: "passengerName",
  PASSENGERID: "passengerId",
  CCCD: "passengerId",
  CMND: "passengerId",
  PASSPORT: "passengerId",
  HOCHIEU: "passengerId",
  PASSENGERPHONE: "passengerPhone",
  PHONE: "passengerPhone",
  SDT: "passengerPhone",
  SODIENTHOAI: "passengerPhone",
  DIENTHOAI: "passengerPhone",
  PASSENGEREMAIL: "passengerEmail",
  EMAIL: "passengerEmail",
  AIRLINE: "airline",
  HANGHANGKHONG: "airline",
  HANG: "airline",
  FLIGHTNUMBER: "flightNumber",
  FLIGHT: "flightNumber",
  CHUYENBAY: "flightNumber",
  SOHIEUCHUYENBAY: "flightNumber",
  ORIGIN: "origin",
  DIEMDI: "origin",
  DIEMKHOIHANH: "origin",
  FROM: "origin",
  DESTINATION: "destination",
  DIEMDEN: "destination",
  TO: "destination",
  ROUTE: "route",
  CHANGBAY: "route",
  HANHTRINH: "route",
  FLIGHTDATE: "flightDate",
  DATE: "flightDate",
  NGAYBAY: "flightDate",
  NGAYKHOIHANH: "flightDate",
  FLIGHTTIME: "flightTime",
  TIME: "flightTime",
  GIOBAY: "flightTime",
  SEATCLASS: "seatClass",
  SEAT: "seatClass",
  HANGVE: "seatClass",
  HANGGHE: "seatClass",
  BAGGAGE: "baggage",
  HANHLY: "baggage",
  TICKETQUANTITY: "ticketQuantity",
  QUANTITY: "ticketQuantity",
  QTY: "ticketQuantity",
  SOLUONG: "ticketQuantity",
  SL: "ticketQuantity",
  UNITPRICE: "unitPrice",
  DONGIA: "unitPrice",
  GIAVE: "unitPrice",
  BASEFARE: "unitPrice",
  TAXESANDFEES: "taxesAndFees",
  TAXES: "taxesAndFees",
  THUEPHUPHI: "taxesAndFees",
  THUE: "taxesAndFees",
  PHUPHI: "taxesAndFees",
  SERVICEFEE: "serviceFee",
  PHIDICHVU: "serviceFee",
  AMOUNT: "amount",
  TONGTIEN: "amount",
  SOTIEN: "amount",
  TOTAL: "amount",
  THANHTIEN: "amount",
  MESSAGE: "message",
  MSG: "message",
  NOIDUNG: "message",
  NOIDUNGCK: "message",
  MOTA: "message",
  NOTES: "notes",
  GHICHU: "notes",
};

interface RawMappedFields {
  invoiceNumber: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  bookingCode: string;
  passengerName: string;
  passengerId: string;
  passengerPhone: string;
  passengerEmail: string;
  airline: string;
  origin: string;
  destination: string;
  flightNumber: string;
  route: string;
  flightDate: string;
  flightTime: string;
  seatClass: string;
  baggage: string;
  ticketQuantity: string;
  unitPrice: string;
  taxesAndFees: string;
  serviceFee: string;
  amount: string;
  message: string;
  notes: string;
}

export function getDefaultNumberingConfig(): BatchNumberingConfig {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}`;
  return {
    prefix: `VE-${ym}-`,
    startNumber: 1,
    padding: 4,
  };
}

export function formatSequentialInvoiceNumber(
  index: number,
  config: BatchNumberingConfig
): string {
  const safeStart = Math.max(1, Math.trunc(config.startNumber) || 1);
  const safePadding = Math.min(8, Math.max(1, Math.trunc(config.padding) || 4));
  const seq = String(safeStart + index).padStart(safePadding, "0");
  return `${config.prefix}${seq}`;
}

export function formatAutoBookingCode(index: number, startNumber: number): string {
  const safeStart = Math.max(1, Math.trunc(startNumber) || 1);
  return `PNR${String(safeStart + index).padStart(3, "0")}`;
}

export function resolveBankCode(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";

  const exactByCode = BANKS.find(
    (bank) => bank.code.toLowerCase() === trimmed.toLowerCase()
  );
  if (exactByCode) return exactByCode.code;

  const normalized = normalizeKey(trimmed);
  if (BANK_ALIAS_MAP[normalized]) {
    return BANK_ALIAS_MAP[normalized];
  }

  const byName = BANKS.find((bank) => normalizeKey(bank.name) === normalized);
  return byName ? byName.code : "";
}

/**
 * Parses CSV text (RFC-4180 compliant: supports UTF-8 BOM, quoted values, escaped quotes "", CRLF/LF).
 */
export function parseCsvRows(csvText: string): string[][] {
  const text = csvText.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentCell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      currentRow.push(currentCell.trim());
      currentCell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") {
        i++;
      }
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell !== "")) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = "";
    } else {
      currentCell += ch;
    }
  }

  currentRow.push(currentCell.trim());
  if (currentRow.some((cell) => cell !== "")) {
    rows.push(currentRow);
  }

  return rows;
}

export function buildRowQrValue(
  row: Pick<BatchInvoiceRow, "bankCode" | "accountNumber" | "accountName" | "amount" | "message">
): string {
  const built = buildVietQrPayload({
    bankCode: row.bankCode,
    accountNumber: row.accountNumber,
    accountName: row.accountName,
    amount: parseVndAmount(row.amount),
    message: row.message,
  });
  return built.valid ? built.payload : "";
}

export function parseBatchInvoicesFromCsv(
  csvText: string,
  options: ParseBatchOptions
): BatchInvoiceRow[] {
  const matrix = parseCsvRows(csvText);
  if (matrix.length < 2) return [];

  const [headerRow, ...dataRows] = matrix;
  const limitedDataRows = dataRows.slice(0, MAX_BATCH_CSV_ROWS);
  const columnMap = new Map<number, keyof RawMappedFields>();

  headerRow.forEach((header, idx) => {
    const field = HEADER_FIELD_MAP[normalizeKey(header)];
    if (field) {
      columnMap.set(idx, field);
    }
  });

  if (columnMap.size === 0) {
    return [];
  }

  const defaultBankCode = resolveBankCode(options.defaultBankCode || "");
  const defaultAccountNumber = (options.defaultAccountNumber || "").replace(/[^A-Za-z0-9]/g, "");
  const defaultAccountName = toUpperCaseNoAccent(options.defaultAccountName || "");

  const existingInvoiceSet = new Set(
    (options.existingInvoiceNumbers || []).map((n) => n.trim().toUpperCase()).filter(Boolean)
  );
  const seenInvoiceNumbers = new Set<string>();
  const seenBookingCodes = new Set<string>();

  return limitedDataRows.map((cells, index) => {
    const raw: RawMappedFields = {
      invoiceNumber: "",
      bankCode: "",
      accountNumber: "",
      accountName: "",
      bookingCode: "",
      passengerName: "",
      passengerId: "",
      passengerPhone: "",
      passengerEmail: "",
      airline: "",
      origin: "",
      destination: "",
      flightNumber: "",
      route: "",
      flightDate: "",
      flightTime: "",
      seatClass: "",
      baggage: "",
      ticketQuantity: "",
      unitPrice: "",
      taxesAndFees: "",
      serviceFee: "",
      amount: "",
      message: "",
      notes: "",
    };

    columnMap.forEach((field, colIdx) => {
      raw[field] = cells[colIdx] ?? "";
    });

    const cellErrors: BatchCellError[] = [];

    const bankInput = sanitizeCsvTextValue(raw.bankCode);
    const resolvedBank = bankInput ? resolveBankCode(bankInput) : defaultBankCode;
    if (!resolvedBank) {
      cellErrors.push({ column: "Ngân hàng (bankCode)", message: "Thiếu hoặc sai mã BIN ngân hàng" });
    }

    const rawAccount = sanitizeCsvTextValue(raw.accountNumber) || defaultAccountNumber;
    const cleanAccountNumber = rawAccount.replace(/[^A-Za-z0-9]/g, "");
    if (!cleanAccountNumber || cleanAccountNumber.length > 19) {
      cellErrors.push({
        column: "Số tài khoản (accountNumber)",
        message: "Số tài khoản phải từ 1–19 ký tự",
      });
    }

    const cleanAccountName = toUpperCaseNoAccent(
      sanitizeCsvTextValue(raw.accountName) || defaultAccountName
    );
    const hasExplicitBookingCode = Boolean(sanitizeCsvTextValue(raw.bookingCode));
    const bookingCode = hasExplicitBookingCode
      ? sanitizeCsvTextValue(raw.bookingCode).toUpperCase()
      : formatAutoBookingCode(index, options.numbering.startNumber);

    const hasExplicitInvoiceNumber = Boolean(sanitizeCsvTextValue(raw.invoiceNumber));
    const invoiceNumber = hasExplicitInvoiceNumber
      ? sanitizeCsvTextValue(raw.invoiceNumber).toUpperCase()
      : formatSequentialInvoiceNumber(index, options.numbering);

    if (raw.ticketQuantity.trim().startsWith("-")) {
      cellErrors.push({ column: "Số lượng (ticketQuantity)", message: "Số lượng vé không được âm" });
    }
    const qtyNum = Math.min(999, Math.max(1, parseInt(raw.ticketQuantity.replace(/\D/g, ""), 10) || 1));
    const ticketQuantity = String(qtyNum);

    if (raw.unitPrice.trim().startsWith("-")) {
      cellErrors.push({ column: "Đơn giá (unitPrice)", message: "Đơn giá không được âm" });
    }
    if (raw.taxesAndFees.trim().startsWith("-")) {
      cellErrors.push({ column: "Thuế & phụ phí (taxesAndFees)", message: "Thuế và phụ phí không được âm" });
    }
    if (raw.serviceFee.trim().startsWith("-")) {
      cellErrors.push({ column: "Phí dịch vụ (serviceFee)", message: "Phí dịch vụ không được âm" });
    }
    if (raw.amount.trim().startsWith("-")) {
      cellErrors.push({ column: "Tổng tiền (amount)", message: "Tổng tiền không được âm" });
    }

    const unitPriceFormatted = formatVndInput(raw.unitPrice);
    const taxesFormatted = formatVndInput(raw.taxesAndFees);
    const serviceFeeFormatted = formatVndInput(raw.serviceFee);
    const totals = calculateInvoiceTotals({
      ticketQuantity,
      unitPrice: unitPriceFormatted,
      taxesAndFees: taxesFormatted,
      serviceFee: serviceFeeFormatted,
      amount: raw.amount,
    });
    const amountFormatted = totals.finalTotal > 0 ? formatVndInput(String(totals.finalTotal)) : "";

    const flightDate = sanitizeCsvTextValue(raw.flightDate);
    if (flightDate && !isValidIsoDate(flightDate)) {
      cellErrors.push({
        column: "Ngày bay (flightDate)",
        message: "Định dạng ngày phải là YYYY-MM-DD",
      });
    }

    const flightTime = sanitizeCsvTextValue(raw.flightTime);
    if (flightTime && !isValidTime24h(flightTime)) {
      cellErrors.push({
        column: "Giờ bay (flightTime)",
        message: "Định dạng giờ phải là HH:mm",
      });
    }

    const passengerEmail = sanitizeCsvTextValue(raw.passengerEmail);
    if (passengerEmail && !isValidEmailFormat(passengerEmail)) {
      cellErrors.push({
        column: "Email (passengerEmail)",
        message: "Email không đúng định dạng",
      });
    }

    const passengerPhone = sanitizeCsvTextValue(raw.passengerPhone);
    if (passengerPhone && !isValidPhoneFormat(passengerPhone)) {
      cellErrors.push({
        column: "Điện thoại (passengerPhone)",
        message: "Số điện thoại phải gồm 8–15 chữ số",
      });
    }

    let isDuplicate = false;
    const normInv = invoiceNumber.toUpperCase();
    if (seenInvoiceNumbers.has(normInv) || existingInvoiceSet.has(normInv)) {
      isDuplicate = true;
      cellErrors.push({
        column: "Số hóa đơn (invoiceNumber)",
        message: `Trùng số hóa đơn ${invoiceNumber}`,
      });
    }
    seenInvoiceNumbers.add(normInv);

    if (hasExplicitBookingCode) {
      const normPnr = bookingCode.toUpperCase();
      if (seenBookingCodes.has(normPnr)) {
        isDuplicate = true;
        cellErrors.push({
          column: "Mã đặt chỗ (bookingCode)",
          message: `Trùng mã đặt chỗ PNR ${bookingCode} trong tệp CSV`,
        });
      }
      seenBookingCodes.add(normPnr);
    }

    const flightNumber = sanitizeCsvTextValue(raw.flightNumber).toUpperCase();
    const rawRoute = sanitizeCsvTextValue(raw.route).toUpperCase();
    const parsedEndpoints = splitRouteEndpoints(rawRoute);
    const origin = (sanitizeCsvTextValue(raw.origin) || parsedEndpoints.origin).toUpperCase();
    const destination = (sanitizeCsvTextValue(raw.destination) || parsedEndpoints.destination).toUpperCase();
    const route = rawRoute || joinRouteEndpoints(origin, destination);

    const message = normalizeTransferMessage(
      sanitizeCsvTextValue(raw.message) ||
        `THANH TOAN VE ${flightNumber ? `${flightNumber} ` : ""}${bookingCode}`.trim()
    );

    const baseRow = {
      rowIndex: index + 1,
      invoiceNumber,
      hasExplicitInvoiceNumber,
      bookingCode,
      hasExplicitBookingCode,
      bankCode: resolvedBank,
      accountNumber: cleanAccountNumber,
      accountName: cleanAccountName,
      airline: sanitizeCsvTextValue(raw.airline),
      origin,
      destination,
      baggage: sanitizeCsvTextValue(raw.baggage),
      taxesAndFees: taxesFormatted,
      serviceFee: serviceFeeFormatted,
      notes: sanitizeCsvTextValue(raw.notes),
      amount: amountFormatted,
      message,
      passengerName: sanitizeCsvTextValue(raw.passengerName).toUpperCase(),
      passengerId: sanitizeCsvTextValue(raw.passengerId),
      passengerPhone,
      passengerEmail,
      flightNumber,
      route,
      flightDate,
      flightTime,
      seatClass: sanitizeCsvTextValue(raw.seatClass) || "Economy",
      ticketQuantity,
      unitPrice: unitPriceFormatted,
      qrData: "",
      useLocalQR: true,
    };

    const qrValue = cellErrors.length === 0 ? buildRowQrValue(baseRow) : "";
    const errors = cellErrors.map((e) => e.message);

    return {
      ...baseRow,
      qrData: qrValue,
      errors,
      cellErrors,
      isDuplicate,
      status: errors.length > 0 ? "invalid" : "ready",
    };
  });
}

export function reapplyBatchNumbering(
  rows: BatchInvoiceRow[],
  numbering: BatchNumberingConfig
): BatchInvoiceRow[] {
  return rows.map((row, index) => {
    const invoiceNumber = row.hasExplicitInvoiceNumber
      ? row.invoiceNumber
      : formatSequentialInvoiceNumber(index, numbering);
    const bookingCode = row.hasExplicitBookingCode
      ? row.bookingCode
      : formatAutoBookingCode(index, numbering.startNumber);
    return {
      ...row,
      invoiceNumber,
      bookingCode,
    };
  });
}

export function buildSampleBatchCsv(): string {
  const headers = [
    "bankCode",
    "accountNumber",
    "accountName",
    "bookingCode",
    "airline",
    "passengerName",
    "passengerId",
    "passengerPhone",
    "passengerEmail",
    "flightNumber",
    "origin",
    "destination",
    "flightDate",
    "flightTime",
    "seatClass",
    "baggage",
    "ticketQuantity",
    "unitPrice",
    "taxesAndFees",
    "serviceFee",
    "amount",
    "message",
    "notes",
  ];

  const rows = [
    [
      "Vietcombank",
      "1029384756",
      "TRUNG TAM HANG KHONG VIET NAM",
      "",
      "Vietnam Airlines",
      "NGUYEN VAN AN",
      "079092001234",
      "0909123456",
      "nguyenvanan@example.com",
      "VN210",
      "SGN",
      "HAN",
      "2026-12-10",
      "08:30",
      "Economy",
      "7kg xách tay + 23kg ký gửi",
      "2",
      "1600000",
      "400000",
      "100000",
      "3700000",
      "THANH TOAN VE VN210",
      "Xuất vé ngay sau đối soát",
    ],
    [
      "970407",
      "19034567890",
      "TRUNG TAM HANG KHONG VIET NAM",
      "VN9M41",
      "Vietnam Airlines",
      "TRAN THI MINH",
      "001095004567",
      "0912345678",
      "minhtran@example.com",
      "VN124",
      "HAN",
      "DAD",
      "2026-12-11",
      "14:15",
      "Business",
      "18kg xách tay + 40kg ký gửi",
      "1",
      "3800000",
      "350000",
      "50000",
      "",
      "",
      "",
    ],
    [
      "MB Bank",
      "0888999777",
      "TRUNG TAM HANG KHONG VIET NAM",
      "",
      "Vietjet Air",
      "LE HOANG NAM",
      "048090007891",
      "0988776655",
      "namle@example.com",
      "VJ156",
      "SGN",
      "PQC",
      "2026-12-12",
      "10:45",
      "Economy",
      "7kg xách tay",
      "3",
      "1100000",
      "450000",
      "0",
      "3750000",
      "THANH TOAN VE VJ156",
      "",
    ],
    [
      "BIDV",
      "3141000123456",
      "TRUNG TAM HANG KHONG VIET NAM",
      "QH72B",
      "Bamboo Airways",
      "PHAM THU HA",
      "036193008812",
      "0977112233",
      "thuha@example.com",
      "QH204",
      "HAN",
      "SGN",
      "2026-12-14",
      "17:20",
      "Premium Economy",
      "7kg xách tay + 20kg ký gửi",
      "1",
      "2300000",
      "300000",
      "50000",
      "2650000",
      "",
      "Ưu tiên chọn ghế gần cửa sổ",
    ],
  ];

  return `\uFEFF${[headers, ...rows].map((r) => r.map(escapeCsvCellForExport).join(",")).join("\r\n")}`;
}
