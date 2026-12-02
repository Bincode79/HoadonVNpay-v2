import { useMemo, useState, type ChangeEvent } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  AlertCircle,
  ClipboardList,
  Columns2,
  CreditCard,
  Eye,
  FileSpreadsheet,
  FileText,
  History,
  Landmark,
  Loader2,
  Maximize2,
  PanelRight,
  Plane,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Trash2,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { BANKS } from "@/data/banks";
import { toUpperCaseNoAccent, displayAmount } from "@/lib/string-utils";
import { formatVndCurrency, formatVndInput, formatVndWithCursor } from "@/lib/currency";
import type { ParsedVietQrPayee } from "@/lib/vietqr-parser";
import type { SavedInvoice } from "@/lib/invoice-history";
import {
  AIRLINE_CARRIERS,
  BAGGAGE_OPTIONS,
  INVOICE_STATUS_LABELS,
  SEAT_CLASSES,
  createClientItemId,
  type FlightSegment,
  type InvoicePaymentStatus,
  type InvoiceValidationResult,
  type PassengerItem,
} from "@/lib/invoice-types";
import { RecentInvoicesSection } from "@/components/RecentInvoicesSection";
import { AirlineInvoiceSheet } from "@/components/AirlineInvoice";
import { InvoiceLivePreviewModal } from "@/components/InvoiceLivePreviewModal";
import { QrScannerDialog } from "@/components/QrScannerDialog";
import { BankAccountsDialog } from "@/components/BankAccountsDialog";
import bannerLogo from "@/assets/vnpay-vietqr-banner.png";

const MAX_ACCOUNT_LENGTH = 19;

interface QRFormProps {
  invoiceNumber: string;
  setInvoiceNumber: (v: string) => void;
  onAutoInvoiceNumber: () => void;
  bankCode: string;
  setBankCode: (v: string) => void;
  accountNumber: string;
  setAccountNumber: (v: string) => void;
  accountName: string;
  setAccountName: (v: string) => void;
  amount: string;
  setAmount: (v: string) => void;
  amountManuallyEdited: boolean;
  onSyncComputedAmount: () => void;
  computedTotal: number;
  fareSubtotal: number;
  message: string;
  setMessage: (v: string) => void;
  normalizedTransferMsg: string;
  bookingCode: string;
  setBookingCode: (v: string) => void;
  airline: string;
  setAirline: (v: string) => void;
  origin: string;
  setOrigin: (v: string) => void;
  destination: string;
  setDestination: (v: string) => void;
  baggage: string;
  setBaggage: (v: string) => void;
  taxesAndFees: string;
  setTaxesAndFees: (v: string) => void;
  serviceFee: string;
  setServiceFee: (v: string) => void;
  notes: string;
  setNotes: (v: string) => void;
  extraPassengers: PassengerItem[];
  setExtraPassengers: (items: PassengerItem[]) => void;
  extraSegments: FlightSegment[];
  setExtraSegments: (items: FlightSegment[]) => void;
  allPassengers?: PassengerItem[];
  allSegments?: FlightSegment[];
  passengerName: string;
  setPassengerName: (v: string) => void;
  passengerId: string;
  setPassengerId: (v: string) => void;
  passengerPhone: string;
  setPassengerPhone: (v: string) => void;
  passengerEmail: string;
  setPassengerEmail: (v: string) => void;
  flightNumber: string;
  setFlightNumber: (v: string) => void;
  route: string;
  flightDate: string;
  setFlightDate: (v: string) => void;
  flightTime: string;
  setFlightTime: (v: string) => void;
  seatClass: string;
  setSeatClass: (v: string) => void;
  ticketQuantity: string;
  setTicketQuantity: (v: string) => void;
  unitPrice: string;
  setUnitPrice: (v: string) => void;
  isLoading: boolean;
  onGenerate: () => void;
  qrValue: string;
  validation: InvoiceValidationResult;
  showValidationErrors: boolean;
  editingInvoiceId?: string;
  editingVersion?: number;
  editingPaymentStatus: InvoicePaymentStatus;
  revisionReason: string;
  setRevisionReason: (v: string) => void;
  onCancelEditing: () => void;
  onToggleInvoiceView?: () => void;
  onOpenBatchMode?: () => void;
  restoredDraftAt?: string | null;
  lastDraftSavedAt?: string | null;
  onDismissRestoredBanner?: () => void;
  onClearDraft?: () => void;
  recentInvoices: SavedInvoice[];
  onOpenRecentInvoice: (invoice: SavedInvoice) => void;
  onEditRecentInvoice: (invoice: SavedInvoice) => void;
  onCloneRecentInvoice: (invoice: SavedInvoice) => void;
  onReconcileInvoice: (id: string, refCode: string) => void;
  onDeleteRecentInvoice: (id: string) => void;
  onClearRecentInvoices: () => void;
  onImportBackup: (invoices: SavedInvoice[]) => void;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-red-600 dark:text-red-400">
      <AlertCircle className="h-3 w-3 shrink-0" />
      <span>{message}</span>
    </p>
  );
}

export function QRForm({
  invoiceNumber,
  setInvoiceNumber,
  onAutoInvoiceNumber,
  bankCode,
  setBankCode,
  accountNumber,
  setAccountNumber,
  accountName,
  setAccountName,
  amount,
  setAmount,
  amountManuallyEdited,
  onSyncComputedAmount,
  computedTotal,
  fareSubtotal,
  message,
  setMessage,
  normalizedTransferMsg,
  bookingCode,
  setBookingCode,
  airline,
  setAirline,
  origin,
  setOrigin,
  destination,
  setDestination,
  baggage,
  setBaggage,
  taxesAndFees,
  setTaxesAndFees,
  serviceFee,
  setServiceFee,
  notes,
  setNotes,
  extraPassengers,
  setExtraPassengers,
  extraSegments,
  setExtraSegments,
  allPassengers,
  allSegments,
  passengerName,
  setPassengerName,
  passengerId,
  setPassengerId,
  passengerPhone,
  setPassengerPhone,
  passengerEmail,
  setPassengerEmail,
  flightNumber,
  setFlightNumber,
  route,
  flightDate,
  setFlightDate,
  flightTime,
  setFlightTime,
  seatClass,
  setSeatClass,
  ticketQuantity,
  setTicketQuantity,
  unitPrice,
  setUnitPrice,
  isLoading,
  onGenerate,
  qrValue,
  validation,
  showValidationErrors,
  editingInvoiceId,
  editingVersion,
  editingPaymentStatus,
  revisionReason,
  setRevisionReason,
  onCancelEditing,
  onToggleInvoiceView,
  onOpenBatchMode,
  restoredDraftAt = null,
  lastDraftSavedAt = null,
  onDismissRestoredBanner,
  onClearDraft,
  recentInvoices,
  onOpenRecentInvoice,
  onEditRecentInvoice,
  onCloneRecentInvoice,
  onReconcileInvoice,
  onDeleteRecentInvoice,
  onClearRecentInvoices,
  onImportBackup,
}: QRFormProps) {
  const [previewLayout, setPreviewLayout] = useState<"compact" | "split">("compact");
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);
  const selectedBank = useMemo(() => BANKS.find((b) => b.code === bankCode), [bankCode]);

  const canGenerate = Boolean(bankCode && accountNumber.trim() && qrValue && !isLoading);
  const showQRPreview = Boolean(bankCode && accountNumber && qrValue);

  const qty = Math.max(parseInt(ticketQuantity, 10) || 1, 1);
  const amountNum = Number((amount || "").replace(/\D/g, "")) || 0;
  const displayTotal = amountNum > 0 ? amountNum : computedTotal;

  const handleVndChange =
    (setter: (value: string) => void) => (e: ChangeEvent<HTMLInputElement>) => {
      const inputEl = e.currentTarget;
      const { formatted, cursorPosition } = formatVndWithCursor(
        inputEl.value,
        inputEl.selectionStart
      );
      setter(formatted);
      if (cursorPosition !== null) {
        requestAnimationFrame(() => {
          if (document.activeElement === inputEl) {
            inputEl.setSelectionRange(cursorPosition, cursorPosition);
          }
        });
      }
    };

  const fillSampleInvoice = () => {
    const today = new Date();
    today.setDate(today.getDate() + 3);
    const isoDate = today.toISOString().split("T")[0];

    onAutoInvoiceNumber();
    setBookingCode("VN8K92");
    setAirline("Vietnam Airlines");
    setOrigin("SGN");
    setDestination("HAN");
    setFlightNumber("VN210");
    setFlightDate(isoDate);
    setFlightTime("08:30");
    setSeatClass("Economy");
    setBaggage("7kg xách tay + 23kg ký gửi");
    setTicketQuantity("2");
    setUnitPrice(formatVndInput("1600000"));
    setTaxesAndFees(formatVndInput("400000"));
    setServiceFee(formatVndInput("100000"));
    if (amountManuallyEdited) {
      setAmount(formatVndInput("3700000"));
    }
    setPassengerName("NGUYEN VAN AN");
    setPassengerId("079092001234");
    setPassengerPhone("0909123456");
    setPassengerEmail("nguyenvanan@example.com");
    setBankCode("970436");
    setAccountNumber("1029384756");
    setAccountName("TRUNG TAM HANG KHONG VIET NAM");
    setMessage("THANH TOAN VE VN210 VN8K92");
    setNotes("Xuất vé điện tử qua email ngay sau khi đối soát giao dịch VietQR.");
  };

  const handleImportScannedPayee = (payee: ParsedVietQrPayee) => {
    setBankCode(payee.bankCode);
    setAccountNumber(payee.accountNumber);
    if (payee.accountName) {
      setAccountName(payee.accountName);
    }
    if (payee.amount) {
      setAmount(formatVndInput(payee.amount));
    }
    if (payee.message) {
      setMessage(payee.message);
    }
    const matchedBank = BANKS.find((b) => b.code === payee.bankCode);
    toast.success(
      `Đã nhập thông tin ${matchedBank?.name || payee.bankCode} · ${payee.accountNumber}`
    );
  };

  const addExtraPassenger = () => {
    const nextList = [
      ...extraPassengers,
      {
        id: createClientItemId("pax"),
        fullName: "",
        documentId: "",
        phone: "",
        email: "",
        baggage,
      },
    ];
    setExtraPassengers(nextList);
    setTicketQuantity(String(nextList.length + 1));
  };

  const updateExtraPassenger = (id: string, patch: Partial<PassengerItem>) => {
    setExtraPassengers(
      extraPassengers.map((p) => (p.id === id ? { ...p, ...patch } : p))
    );
  };

  const removeExtraPassenger = (id: string) => {
    const nextList = extraPassengers.filter((p) => p.id !== id);
    setExtraPassengers(nextList);
    setTicketQuantity(String(Math.max(1, nextList.length + 1)));
  };

  const addExtraSegment = () => {
    setExtraSegments([
      ...extraSegments,
      {
        id: createClientItemId("seg"),
        airline,
        flightNumber: "",
        origin: destination || "",
        destination: origin || "",
        departureDate: flightDate,
        departureTime: "",
        seatClass,
        baggage,
      },
    ]);
  };

  const updateExtraSegment = (id: string, patch: Partial<FlightSegment>) => {
    setExtraSegments(
      extraSegments.map((s) => (s.id === id ? { ...s, ...patch } : s))
    );
  };

  const removeExtraSegment = (id: string) => {
    setExtraSegments(extraSegments.filter((s) => s.id !== id));
  };

  const getErr = (key: string) => (showValidationErrors ? validation.errors[key] : undefined);

  return (
    <div className="min-h-dvh bg-[#EDF1F6] dark:bg-gray-950 py-4 px-3.5 sm:py-7 sm:px-6">
      <div
        className={`mx-auto w-full space-y-4 transition-[max-width] duration-200 ${
          previewLayout === "split" ? "max-w-[1440px]" : "max-w-6xl"
        }`}
      >
        {/* Top Workspace Bar */}
        <header className="overflow-hidden rounded-xl border border-[#CBD7E4] bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="h-1 w-full bg-gradient-to-r from-[#002855] via-[#005BAC] to-[#D4A017]" />
          <div className="flex flex-col gap-3 px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#D4A017] bg-[#002855]">
                <Plane className="h-5 w-5 text-[#FFD700]" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#005BAC] dark:text-blue-400">
                  Trung tâm Hàng không Việt Nam · Chứng từ VietQR
                </p>
                <h1 className="mt-0.5 text-base font-bold tracking-tight text-[#0F172A] dark:text-gray-100 sm:text-lg [text-wrap:balance]">
                  Quản lý &amp; lập hóa đơn thanh toán vé máy bay
                </h1>
              </div>
            </div>

            <nav
              aria-label="Điều hướng thao tác chính"
              className="flex flex-wrap items-center gap-2 self-start lg:self-auto"
            >
              {onOpenBatchMode && (
                <button
                  type="button"
                  onClick={onOpenBatchMode}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#005BAC]/30 bg-[#EEF5FC] px-3 text-xs font-semibold text-[#002855] hover:bg-[#E1EEFB] dark:border-blue-700/60 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-900/50 whitespace-nowrap"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Nhập CSV hàng loạt
                </button>
              )}
              <a
                href="#recent-invoices"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CBD7E4] bg-white px-3 text-xs font-medium text-[#0F172A] hover:bg-[#F7F9FC] dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 whitespace-nowrap tabular-nums"
              >
                <History className="h-3.5 w-3.5 text-[#005BAC] dark:text-blue-400" />
                Lịch sử ({recentInvoices.length})
              </a>
              <button
                type="button"
                onClick={fillSampleInvoice}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CBD7E4] bg-[#F7F9FC] px-3 text-xs font-medium text-[#002855] hover:bg-[#EEF3F8] dark:border-gray-700 dark:bg-gray-800 dark:text-blue-300 dark:hover:bg-gray-700 whitespace-nowrap"
              >
                <ClipboardList className="h-3.5 w-3.5" />
                Điền mẫu vé
              </button>
              <div className="hidden shrink-0 rounded-lg bg-white px-2 py-1 sm:block dark:bg-white/95">
                <img
                  src={bannerLogo}
                  alt="VNPAY × VietQR"
                  className="h-7 w-auto max-w-[160px] object-contain"
                />
              </div>
            </nav>
          </div>
        </header>

        {/* Live Preview & Draft Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#CBD7E4] bg-white px-4 py-2.5 shadow-sm sm:px-5 dark:border-gray-800 dark:bg-gray-900">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569] dark:text-gray-300">
            <Eye className="h-4 w-4 shrink-0 text-[#005BAC] dark:text-blue-400" />
            <span className="font-semibold text-[#0F172A] dark:text-gray-100">
              Xem trước trực tiếp
            </span>
            <span className="hidden text-[#64748B] dark:text-gray-400 sm:inline">
              · Cập nhật bố cục ngay khi nhập liệu
            </span>
            {lastDraftSavedAt && (
              <span className="text-[#64748B] dark:text-gray-400 tabular-nums">
                · Tự lưu lúc{" "}
                {new Date(lastDraftSavedAt).toLocaleTimeString("vi-VN", {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-[#CBD7E4] bg-[#F7F9FC] p-0.5 dark:border-gray-700 dark:bg-gray-800">
              <button
                type="button"
                onClick={() => setPreviewLayout("compact")}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  previewLayout === "compact"
                    ? "bg-white text-[#002855] shadow-sm dark:bg-gray-900 dark:text-blue-300"
                    : "text-[#64748B] hover:text-[#0F172A] dark:text-gray-400 dark:hover:text-gray-200"
                }`}
              >
                <PanelRight className="h-3.5 w-3.5" />
                Xem gọn
              </button>
              <button
                type="button"
                onClick={() => setPreviewLayout("split")}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  previewLayout === "split"
                    ? "bg-white text-[#002855] shadow-sm dark:bg-gray-900 dark:text-blue-300"
                    : "text-[#64748B] hover:text-[#0F172A] dark:text-gray-400 dark:hover:text-gray-200"
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" />
                Song song toàn hóa đơn
              </button>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsPreviewModalOpen(true)}
              className="h-8 rounded-lg border-[#CBD7E4] px-3 text-xs font-medium text-[#002855] hover:bg-[#F2F7FC] dark:border-gray-700 dark:text-blue-300 dark:hover:bg-gray-800 whitespace-nowrap"
            >
              <Maximize2 className="mr-1.5 h-3.5 w-3.5" />
              Mở cửa sổ xem trước
            </Button>
          </div>
        </div>

        {/* Controlled Revision Notice when Editing Existing Invoice */}
        {editingInvoiceId && (
          <div className="rounded-xl border border-[#F59E0B]/50 bg-[#FFFBEB] p-4 text-xs dark:border-amber-800/60 dark:bg-amber-950/30">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5">
                <p className="font-bold text-[#92400E] dark:text-amber-300">
                  Đang chỉnh sửa chứng từ {invoiceNumber || bookingCode} · Phiên bản hiện tại v{editingVersion || 1} ({INVOICE_STATUS_LABELS[editingPaymentStatus]})
                </p>
                <p className="text-[#92400E]/90 dark:text-amber-200/80">
                  {editingPaymentStatus === "paid_reconciled"
                    ? "Chứng từ này đã đối soát. Khi lưu điều chỉnh sẽ tạo phiên bản mới (v" + ((editingVersion || 1) + 1) + ") và yêu cầu đối soát lại."
                    : "Mọi thay đổi sẽ được ghi lại thành phiên bản mới trong lịch sử chứng từ."}
                </p>
              </div>
              <button
                type="button"
                onClick={onCancelEditing}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[#D97706]/40 bg-white px-3 text-xs font-semibold text-[#92400E] hover:bg-[#FEF3C7] dark:border-amber-800 dark:bg-gray-900 dark:text-amber-300 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Hủy sửa &amp; lập phiếu mới
              </button>
            </div>
            <div className="mt-2.5 flex flex-col gap-1.5 sm:flex-row sm:items-center">
              <label
                htmlFor="revision-reason-input"
                className="shrink-0 font-semibold text-[#92400E] dark:text-amber-300"
              >
                Lý do điều chỉnh {editingPaymentStatus === "paid_reconciled" ? "*" : "(tùy chọn)"}:
              </label>
              <Input
                id="revision-reason-input"
                value={revisionReason}
                onChange={(e) => setRevisionReason(e.target.value)}
                placeholder="VD: Đổi giờ bay theo yêu cầu hành khách / cập nhật thuế phí..."
                className="h-8 flex-1 rounded-md border-[#FCD34D] bg-white text-xs dark:border-amber-800 dark:bg-gray-900 dark:text-gray-100"
              />
            </div>
          </div>
        )}

        {/* Restored Auto-Saved Draft Notice */}
        {restoredDraftAt && !editingInvoiceId && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-2.5 text-xs text-[#1E3A8A] dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200">
            <p className="font-medium tabular-nums">
              Đã khôi phục tiến độ biểu mẫu từ bản lưu tự động lúc{" "}
              {new Date(restoredDraftAt).toLocaleTimeString("vi-VN", {
                hour: "2-digit",
                minute: "2-digit",
              })}
              .
            </p>
            <div className="flex items-center gap-2">
              {onClearDraft && (
                <button
                  type="button"
                  onClick={onClearDraft}
                  className="inline-flex items-center gap-1 rounded-md border border-[#93C5FD] bg-white px-2.5 py-1 font-medium text-[#1E40AF] hover:bg-[#DBEAFE] dark:border-blue-800 dark:bg-gray-900 dark:text-blue-300 dark:hover:bg-gray-800 whitespace-nowrap"
                >
                  <RotateCcw className="h-3 w-3" />
                  Xóa nháp &amp; làm mới
                </button>
              )}
              {onDismissRestoredBanner && (
                <button
                  type="button"
                  onClick={onDismissRestoredBanner}
                  aria-label="Ẩn thông báo khôi phục"
                  className="rounded-md p-1 text-[#1E40AF] hover:bg-[#DBEAFE] dark:text-blue-300 dark:hover:bg-gray-800"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Main 2-Column Workspace */}
        <div
          className={`grid grid-cols-1 gap-5 lg:items-start ${
            previewLayout === "split"
              ? "lg:grid-cols-[minmax(400px,520px)_minmax(0,1fr)]"
              : "lg:grid-cols-[minmax(0,1fr)_355px]"
          }`}
        >
          {/* Left Column: Complete 16-Field Invoice Form */}
          <div className="overflow-hidden rounded-xl border border-[#CBD7E4] bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900 divide-y divide-[#E3EAF2] dark:divide-gray-800">
            {/* Section 1: Voucher & Flight Itinerary */}
            <section className="p-4 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Plane className="h-4 w-4 text-[#005BAC] dark:text-blue-400" />
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-gray-100">
                    1. Mã chứng từ &amp; hành trình chuyến bay
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={addExtraSegment}
                  className="inline-flex items-center gap-1 rounded-md border border-[#CBD7E4] bg-[#F7F9FC] px-2.5 py-1 text-[11px] font-semibold text-[#002855] hover:bg-[#EEF3F8] dark:border-gray-700 dark:bg-gray-800 dark:text-blue-300 whitespace-nowrap"
                >
                  <Plus className="h-3 w-3" />
                  Thêm chặng bay
                </button>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-1">
                      <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                        Mã hóa đơn
                      </Label>
                      <button
                        type="button"
                        onClick={onAutoInvoiceNumber}
                        className="text-[11px] font-medium text-[#005BAC] hover:underline dark:text-blue-400"
                      >
                        Tạo mã mới
                      </button>
                    </div>
                    <Input
                      value={invoiceNumber}
                      onChange={(e) => setInvoiceNumber(e.target.value.toUpperCase())}
                      placeholder="Tự động khi xuất (VE-...)"
                      className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100 font-mono uppercase"
                      maxLength={24}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                      Mã đặt chỗ (PNR)
                    </Label>
                    <Input
                      value={bookingCode}
                      onChange={(e) => setBookingCode(e.target.value.toUpperCase())}
                      placeholder="VD: VN8K92"
                      className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100 font-mono uppercase"
                      maxLength={12}
                    />
                    <FieldError message={getErr("bookingCode")} />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                      Hãng hàng không
                    </Label>
                    <Select value={airline} onValueChange={setAirline}>
                      <SelectTrigger className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100">
                        <SelectValue placeholder="Chọn hãng bay" />
                      </SelectTrigger>
                      <SelectContent>
                        {AIRLINE_CARRIERS.map((carrier) => (
                          <SelectItem key={carrier} value={carrier}>
                            {carrier}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                      Số hiệu chuyến bay
                    </Label>
                    <Input
                      value={flightNumber}
                      onChange={(e) => setFlightNumber(e.target.value.toUpperCase())}
                      placeholder="VD: VN210"
                      className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100 font-mono uppercase"
                      maxLength={12}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                      Điểm khởi hành
                    </Label>
                    <Input
                      value={origin}
                      onChange={(e) => setOrigin(e.target.value.toUpperCase())}
                      placeholder="VD: SGN"
                      className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100 font-mono uppercase"
                      maxLength={12}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                      Điểm đến
                    </Label>
                    <Input
                      value={destination}
                      onChange={(e) => setDestination(e.target.value.toUpperCase())}
                      placeholder="VD: HAN"
                      className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100 font-mono uppercase"
                      maxLength={12}
                    />
                    <FieldError message={getErr("destination")} />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                      Ngày khởi hành
                    </Label>
                    <Input
                      type="date"
                      value={flightDate}
                      onChange={(e) => setFlightDate(e.target.value)}
                      className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100"
                    />
                    <FieldError message={getErr("flightDate")} />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                      Giờ khởi hành
                    </Label>
                    <Input
                      type="time"
                      value={flightTime}
                      onChange={(e) => setFlightTime(e.target.value)}
                      className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100"
                    />
                    <FieldError message={getErr("flightTime")} />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                      Hạng vé
                    </Label>
                    <Select value={seatClass} onValueChange={setSeatClass}>
                      <SelectTrigger className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100">
                        <SelectValue placeholder="Chọn hạng vé" />
                      </SelectTrigger>
                      <SelectContent>
                        {SEAT_CLASSES.map((cls) => (
                          <SelectItem key={cls} value={cls}>
                            {cls}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                      Hành lý tiêu chuẩn
                    </Label>
                    <Select value={baggage} onValueChange={setBaggage}>
                      <SelectTrigger className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100">
                        <SelectValue placeholder="Chọn hành lý" />
                      </SelectTrigger>
                      <SelectContent>
                        {BAGGAGE_OPTIONS.map((opt) => (
                          <SelectItem key={opt} value={opt}>
                            {opt}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Extra Flight Segments */}
                {extraSegments.length > 0 && (
                  <div className="space-y-2.5 pt-1">
                    {extraSegments.map((seg, idx) => (
                      <div
                        key={seg.id}
                        className="rounded-lg border border-[#CBD7E4] bg-[#F7F9FC] p-3 dark:border-gray-700 dark:bg-gray-800/60"
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-semibold text-[#002855] dark:text-blue-300">
                            Chặng bay #{idx + 2}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeExtraSegment(seg.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 hover:underline dark:text-red-400"
                          >
                            <Trash2 className="h-3 w-3" />
                            Xóa chặng
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
                          <Input
                            value={seg.airline}
                            onChange={(e) =>
                              updateExtraSegment(seg.id, { airline: e.target.value })
                            }
                            placeholder="Hãng bay"
                            className="h-9 text-xs bg-white dark:bg-gray-900"
                          />
                          <Input
                            value={seg.flightNumber}
                            onChange={(e) =>
                              updateExtraSegment(seg.id, {
                                flightNumber: e.target.value.toUpperCase(),
                              })
                            }
                            placeholder="Số hiệu"
                            className="h-9 font-mono text-xs uppercase bg-white dark:bg-gray-900"
                          />
                          <Input
                            value={seg.origin}
                            onChange={(e) =>
                              updateExtraSegment(seg.id, {
                                origin: e.target.value.toUpperCase(),
                              })
                            }
                            placeholder="Điểm đi"
                            className="h-9 font-mono text-xs uppercase bg-white dark:bg-gray-900"
                          />
                          <Input
                            value={seg.destination}
                            onChange={(e) =>
                              updateExtraSegment(seg.id, {
                                destination: e.target.value.toUpperCase(),
                              })
                            }
                            placeholder="Điểm đến"
                            className="h-9 font-mono text-xs uppercase bg-white dark:bg-gray-900"
                          />
                          <Input
                            type="date"
                            value={seg.departureDate}
                            onChange={(e) =>
                              updateExtraSegment(seg.id, { departureDate: e.target.value })
                            }
                            className="h-9 text-xs bg-white dark:bg-gray-900"
                          />
                          <Input
                            type="time"
                            value={seg.departureTime}
                            onChange={(e) =>
                              updateExtraSegment(seg.id, { departureTime: e.target.value })
                            }
                            className="h-9 text-xs bg-white dark:bg-gray-900"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Section 2: Passengers */}
            <section className="p-4 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-[#005BAC] dark:text-blue-400" />
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-gray-100">
                    2. Thông tin hành khách ({extraPassengers.length + 1})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={addExtraPassenger}
                  className="inline-flex items-center gap-1 rounded-md border border-[#CBD7E4] bg-[#F7F9FC] px-2.5 py-1 text-[11px] font-semibold text-[#002855] hover:bg-[#EEF3F8] dark:border-gray-700 dark:bg-gray-800 dark:text-blue-300 whitespace-nowrap"
                >
                  <Plus className="h-3 w-3" />
                  Thêm hành khách
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                    Họ tên hành khách #1
                  </Label>
                  <Input
                    value={passengerName}
                    onChange={(e) => setPassengerName(e.target.value.toUpperCase())}
                    placeholder="VD: NGUYEN VAN AN"
                    className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100 uppercase"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                    CMND / CCCD / Hộ chiếu
                  </Label>
                  <Input
                    value={passengerId}
                    onChange={(e) => setPassengerId(e.target.value)}
                    placeholder="VD: 079092001234"
                    className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100 font-mono tabular-nums"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                    Số điện thoại liên hệ
                  </Label>
                  <Input
                    value={passengerPhone}
                    onChange={(e) => setPassengerPhone(e.target.value)}
                    placeholder="VD: 0909123456"
                    className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100 font-mono tabular-nums"
                  />
                  <FieldError message={getErr("passengerPhone")} />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                    Email nhận vé điện tử
                  </Label>
                  <Input
                    type="email"
                    value={passengerEmail}
                    onChange={(e) => setPassengerEmail(e.target.value)}
                    placeholder="VD: passenger@example.com"
                    className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100"
                  />
                  <FieldError message={getErr("passengerEmail")} />
                </div>
              </div>

              {extraPassengers.length > 0 && (
                <div className="mt-3.5 space-y-2.5">
                  {extraPassengers.map((pax, idx) => (
                    <div
                      key={pax.id}
                      className="rounded-lg border border-[#CBD7E4] bg-[#F7F9FC] p-3 dark:border-gray-700 dark:bg-gray-800/60"
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#002855] dark:text-blue-300">
                          Hành khách #{idx + 2}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeExtraPassenger(pax.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 hover:underline dark:text-red-400"
                        >
                          <Trash2 className="h-3 w-3" />
                          Xóa
                        </button>
                      </div>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                        <Input
                          value={pax.fullName}
                          onChange={(e) =>
                            updateExtraPassenger(pax.id, {
                              fullName: e.target.value.toUpperCase(),
                            })
                          }
                          placeholder="Họ và tên"
                          className="h-9 text-xs uppercase bg-white dark:bg-gray-900"
                        />
                        <Input
                          value={pax.documentId}
                          onChange={(e) =>
                            updateExtraPassenger(pax.id, { documentId: e.target.value })
                          }
                          placeholder="CCCD / Hộ chiếu"
                          className="h-9 font-mono text-xs bg-white dark:bg-gray-900"
                        />
                        <Input
                          value={pax.phone}
                          onChange={(e) =>
                            updateExtraPassenger(pax.id, { phone: e.target.value })
                          }
                          placeholder="Số điện thoại"
                          className="h-9 font-mono text-xs bg-white dark:bg-gray-900"
                        />
                        <Input
                          value={pax.baggage}
                          onChange={(e) =>
                            updateExtraPassenger(pax.id, { baggage: e.target.value })
                          }
                          placeholder="Hành lý"
                          className="h-9 text-xs bg-white dark:bg-gray-900"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Section 3: Fare Breakdown & Notes */}
            <section className="p-4 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-[#005BAC] dark:text-blue-400" />
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-gray-100">
                    3. Giá vé, thuế phụ phí &amp; ghi chú
                  </h2>
                </div>
                <span className="text-xs font-medium text-[#64748B] dark:text-gray-400">
                  Tự động tính tổng không cho phép số âm
                </span>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                      Số lượng vé
                    </Label>
                    <Input
                      type="number"
                      min="1"
                      max="999"
                      value={ticketQuantity}
                      onChange={(e) => setTicketQuantity(e.target.value)}
                      placeholder="1"
                      className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100 font-mono tabular-nums"
                    />
                    <FieldError message={getErr("ticketQuantity")} />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                      Đơn giá vé (VNĐ)
                    </Label>
                    <Input
                      type="text"
                      inputMode="numeric"
                      value={formatVndInput(unitPrice)}
                      onChange={handleVndChange(setUnitPrice)}
                      placeholder="VD: 1.600.000"
                      className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100 font-mono tabular-nums"
                    />
                    <FieldError message={getErr("unitPrice")} />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                      Thuế &amp; phụ phí (VNĐ)
                    </Label>
                    <Input
                      type="text"
                      inputMode="numeric"
                      value={formatVndInput(taxesAndFees)}
                      onChange={handleVndChange(setTaxesAndFees)}
                      placeholder="VD: 400.000"
                      className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100 font-mono tabular-nums"
                    />
                    <FieldError message={getErr("taxesAndFees")} />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                      Phí dịch vụ (VNĐ)
                    </Label>
                    <Input
                      type="text"
                      inputMode="numeric"
                      value={formatVndInput(serviceFee)}
                      onChange={handleVndChange(setServiceFee)}
                      placeholder="VD: 100.000"
                      className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100 font-mono tabular-nums"
                    />
                    <FieldError message={getErr("serviceFee")} />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E3EAF2] bg-[#F7FAFE] px-3.5 py-2.5 text-xs dark:border-gray-800 dark:bg-gray-800/50">
                  <span className="text-[#475569] dark:text-gray-300 tabular-nums">
                    Giá vé ({qty} vé):{" "}
                    <strong className="font-mono text-[#0F172A] dark:text-gray-100">
                      {formatVndCurrency(fareSubtotal)}
                    </strong>{" "}
                    + Thuế/Phí DV:{" "}
                    <strong className="font-mono text-[#0F172A] dark:text-gray-100">
                      {formatVndCurrency(Math.max(0, computedTotal - fareSubtotal))}
                    </strong>
                  </span>
                  <span className="font-mono font-bold text-[#002855] dark:text-blue-300 tabular-nums">
                    Tổng tính toán: {formatVndCurrency(computedTotal)}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                        Tổng thanh toán trên VietQR (VNĐ)
                      </Label>
                      {amountManuallyEdited && computedTotal > 0 && (
                        <button
                          type="button"
                          onClick={onSyncComputedAmount}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#005BAC] hover:underline dark:text-blue-400"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Đồng bộ tổng tính toán
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Input
                        type="text"
                        inputMode="numeric"
                        value={formatVndInput(amount)}
                        onChange={handleVndChange(setAmount)}
                        placeholder="VD: 3.700.000"
                        className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100 font-mono font-semibold tabular-nums pr-14"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-[#005BAC] dark:text-blue-400">
                        VNĐ
                      </span>
                    </div>
                    <FieldError message={getErr("amount")} />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                      Ghi chú trên hóa đơn
                    </Label>
                    <Input
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="VD: Vé không hoàn hủy, xuất vé ngay sau đối soát"
                      className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100"
                      maxLength={240}
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Section 4: VietQR Beneficiary & Transfer Reference */}
            <section className="p-4 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Landmark className="h-4 w-4 text-[#005BAC] dark:text-blue-400" />
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-gray-100">
                    4. Tài khoản nhận thanh toán VietQR
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <BankAccountsDialog
                    currentBankCode={bankCode}
                    currentAccountNumber={accountNumber}
                    currentAccountName={accountName}
                    onSelectAccount={(acc) => {
                      setBankCode(acc.bankCode);
                      setAccountNumber(acc.accountNumber);
                      if (acc.accountName) setAccountName(acc.accountName);
                    }}
                    triggerLabel="Danh bạ TK"
                  />
                  <button
                    type="button"
                    onClick={() => setIsQrScannerOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#005BAC]/30 bg-[#EEF5FC] px-3 py-1.5 text-xs font-semibold text-[#002855] transition-colors hover:bg-[#E1EEFB] dark:border-blue-700/60 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-900/50 whitespace-nowrap"
                  >
                    <ScanLine className="h-3.5 w-3.5" />
                    Quét QR nhận tiền
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                    Ngân hàng thụ hưởng <span className="text-red-500">*</span>
                  </Label>
                  <Select value={bankCode} onValueChange={setBankCode}>
                    <SelectTrigger className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100">
                      <SelectValue placeholder="— Chọn ngân hàng thụ hưởng —">
                        {selectedBank && (
                          <span className="flex items-center gap-2.5 truncate">
                            {selectedBank.logo && (
                              <img src={selectedBank.logo} alt="" className="h-6 w-6 shrink-0 object-contain" />
                            )}
                            <span className="font-semibold text-[#0F172A] dark:text-gray-100">{selectedBank.name}</span>
                            <span className="hidden truncate text-xs text-[#64748B] dark:text-gray-400 sm:inline">
                              · BIN {selectedBank.code} · {selectedBank.fullName}
                            </span>
                          </span>
                        )}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent className="max-h-[340px]">
                      {BANKS.map((bank) => (
                        <SelectItem key={bank.code} value={bank.code}>
                          <span className="flex items-center gap-2.5">
                            {bank.logo && (
                              <img src={bank.logo} alt="" className="h-6 w-6 shrink-0 object-contain" />
                            )}
                            <span className="font-medium text-[13px]">{bank.name}</span>
                            <span className="font-mono text-[11px] text-[#64748B]">{bank.code}</span>
                            <span className="text-xs text-[#64748B] dark:text-gray-400 truncate max-w-[240px]">
                              {bank.fullName}
                            </span>
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError message={getErr("bankCode")} />
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                      Số tài khoản <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value.replace(/[^A-Za-z0-9]/g, ""))}
                      placeholder="VD: 1029384756"
                      className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100 font-mono tabular-nums"
                      maxLength={MAX_ACCOUNT_LENGTH}
                    />
                    <FieldError message={getErr("accountNumber")} />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                      Tên chủ tài khoản
                    </Label>
                    <Input
                      value={accountName}
                      onChange={(e) => setAccountName(toUpperCaseNoAccent(e.target.value))}
                      placeholder="VD: TRUNG TAM HANG KHONG VIET NAM"
                      className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100 uppercase"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                      Nội dung chuyển khoản (tối đa 50 ký tự ASCII chuẩn VietQR)
                    </Label>
                    {bookingCode && (
                      <button
                        type="button"
                        onClick={() =>
                          setMessage(
                            `THANH TOAN VE ${flightNumber ? `${flightNumber} ` : ""}${bookingCode}`.trim()
                          )
                        }
                        className="text-[11px] font-medium text-[#005BAC] hover:underline dark:text-blue-400"
                      >
                        Gợi ý theo PNR
                      </button>
                    )}
                  </div>
                  <Input
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="VD: THANH TOAN VE VN210 VN8K92"
                    className="h-10 rounded-lg text-[13px] border-[#CBD7E4] dark:border-gray-700 bg-white dark:bg-gray-800 dark:text-gray-100"
                    maxLength={50}
                  />
                  {normalizedTransferMsg && (
                    <p className="font-mono text-[11px] text-[#64748B] dark:text-gray-400">
                      Chuỗi nhúng QR: {normalizedTransferMsg}
                    </p>
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* Right Column: Live Airline Invoice / QR Preview */}
          {previewLayout === "split" ? (
            <aside className="lg:sticky lg:top-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#CBD7E4] bg-white px-4 py-3 shadow-sm dark:border-gray-800 dark:bg-gray-900">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#005BAC] dark:text-blue-400">
                    Xem trước theo thời gian thực
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-gray-400">
                    Bố cục phiếu xác nhận thanh toán đầy đủ
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsPreviewModalOpen(true)}
                    className="h-9 rounded-lg border-[#CBD7E4] px-3 text-xs font-medium text-[#002855] hover:bg-[#F2F7FC] dark:border-gray-700 dark:text-blue-300 dark:hover:bg-gray-800 whitespace-nowrap"
                  >
                    <Maximize2 className="mr-1.5 h-3.5 w-3.5" />
                    Toàn trang
                  </Button>
                  <Button
                    onClick={onGenerate}
                    disabled={!canGenerate}
                    size="sm"
                    className="h-9 rounded-lg px-3.5 text-xs font-semibold bg-[#002855] dark:bg-blue-700 text-white hover:bg-[#004B87] dark:hover:bg-blue-600 disabled:opacity-45 whitespace-nowrap"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                        Đang xuất...
                      </>
                    ) : (
                      <>
                        <FileText className="w-3.5 h-3.5 mr-1.5" />
                        {editingInvoiceId ? "Lưu phiên bản & QR" : "Xuất hóa đơn & QR"}
                      </>
                    )}
                  </Button>
                </div>
              </div>

              <div className="lg:max-h-[calc(100vh-120px)] lg:overflow-y-auto lg:pr-0.5">
                <AirlineInvoiceSheet
                  bankCode={bankCode}
                  accountNumber={accountNumber}
                  accountName={accountName}
                  amount={amount}
                  message={normalizedTransferMsg}
                  qrValue={qrValue}
                  qrData={qrValue}
                  useLocalQR
                  isLoading={isLoading}
                  isPreview
                  compact
                  invoiceNumber={invoiceNumber}
                  bookingCode={bookingCode}
                  airline={airline}
                  origin={origin}
                  destination={destination}
                  baggage={baggage}
                  taxesAndFees={taxesAndFees}
                  serviceFee={serviceFee}
                  notes={notes}
                  passengers={allPassengers}
                  segments={allSegments}
                  passengerName={passengerName}
                  passengerId={passengerId}
                  passengerPhone={passengerPhone}
                  passengerEmail={passengerEmail}
                  flightNumber={flightNumber}
                  route={route}
                  flightDate={flightDate}
                  flightTime={flightTime}
                  seatClass={seatClass}
                  ticketQuantity={ticketQuantity}
                  unitPrice={unitPrice}
                />
              </div>
            </aside>
          ) : (
            <aside className="lg:sticky lg:top-6 overflow-hidden rounded-xl border border-[#CBD7E4] bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
              <div className="bg-gradient-to-r from-[#002855] to-[#00447C] px-5 py-3.5 text-white">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#FFD700]">
                      Xem trước VietQR EMVCo
                    </p>
                    <h2 className="text-sm font-bold">Phiếu thanh toán vé máy bay</h2>
                  </div>
                  <span className="font-mono text-xs font-bold tracking-wider text-[#FFD700]">
                    {bookingCode || "PNR"}
                  </span>
                </div>
              </div>

              <div className="p-5 flex flex-col items-center">
                {/* Mini Flight Route Preview */}
                <div className="mb-4 w-full rounded-lg border border-[#E3EAF2] bg-[#F7FAFE] px-3.5 py-2.5 dark:border-gray-800 dark:bg-gray-800/50">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-bold text-[#002855] dark:text-blue-300">
                      {route || "CHƯA CHỌN CHẶNG"}
                    </span>
                    <span className="font-mono text-[11px] font-medium text-[#005BAC] dark:text-blue-400">
                      {flightNumber || "Chuyến bay —"}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-[#64748B] dark:text-gray-400">
                    <span className="truncate">{passengerName || "Hành khách"}</span>
                    <span className="shrink-0">{qty} vé · {seatClass}</span>
                  </div>
                </div>

                {/* QR Preview */}
                {showQRPreview ? (
                  <div className="relative w-40 aspect-square">
                    <img
                      src="/qr-frame.png"
                      alt="Khung mã QR VNPAY"
                      className="h-full w-full rounded-lg object-contain"
                    />
                    <div className="absolute inset-x-[19%] top-[19.5%] bottom-[21.5%] flex items-center justify-center bg-white">
                      <QRCodeSVG
                        value={qrValue}
                        size={120}
                        level="H"
                        fgColor="#000000"
                        bgColor="#ffffff"
                        className="h-full w-full object-contain"
                        includeMargin={false}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="flex h-40 w-40 flex-col items-center justify-center rounded-lg border border-dashed border-[#CBD7E4] bg-[#F7F9FC] p-4 text-center dark:border-gray-700 dark:bg-gray-800/60">
                    <QrCode className="h-9 w-9 text-[#94A3B8] dark:text-gray-500" />
                    <p className="mt-2 text-xs font-medium text-[#475569] dark:text-gray-300">
                      Chưa đủ dữ liệu VietQR
                    </p>
                    <p className="mt-1 text-[11px] leading-snug text-[#64748B] dark:text-gray-400">
                      Chọn ngân hàng và nhập STK để tạo mã chuẩn EMVCo
                    </p>
                  </div>
                )}

                {/* Live Summary */}
                <dl className="mt-4 w-full divide-y divide-[#E3EAF2] border-y border-[#E3EAF2] text-xs dark:divide-gray-800 dark:border-gray-800">
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className="text-[#64748B] dark:text-gray-400 shrink-0">Ngân hàng</dt>
                    <dd className="truncate font-medium text-[#0F172A] dark:text-gray-100">
                      {selectedBank ? `${selectedBank.name} (${selectedBank.code})` : "—"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className="text-[#64748B] dark:text-gray-400 shrink-0">Số tài khoản</dt>
                    <dd className="truncate font-mono tabular-nums font-medium text-[#0F172A] dark:text-gray-100">
                      {accountNumber || "—"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className="text-[#64748B] dark:text-gray-400 shrink-0">Tổng thanh toán</dt>
                    <dd className="truncate font-mono tabular-nums font-bold text-[#005BAC] dark:text-blue-400">
                      {displayTotal > 0 ? `${displayAmount(String(displayTotal))} VNĐ` : "Tùy người chuyển"}
                    </dd>
                  </div>
                </dl>

                {/* Actions */}
                <div className="mt-4 w-full space-y-2.5">
                  <Button
                    onClick={onGenerate}
                    disabled={!canGenerate}
                    className="w-full h-10 rounded-lg text-[13px] font-semibold bg-[#002855] dark:bg-blue-700 text-white hover:bg-[#004B87] dark:hover:bg-blue-600 transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Đang xuất hóa đơn...
                      </>
                    ) : (
                      <>
                        <FileText className="w-4 h-4 mr-2" />
                        {editingInvoiceId ? "Lưu phiên bản & mã QR" : "Xuất hóa đơn & mã QR"}
                      </>
                    )}
                  </Button>

                  <Button
                    type="button"
                    onClick={() => setIsPreviewModalOpen(true)}
                    variant="outline"
                    className="w-full h-10 rounded-lg text-[13px] font-medium text-[#002855] dark:text-blue-300 border-[#CBD7E4] dark:border-gray-700 hover:bg-[#F2F7FC] dark:hover:bg-gray-800 transition-colors whitespace-nowrap"
                  >
                    <Eye className="w-4 h-4 mr-2" />
                    Xem trước bố cục hóa đơn
                  </Button>

                  {onToggleInvoiceView && (
                    <Button
                      type="button"
                      onClick={onToggleInvoiceView}
                      variant="outline"
                      className="w-full h-10 rounded-lg text-[13px] font-medium text-[#475569] dark:text-gray-300 border-[#CBD7E4] dark:border-gray-700 hover:bg-[#F2F7FC] dark:hover:bg-gray-800 transition-colors whitespace-nowrap"
                    >
                      <Plane className="w-4 h-4 mr-2" />
                      Chuyển sang trang chứng từ
                    </Button>
                  )}
                </div>
              </div>
            </aside>
          )}
        </div>

        {/* History Management */}
        <RecentInvoicesSection
          invoices={recentInvoices}
          onOpenInvoice={onOpenRecentInvoice}
          onEditInvoice={onEditRecentInvoice}
          onCloneInvoice={onCloneRecentInvoice}
          onReconcileInvoice={onReconcileInvoice}
          onDeleteInvoice={onDeleteRecentInvoice}
          onClearAll={onClearRecentInvoices}
          onImportBackup={onImportBackup}
        />

        <footer className="pb-2 text-center text-xs text-[#64748B] dark:text-gray-500">
          Trung tâm Hàng không Việt Nam · Phiếu xác nhận thanh toán vé máy bay VietQR (không thay thế Hóa đơn GTGT điện tử)
        </footer>
      </div>

      {/* Real-time Full Invoice Preview Modal */}
      <InvoiceLivePreviewModal
        open={isPreviewModalOpen}
        onClose={() => setIsPreviewModalOpen(false)}
        onGenerate={onGenerate}
        canGenerate={canGenerate}
        isLoading={isLoading}
        bankCode={bankCode}
        accountNumber={accountNumber}
        accountName={accountName}
        amount={amount}
        message={normalizedTransferMsg}
        qrValue={qrValue}
        qrData={qrValue}
        useLocalQR
        invoiceNumber={invoiceNumber}
        bookingCode={bookingCode}
        airline={airline}
        origin={origin}
        destination={destination}
        baggage={baggage}
        taxesAndFees={taxesAndFees}
        serviceFee={serviceFee}
        notes={notes}
        passengers={allPassengers}
        segments={allSegments}
        passengerName={passengerName}
        passengerId={passengerId}
        passengerPhone={passengerPhone}
        passengerEmail={passengerEmail}
        flightNumber={flightNumber}
        route={route}
        flightDate={flightDate}
        flightTime={flightTime}
        seatClass={seatClass}
        ticketQuantity={ticketQuantity}
        unitPrice={unitPrice}
      />

      {/* Camera / Upload QR Code Scanner Modal */}
      <QrScannerDialog
        open={isQrScannerOpen}
        onClose={() => setIsQrScannerOpen(false)}
        onImportPayee={handleImportScannedPayee}
      />
    </div>
  );
}