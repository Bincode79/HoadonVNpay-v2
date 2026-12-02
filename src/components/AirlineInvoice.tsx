import { useMemo, useRef, useState, type ComponentType, type ReactNode, type RefObject } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  FileCheck2,
  ImageDown,
  Loader2,
  Plane,
  Printer,
  QrCode,
  RotateCcw,
  ShieldAlert,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { BANKS } from "@/data/banks";
import { displayAmount, generateBookingCode } from "@/lib/string-utils";
import { downloadQrSvgAsPng, exportElementToPdf } from "@/lib/pdf-export";
import {
  calculateInvoiceTotals,
  INVOICE_STATUS_LABELS,
  splitRouteEndpoints,
  type FlightSegment,
  type InvoicePaymentStatus,
  type PassengerItem,
} from "@/lib/invoice-types";
import { buildVietQrPayload } from "@/lib/vietqr-builder";
import { BankAccountsDialog } from "@/components/BankAccountsDialog";
import bannerLogo from "@/assets/vnpay-vietqr-banner.png";

export interface AirlineInvoiceProps {
  bankCode: string;
  accountNumber: string;
  accountName: string;
  amount: string;
  message: string;
  qrValue: string;
  qrData: string;
  useLocalQR: boolean;
  isLoading: boolean;
  onReset: () => void;
  onBackToEdit?: () => void;
  onSwitchToGateway?: () => void;
  onReconcilePayment?: (reconciliationRef: string) => void;
  onMarkAwaitingReconciliation?: () => void;
  passengerName?: string;
  passengerId?: string;
  passengerPhone?: string;
  passengerEmail?: string;
  airline?: string;
  origin?: string;
  destination?: string;
  baggage?: string;
  taxesAndFees?: string;
  serviceFee?: string;
  notes?: string;
  passengers?: PassengerItem[];
  segments?: FlightSegment[];
  flightNumber?: string;
  route?: string;
  flightDate?: string;
  flightTime?: string;
  seatClass?: string;
  bookingCode?: string;
  invoiceNumber?: string;
  ticketQuantity?: string;
  unitPrice?: string;
  paymentStatus?: InvoicePaymentStatus;
  reconciliationRef?: string;
  reconciledAt?: string;
  version?: number;
}

function Section({
  icon: Icon,
  title,
  rightText,
  children,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  rightText?: string;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-lg border border-[#CBD7E4] bg-white dark:border-gray-700 dark:bg-gray-800">
      <div className="flex items-center justify-between gap-2 border-b border-[#E3EAF2] bg-[#F7F9FC] px-4 py-2.5 dark:border-gray-700 dark:bg-gray-800/80">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-[#005BAC] dark:text-blue-300" />
          <h2 className="text-xs font-bold uppercase tracking-[0.06em] text-[#002855] dark:text-blue-300">
            {title}
          </h2>
        </div>
        {rightText && (
          <span className="text-[11px] font-medium text-[#64748B] dark:text-gray-400">
            {rightText}
          </span>
        )}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function Field({
  label,
  value,
  mono = false,
  strong = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
  strong?: boolean;
}) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-medium text-[#64748B] dark:text-gray-400">
        {label}
      </p>
      <p
        className={`mt-0.5 truncate text-[13px] text-[#0F172A] dark:text-gray-100 ${
          mono ? "font-mono tabular-nums" : "font-medium"
        } ${strong ? "text-sm font-bold text-[#002855] dark:text-blue-300" : ""}`}
      >
        {value}
      </p>
    </div>
  );
}

function DetailRow({
  label,
  value,
  mono = false,
  strong = false,
  onCopy,
}: {
  label: string;
  value: string;
  mono?: boolean;
  strong?: boolean;
  onCopy?: () => void;
}) {
  return (
    <div className="grid grid-cols-[118px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5">
      <dt className="text-xs font-medium text-[#64748B] dark:text-gray-400">
        {label}
      </dt>
      <dd
        className={`truncate text-[13px] text-[#0F172A] dark:text-gray-100 ${
          mono ? "font-mono tabular-nums" : "font-medium"
        } ${strong ? "text-sm font-bold text-[#005BAC] dark:text-blue-300 tabular-nums" : ""}`}
      >
        {value}
      </dd>
      {onCopy ? (
        <button
          type="button"
          onClick={onCopy}
          className="no-print inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#005BAC] hover:bg-[#EEF3F8] dark:text-blue-300 dark:hover:bg-gray-700 transition-colors whitespace-nowrap"
          aria-label={`Sao chép ${label}`}
        >
          <Copy className="h-3 w-3" />
          Sao chép
        </button>
      ) : (
        <span />
      )}
    </div>
  );
}

export interface AirlineInvoiceSheetProps {
  bankCode: string;
  accountNumber: string;
  accountName: string;
  amount: string;
  message: string;
  qrValue: string;
  qrData: string;
  useLocalQR: boolean;
  isLoading?: boolean;
  isExportingPdf?: boolean;
  isPreview?: boolean;
  compact?: boolean;
  invoiceRef?: RefObject<HTMLDivElement>;
  onExportPdf?: () => void;
  onReset?: () => void;
  passengerName?: string;
  passengerId?: string;
  passengerPhone?: string;
  passengerEmail?: string;
  airline?: string;
  origin?: string;
  destination?: string;
  baggage?: string;
  taxesAndFees?: string;
  serviceFee?: string;
  notes?: string;
  passengers?: PassengerItem[];
  segments?: FlightSegment[];
  flightNumber?: string;
  route?: string;
  flightDate?: string;
  flightTime?: string;
  seatClass?: string;
  bookingCode?: string;
  invoiceNumber?: string;
  ticketQuantity?: string;
  unitPrice?: string;
  paymentStatus?: InvoicePaymentStatus;
  reconciliationRef?: string;
  reconciledAt?: string;
  version?: number;
}

export function AirlineInvoiceSheet({
  bankCode,
  accountNumber,
  accountName,
  amount,
  message,
  qrValue,
  qrData,
  useLocalQR,
  isLoading = false,
  isExportingPdf = false,
  isPreview = false,
  compact = false,
  invoiceRef,
  onExportPdf,
  onReset,
  passengerName = "",
  passengerId = "",
  passengerPhone = "",
  passengerEmail = "",
  airline = "",
  origin = "",
  destination = "",
  baggage = "",
  taxesAndFees = "",
  serviceFee = "",
  notes = "",
  passengers,
  segments,
  flightNumber = "",
  route = "",
  flightDate = "",
  flightTime = "",
  seatClass = "Economy",
  bookingCode = "",
  invoiceNumber: customInvoiceNumber = "",
  ticketQuantity = "1",
  unitPrice = "",
  paymentStatus = "pending_payment",
  reconciliationRef = "",
  reconciledAt = "",
  version = 1,
}: AirlineInvoiceSheetProps) {
  const qrWrapperRef = useRef<HTMLDivElement>(null);
  const selectedBank = BANKS.find((b) => b.code === bankCode);
  const generatedFallbackCode = useMemo(() => generateBookingCode(), []);
  const displayBookingCode = bookingCode || (isPreview ? "CHƯA NHẬP" : generatedFallbackCode);
  const createdDate = useMemo(
    () => new Date().toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }),
    []
  );
  const createdTimestamp = useMemo(
    () => new Date().toLocaleString("vi-VN"),
    []
  );
  const invoiceNumber = useMemo(() => {
    if (customInvoiceNumber) return customInvoiceNumber;
    const now = new Date();
    const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}`;
    return `VE-${ym}-${displayBookingCode}`;
  }, [customInvoiceNumber, displayBookingCode]);

  const resolvedEndpoints = useMemo(() => {
    const fromRoute = splitRouteEndpoints(route);
    return {
      origin: (origin || fromRoute.origin || "—").toUpperCase(),
      destination: (destination || fromRoute.destination || "—").toUpperCase(),
    };
  }, [origin, destination, route]);

  const effectivePassengers: PassengerItem[] = useMemo(() => {
    if (passengers && passengers.length > 0) {
      return passengers;
    }
    return [
      {
        id: "primary",
        fullName: passengerName || "Khách lẻ",
        documentId: passengerId || "",
        phone: passengerPhone || "",
        email: passengerEmail || "",
        baggage: baggage || "",
      },
    ];
  }, [passengers, passengerName, passengerId, passengerPhone, passengerEmail, baggage]);

  const effectiveSegments: FlightSegment[] = useMemo(() => {
    if (segments && segments.length > 0) {
      return segments;
    }
    return [
      {
        id: "seg-1",
        airline: airline || "",
        flightNumber: flightNumber || "",
        origin: resolvedEndpoints.origin === "—" ? "" : resolvedEndpoints.origin,
        destination: resolvedEndpoints.destination === "—" ? "" : resolvedEndpoints.destination,
        departureDate: flightDate || "",
        departureTime: flightTime || "",
        seatClass: seatClass || "Economy",
        baggage: baggage || "",
      },
    ];
  }, [segments, airline, flightNumber, resolvedEndpoints, flightDate, flightTime, seatClass, baggage]);

  const totals = useMemo(
    () =>
      calculateInvoiceTotals({
        ticketQuantity,
        unitPrice,
        taxesAndFees,
        serviceFee,
        amount,
      }),
    [ticketQuantity, unitPrice, taxesAndFees, serviceFee, amount]
  );

  const formatDisplayDate = (dateStr: string) => {
    if (!dateStr) return "—";
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return dateStr;
    return date.toLocaleDateString("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
  };

  const handleCopy = async (text: string, label: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`Đã sao chép ${label}`);
    } catch {
      toast.error("Không thể sao chép vào clipboard");
    }
  };

  const canonicalEmv = useMemo(
    () =>
      buildVietQrPayload({
        bankCode,
        accountNumber,
        accountName,
        amount: totals.finalTotal,
        message: message || (bookingCode ? `THANH TOAN VE ${bookingCode}` : ""),
      }),
    [bankCode, accountNumber, accountName, totals.finalTotal, message, bookingCode]
  );

  const resolvedQrPayload = useLocalQR
    ? canonicalEmv.valid
      ? canonicalEmv.payload
      : qrValue
    : qrData || (canonicalEmv.valid ? canonicalEmv.payload : qrValue);

  const hasValidQr = Boolean(bankCode && accountNumber && resolvedQrPayload);

  const handleDownloadQrPng = async () => {
    const svgEl = qrWrapperRef.current?.querySelector("svg");
    if (!svgEl) {
      toast.error("Chưa có mã QR hợp lệ để tải xuống");
      return;
    }
    try {
      await downloadQrSvgAsPng(svgEl, `vietqr-${invoiceNumber}.png`);
      toast.success("Đã tải ảnh mã VietQR!");
    } catch {
      toast.error("Không thể xuất ảnh mã QR");
    }
  };

  const statusText = isPreview ? "Xem trước" : INVOICE_STATUS_LABELS[paymentStatus];
  const statusColorClass =
    paymentStatus === "paid_reconciled" && !isPreview
      ? "text-[#86EFAC]"
      : paymentStatus === "cancelled" && !isPreview
        ? "text-[#FCA5A5]"
        : "text-[#FDE68A]";

  const primarySeg = effectiveSegments[0];

  return (
    <div
      ref={invoiceRef}
      aria-busy={isLoading || isExportingPdf}
      className="invoice-print-area overflow-hidden rounded-xl border border-[#CBD7E4] bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900"
    >
      {/* Official Aviation Payment Voucher Header */}
      <div className={`relative bg-gradient-to-r from-[#002855] via-[#00447C] to-[#002855] text-white ${compact ? "px-4 py-4 sm:px-5" : "px-5 py-5 sm:px-7"}`}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[#D4A017] bg-[#001D3D]">
              <Plane className="h-6 w-6 text-[#FFD700]" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FFD700]">
                {airline || "Trung tâm Hàng không Việt Nam"} · Phiếu xác nhận thanh toán
              </p>
              <h1 className="mt-0.5 text-lg font-bold uppercase tracking-[0.04em] sm:text-xl">
                Hóa đơn thanh toán vé máy bay
              </h1>
              <p className="mt-0.5 text-xs text-white/80">
                Air Ticket Payment Confirmation &amp; VietQR Settlement Voucher
                {version > 1 ? ` · Phiên bản v${version}` : ""}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-lg border border-white/20 bg-white/10 px-3.5 py-2.5 text-left sm:min-w-[245px]">
            <div>
              <p className="text-[10px] uppercase tracking-[0.1em] text-white/70">Mã đặt chỗ (PNR)</p>
              <p className="mt-0.5 font-mono text-base font-bold tracking-[0.12em] text-[#FFD700] tabular-nums">
                {displayBookingCode}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-[0.1em] text-white/70">Mã hóa đơn</p>
              <p className="mt-0.5 font-mono text-xs font-semibold text-white tabular-nums">
                {invoiceNumber}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-[0.1em] text-white/70">Ngày lập</p>
              <p className="mt-0.5 font-mono text-xs text-white/90 tabular-nums">{createdDate}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-[0.1em] text-white/70">Trạng thái</p>
              <p className={`mt-0.5 text-xs font-semibold ${statusColorClass}`}>
                {statusText}
              </p>
            </div>
          </div>
        </div>
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-[#D4A017]" />
      </div>

      {/* Primary Flight Itinerary Strip */}
      <div className={`border-b border-[#E3EAF2] bg-[#F7FAFE] dark:border-gray-800 dark:bg-gray-800/40 ${compact ? "px-4 py-3.5 sm:px-5" : "px-5 py-4 sm:px-7"}`}>
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4 sm:gap-6">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B] dark:text-gray-400">
                Điểm khởi hành
              </p>
              <p className="font-mono text-xl font-bold tracking-tight text-[#002855] dark:text-blue-300 sm:text-2xl">
                {primarySeg.origin || "—"}
              </p>
            </div>

            <div className="flex flex-col items-center px-2">
              <span className="font-mono text-[11px] font-bold text-[#005BAC] dark:text-blue-300">
                {primarySeg.flightNumber || "Chuyến bay —"}
              </span>
              <div className="my-1 flex items-center gap-1.5 text-[#94A3B8]">
                <span className="h-px w-8 border-t border-dashed border-[#94A3B8] sm:w-12" />
                <Plane className="h-4 w-4 text-[#005BAC] dark:text-blue-300" />
                <span className="h-px w-8 border-t border-dashed border-[#94A3B8] sm:w-12" />
              </div>
              <span className="text-[10px] font-medium text-[#64748B] dark:text-gray-400">
                {effectiveSegments.length > 1 ? `${effectiveSegments.length} chặng bay` : "Bay thẳng"} · {primarySeg.seatClass || "Economy"}
              </span>
            </div>

            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B] dark:text-gray-400">
                Điểm đến
              </p>
              <p className="font-mono text-xl font-bold tracking-tight text-[#002855] dark:text-blue-300 sm:text-2xl">
                {primarySeg.destination || "—"}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 border-t border-[#E3EAF2] pt-3 dark:border-gray-700 sm:grid-cols-4 md:border-t-0 md:border-l md:pl-5 md:pt-0">
            <Field label="Hãng khai thác" value={primarySeg.airline || airline || "—"} />
            <Field label="Ngày khởi hành" value={formatDisplayDate(primarySeg.departureDate)} />
            <Field label="Giờ khởi hành" value={primarySeg.departureTime || "—"} mono strong />
            <Field label="Hành lý" value={primarySeg.baggage || baggage || "Theo hạng vé"} />
          </div>
        </div>

        {/* Multi-segment itinerary rows when > 1 flight leg */}
        {effectiveSegments.length > 1 && (
          <div className="mt-3 overflow-x-auto rounded-lg border border-[#E3EAF2] bg-white dark:border-gray-700 dark:bg-gray-900">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E3EAF2] bg-[#F7F9FC] text-[10px] font-semibold uppercase text-[#64748B] dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
                  <th className="px-3 py-2">Chặng</th>
                  <th className="px-3 py-2">Hãng / Chuyến bay</th>
                  <th className="px-3 py-2">Hành trình</th>
                  <th className="px-3 py-2">Khởi hành</th>
                  <th className="px-3 py-2">Hạng vé &amp; Hành lý</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3EAF2] dark:divide-gray-800">
                {effectiveSegments.map((seg, idx) => (
                  <tr key={seg.id}>
                    <td className="px-3 py-2 font-mono font-semibold text-[#002855] dark:text-blue-300">
                      #{idx + 1}
                    </td>
                    <td className="px-3 py-2 font-medium text-[#0F172A] dark:text-gray-100">
                      {seg.airline || airline || "—"} · <span className="font-mono">{seg.flightNumber || "—"}</span>
                    </td>
                    <td className="px-3 py-2 font-mono font-semibold text-[#005BAC] dark:text-blue-400">
                      {seg.origin || "—"} → {seg.destination || "—"}
                    </td>
                    <td className="px-3 py-2 font-mono tabular-nums text-[#334155] dark:text-gray-300">
                      {formatDisplayDate(seg.departureDate)} {seg.departureTime ? `· ${seg.departureTime}` : ""}
                    </td>
                    <td className="px-3 py-2 text-[#475569] dark:text-gray-300">
                      {seg.seatClass || seatClass}{seg.baggage ? ` · ${seg.baggage}` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Main Invoice Body */}
      <div className={`space-y-4 ${compact ? "p-4 sm:p-5" : "space-y-5 p-5 sm:p-7"}`}>
        {/* Passenger Details (single or multi-passenger) */}
        <Section
          icon={User}
          title={`Thông tin hành khách (${effectivePassengers.length})`}
          rightText="Electronic Ticket Holder"
        >
          {effectivePassengers.length === 1 ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Field label="Họ và tên hành khách" value={effectivePassengers[0].fullName || "Khách lẻ"} strong />
              <Field label="CMND / CCCD / Hộ chiếu" value={effectivePassengers[0].documentId || "—"} mono />
              <Field label="Số điện thoại" value={effectivePassengers[0].phone || "—"} mono />
              <Field label="Email nhận vé" value={effectivePassengers[0].email || "—"} />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E3EAF2] bg-[#F9FBFD] text-[10px] font-semibold uppercase text-[#64748B] dark:border-gray-700 dark:bg-gray-800/60 dark:text-gray-400">
                    <th className="px-3 py-2 w-10">STT</th>
                    <th className="px-3 py-2">Họ và tên</th>
                    <th className="px-3 py-2">CCCD / Hộ chiếu</th>
                    <th className="px-3 py-2">Điện thoại / Email</th>
                    <th className="px-3 py-2">Hành lý</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3EAF2] dark:divide-gray-700">
                  {effectivePassengers.map((pax, idx) => (
                    <tr key={pax.id}>
                      <td className="px-3 py-2 font-mono text-[#64748B] tabular-nums">{String(idx + 1).padStart(2, "0")}</td>
                      <td className="px-3 py-2 font-semibold text-[#0F172A] dark:text-gray-100">
                        {pax.fullName || `Hành khách #${idx + 1}`}
                      </td>
                      <td className="px-3 py-2 font-mono tabular-nums text-[#334155] dark:text-gray-300">
                        {pax.documentId || "—"}
                      </td>
                      <td className="px-3 py-2 text-[#475569] dark:text-gray-300">
                        {pax.phone || "—"} {pax.email ? `· ${pax.email}` : ""}
                      </td>
                      <td className="px-3 py-2 text-[#475569] dark:text-gray-300">
                        {pax.baggage || baggage || "Theo hạng vé"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        {/* Itemized Fare Breakdown Table */}
        <section className="overflow-hidden rounded-lg border border-[#CBD7E4] bg-white dark:border-gray-700 dark:bg-gray-800">
          <div className="flex items-center justify-between gap-2 border-b border-[#E3EAF2] bg-[#F7F9FC] px-4 py-2.5 dark:border-gray-700 dark:bg-gray-800/80">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#005BAC] dark:text-blue-300" />
              <h2 className="text-xs font-bold uppercase tracking-[0.06em] text-[#002855] dark:text-blue-300">
                Chi tiết giá vé, thuế phí &amp; tổng thanh toán
              </h2>
            </div>
            <span className="text-[11px] font-medium text-[#64748B] dark:text-gray-400">
              Đơn vị tính: VNĐ
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E3EAF2] bg-[#F9FBFD] text-[11px] font-semibold uppercase tracking-[0.05em] text-[#64748B] dark:border-gray-700 dark:bg-gray-800/60 dark:text-gray-400">
                  <th className="px-4 py-2.5 w-12">STT</th>
                  <th className="px-4 py-2.5">Khoản mục dịch vụ</th>
                  <th className="px-4 py-2.5">Chi tiết</th>
                  <th className="px-4 py-2.5 text-right">SL</th>
                  <th className="px-4 py-2.5 text-right">Đơn giá</th>
                  <th className="px-4 py-2.5 text-right">Thành tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3EAF2] text-[13px] dark:divide-gray-700">
                <tr>
                  <td className="px-4 py-3 font-mono text-xs text-[#64748B] tabular-nums">01</td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[#0F172A] dark:text-gray-100">
                      Giá vé máy bay cơ bản {flightNumber ? `· ${flightNumber}` : ""}
                    </p>
                    <p className="mt-0.5 text-xs text-[#64748B] dark:text-gray-400">
                      {airline ? `${airline} · ` : ""}
                      {primarySeg.origin && primarySeg.destination
                        ? `${primarySeg.origin} → ${primarySeg.destination}`
                        : route || "Vận chuyển hành khách"}
                      {flightDate ? ` · Ngày ${formatDisplayDate(flightDate)}` : ""}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-[#334155] dark:text-gray-200">
                    {seatClass || "Economy"}
                    {baggage ? ` · ${baggage}` : ""}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#0F172A] dark:text-gray-100">
                    {totals.ticketQuantity}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#0F172A] dark:text-gray-100">
                    {totals.unitPrice > 0 ? displayAmount(String(totals.unitPrice)) : "—"}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#0F172A] dark:text-gray-100">
                    {totals.fareSubtotal > 0
                      ? displayAmount(String(totals.fareSubtotal))
                      : totals.finalTotal > 0 && totals.taxesAndFees === 0 && totals.serviceFee === 0
                        ? displayAmount(String(totals.finalTotal))
                        : "—"}
                  </td>
                </tr>

                {totals.taxesAndFees > 0 && (
                  <tr>
                    <td className="px-4 py-2.5 font-mono text-xs text-[#64748B] tabular-nums">02</td>
                    <td className="px-4 py-2.5 font-medium text-[#0F172A] dark:text-gray-100">
                      Thuế VAT, lệ phí sân bay &amp; phụ thu nhiên liệu
                    </td>
                    <td className="px-4 py-2.5 text-xs text-[#64748B] dark:text-gray-400">Theo quy định hãng</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">1</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {displayAmount(String(totals.taxesAndFees))}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                      {displayAmount(String(totals.taxesAndFees))}
                    </td>
                  </tr>
                )}

                {totals.serviceFee > 0 && (
                  <tr>
                    <td className="px-4 py-2.5 font-mono text-xs text-[#64748B] tabular-nums">
                      {totals.taxesAndFees > 0 ? "03" : "02"}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-[#0F172A] dark:text-gray-100">
                      Phí dịch vụ xuất vé &amp; hỗ trợ hành trình
                    </td>
                    <td className="px-4 py-2.5 text-xs text-[#64748B] dark:text-gray-400">Phí đại lý / xuất phiếu</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">1</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {displayAmount(String(totals.serviceFee))}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                      {displayAmount(String(totals.serviceFee))}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="border-t border-[#E3EAF2] bg-[#F7F9FC] px-4 py-3 dark:border-gray-700 dark:bg-gray-800/50">
            <div className="ml-auto max-w-sm space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-[#475569] dark:text-gray-300">
                <span>Tổng giá vé ({totals.ticketQuantity} vé)</span>
                <span className="font-mono tabular-nums">
                  {totals.fareSubtotal > 0 ? `${displayAmount(String(totals.fareSubtotal))} VNĐ` : "— VNĐ"}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#475569] dark:text-gray-300">
                <span>Thuế &amp; phụ phí</span>
                <span className="font-mono tabular-nums">
                  {totals.taxesAndFees > 0 ? `${displayAmount(String(totals.taxesAndFees))} VNĐ` : "0 VNĐ"}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#475569] dark:text-gray-300">
                <span>Phí dịch vụ</span>
                <span className="font-mono tabular-nums">
                  {totals.serviceFee > 0 ? `${displayAmount(String(totals.serviceFee))} VNĐ` : "0 VNĐ"}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-[#CBD7E4] pt-2 text-sm font-bold text-[#002855] dark:border-gray-600 dark:text-blue-300">
                <span>TỔNG THANH TOÁN</span>
                <span className="font-mono text-base tabular-nums">
                  {totals.finalTotal > 0 ? `${displayAmount(String(totals.finalTotal))} VNĐ` : "Theo số tiền chuyển"}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Payment Settlement + VietQR Code */}
        <section className="overflow-hidden rounded-lg border border-[#CBD7E4] bg-white dark:border-gray-700 dark:bg-gray-800">
          <div className="flex items-center justify-between gap-2 border-b border-[#E3EAF2] bg-[#F7F9FC] px-4 py-2.5 dark:border-gray-700 dark:bg-gray-800/80">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[#005BAC] dark:text-blue-300" />
              <h2 className="text-xs font-bold uppercase tracking-[0.06em] text-[#002855] dark:text-blue-300">
                Thông tin thanh toán VietQR (EMVCo / NAPAS)
              </h2>
            </div>
            <div className="rounded bg-white px-1.5 py-0.5">
              <img src={bannerLogo} alt="VNPAY × VietQR" className="h-5 w-auto object-contain" />
            </div>
          </div>

          <div className={`grid gap-5 p-4 ${compact ? "xl:grid-cols-[minmax(0,1fr)_220px]" : "lg:grid-cols-[minmax(0,1fr)_240px]"}`}>
            <div className="min-w-0 space-y-3.5">
              <div className="flex items-center gap-3 rounded-lg border border-[#CBD7E4] bg-[#F7F9FC] px-4 py-3 dark:border-gray-700 dark:bg-gray-900/50">
                {selectedBank?.logo && (
                  <img
                    src={selectedBank.logo}
                    alt={selectedBank.name}
                    className="h-10 w-10 shrink-0 rounded-md border border-[#E3EAF2] bg-white object-contain p-1"
                  />
                )}
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#64748B] dark:text-gray-400">
                    Ngân hàng thụ hưởng · BIN {bankCode || "—"}
                  </p>
                  <p className="truncate text-sm font-semibold text-[#0F172A] dark:text-gray-100">
                    {selectedBank?.fullName || selectedBank?.name || bankCode || "Chưa chọn ngân hàng"}
                  </p>
                </div>
              </div>

              <dl className="divide-y divide-[#E3EAF2] overflow-hidden rounded-lg border border-[#CBD7E4] bg-white dark:divide-gray-700 dark:border-gray-700 dark:bg-gray-800">
                <DetailRow label="Chủ tài khoản" value={accountName || "Chưa xác thực tên chủ TK"} />
                <DetailRow
                  label="Số tài khoản"
                  value={accountNumber || "—"}
                  mono
                  onCopy={!isPreview && accountNumber ? () => handleCopy(accountNumber, "số tài khoản") : undefined}
                />
                <DetailRow
                  label="Số tiền khớp QR"
                  value={totals.finalTotal > 0 ? `${displayAmount(String(totals.finalTotal))} VNĐ` : "— VNĐ"}
                  strong
                  onCopy={!isPreview && totals.finalTotal > 0 ? () => handleCopy(String(totals.finalTotal), "số tiền") : undefined}
                />
                <DetailRow
                  label="Nội dung CK"
                  value={message || (bookingCode ? `THANH TOAN VE ${bookingCode}` : "—")}
                  onCopy={
                    !isPreview
                      ? () => handleCopy(message || `THANH TOAN VE ${displayBookingCode}`, "nội dung chuyển khoản")
                      : undefined
                  }
                />
                <DetailRow
                  label="Trạng thái TT"
                  value={
                    paymentStatus === "paid_reconciled" && reconciliationRef
                      ? `Đã đối soát · Mã ${reconciliationRef}`
                      : statusText
                  }
                />
              </dl>

              {reconciledAt && paymentStatus === "paid_reconciled" && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-[#15803D] dark:text-green-400">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  Đã đối soát giao dịch ngân hàng lúc {new Date(reconciledAt).toLocaleString("vi-VN")}
                </p>
              )}

              {!isPreview && (
                <BankAccountsDialog
                  currentBankCode={bankCode}
                  currentAccountNumber={accountNumber}
                  currentAccountName={accountName}
                />
              )}
            </div>

            <div className="flex flex-col items-center justify-center rounded-lg border border-[#CBD7E4] bg-[#F7F9FC] p-4 dark:border-gray-700 dark:bg-gray-900/50">
              {hasValidQr ? (
                <div ref={qrWrapperRef} className={`relative aspect-square ${compact ? "w-40" : "w-44"}`}>
                  <img
                    src="/qr-frame.png"
                    alt="Khung mã QR VNPAY"
                    className="h-full w-full rounded-lg object-contain"
                  />
                  <div className="absolute inset-x-[19%] top-[19.5%] bottom-[21.5%] flex items-center justify-center bg-white">
                    <QRCodeSVG
                      value={resolvedQrPayload}
                      size={128}
                      level="H"
                      fgColor="#000000"
                      bgColor="#ffffff"
                      className="h-full w-full object-contain"
                      includeMargin={false}
                    />
                  </div>
                </div>
              ) : (
                <div className={`flex aspect-square flex-col items-center justify-center rounded-lg border border-dashed border-[#CBD7E4] bg-white p-4 text-center dark:border-gray-700 dark:bg-gray-800 ${compact ? "w-40" : "w-44"}`}>
                  <QrCode className="h-9 w-9 text-[#94A3B8] dark:text-gray-500" />
                  <p className="mt-2 text-xs font-medium text-[#475569] dark:text-gray-300">
                    Chưa đủ dữ liệu VietQR
                  </p>
                  <p className="mt-1 text-[11px] leading-snug text-[#64748B] dark:text-gray-400">
                    Chọn ngân hàng BIN hợp lệ &amp; STK để tạo QR
                  </p>
                </div>
              )}
              <p className="mt-2.5 text-center text-xs font-semibold text-[#0F172A] dark:text-gray-100">
                Quét mã VietQR để chuyển khoản
              </p>
              <p className="mt-0.5 text-center text-[11px] text-[#64748B] dark:text-gray-400">
                Chuẩn EMVCo / NAPAS CRC-16
              </p>
              {!isPreview && hasValidQr && (
                <button
                  type="button"
                  onClick={() => void handleDownloadQrPng()}
                  className="no-print mt-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#CBD7E4] bg-white px-2.5 py-1 text-[11px] font-medium text-[#002855] hover:bg-[#EEF3F8] dark:border-gray-700 dark:bg-gray-800 dark:text-blue-300 whitespace-nowrap"
                >
                  <ImageDown className="h-3.5 w-3.5" />
                  Tải mã QR (PNG)
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Notes (if any) */}
        {notes && (
          <div className="rounded-lg border border-[#CBD7E4] bg-[#F7F9FC] px-4 py-3 dark:border-gray-700 dark:bg-gray-800/40">
            <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#002855] dark:text-blue-300">
              Ghi chú phiếu thanh toán
            </p>
            <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[#334155] dark:text-gray-300">
              {notes}
            </p>
          </div>
        )}

        {/* Legal & Reconciliation Notice */}
        <div className="rounded-lg border border-[#F3E5AB] bg-[#FFFBEB] px-4 py-3 dark:border-yellow-800/40 dark:bg-yellow-900/20">
          <p className="flex items-center gap-1.5 text-xs font-bold text-[#92400E] dark:text-yellow-300">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            Lưu ý pháp lý &amp; đối soát thanh toán
          </p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[#92400E] dark:text-yellow-200">
            <li>
              Đây là <strong>Phiếu xác nhận thanh toán vé máy bay / chứng từ VietQR nội bộ</strong>, không phải Hóa đơn giá trị gia tăng (GTGT) điện tử có mã cơ quan thuế theo Nghị định 123/2020/NĐ-CP.
            </li>
            <li>
              Việc khởi tạo mã QR hoặc ảnh chụp chuyển khoản từ khách hàng chưa phải là xác nhận đã thu tiền thành công. Nhân viên chỉ chuyển trạng thái <strong>Đã đối soát</strong> khi có bút toán ghi có trên sao kê ngân hàng với mã PNR <strong className="font-mono">{displayBookingCode}</strong>.
            </li>
          </ul>
        </div>
      </div>

      {/* Footer Actions */}
      <div className={`flex flex-col gap-3 border-t border-[#E3EAF2] bg-[#F7F9FC] dark:border-gray-800 dark:bg-gray-800/50 sm:flex-row sm:items-center sm:justify-between ${compact ? "px-4 py-3 sm:px-5" : "px-5 py-3.5 sm:px-7"}`}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B] dark:text-gray-400">
          <span className="flex items-center gap-1.5 tabular-nums">
            <Clock className="h-3.5 w-3.5 text-[#005BAC] dark:text-blue-300" />
            {isPreview ? "Cập nhật trực tiếp theo biểu mẫu" : `Lập phiếu: ${createdTimestamp}`}
          </span>
          <span className="flex items-center gap-1.5">
            <FileCheck2 className="h-3.5 w-3.5 text-[#005BAC] dark:text-blue-300" />
            Phiếu xác nhận thanh toán · VietQR
          </span>
        </div>
        {!isPreview && (
          <div className="flex flex-wrap items-center gap-2.5">
            {onExportPdf && (
              <button
                type="button"
                onClick={onExportPdf}
                disabled={isExportingPdf}
                className="no-print inline-flex items-center gap-1.5 rounded-lg bg-[#002855] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#004B87] disabled:opacity-60 disabled:cursor-not-allowed dark:bg-blue-700 dark:hover:bg-blue-600 whitespace-nowrap"
              >
                {isExportingPdf ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Đang xuất PDF...
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5" />
                    Tải PDF (A4)
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print inline-flex items-center gap-1.5 rounded-lg border border-[#CBD7E4] bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#EEF3F8] dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              In phiếu
            </button>
            {onReset && (
              <button
                type="button"
                onClick={onReset}
                className="no-print inline-flex items-center gap-1.5 rounded-lg border border-[#CBD7E4] bg-white px-4 py-2 text-xs font-semibold text-[#334155] transition-colors hover:bg-[#EEF3F8] dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Tạo phiếu mới
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function AirlineInvoice(props: AirlineInvoiceProps) {
  const {
    onBackToEdit,
    onSwitchToGateway,
    onReconcilePayment,
    onMarkAwaitingReconciliation,
    bookingCode = "",
    invoiceNumber = "",
    paymentStatus = "pending_payment",
    isLoading,
    onReset,
    ...rest
  } = props;

  const invoiceRef = useRef<HTMLDivElement>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [reconcileInput, setReconcileInput] = useState("");
  const [showReconcileBox, setShowReconcileBox] = useState(false);

  const displayBookingCode = useMemo(
    () => bookingCode || generateBookingCode(),
    [bookingCode]
  );

  const handleExportPdf = async () => {
    if (!invoiceRef.current || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const targetCode = invoiceNumber || displayBookingCode;
      await exportElementToPdf({
        element: invoiceRef.current,
        filename: `phieu-thanh-toan-ve-${targetCode}.pdf`,
      });
      toast.success("Đã tải xuống phiếu thanh toán PDF (A4)!");
    } catch {
      toast.error("Không thể xuất file PDF. Vui lòng thử lại.");
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center bg-[#EDF1F6] px-4 py-5 dark:bg-gray-950 sm:px-6 sm:py-8">
      <div className="w-full max-w-4xl space-y-3">
        {/* Top Utility Toolbar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          {onBackToEdit ? (
            <button
              type="button"
              onClick={onBackToEdit}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD7E4] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F7F9FC] dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800 whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Chỉnh sửa / Lập phiên bản mới
            </button>
          ) : (
            <span />
          )}

          <div className="flex flex-wrap items-center gap-2">
            {paymentStatus !== "paid_reconciled" && onReconcilePayment && (
              <button
                type="button"
                onClick={() => setShowReconcileBox((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#16A34A]/40 bg-[#F0FDF4] px-3 py-1.5 text-xs font-semibold text-[#15803D] hover:bg-[#DCFCE7] dark:border-green-800 dark:bg-green-950/40 dark:text-green-400 whitespace-nowrap"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Đối soát thanh toán
              </button>
            )}

            {onSwitchToGateway && (
              <div className="inline-flex items-center rounded-lg border border-[#CBD7E4] bg-white p-1 dark:border-gray-700 dark:bg-gray-900">
                <button
                  type="button"
                  className="rounded-md bg-[#002855] px-3 py-1 text-xs font-semibold text-white whitespace-nowrap dark:bg-blue-700"
                >
                  Hóa đơn vé máy bay
                </button>
                <button
                  type="button"
                  onClick={onSwitchToGateway}
                  className="rounded-md px-3 py-1 text-xs font-medium text-[#475569] hover:text-[#0F172A] dark:text-gray-300 dark:hover:text-white whitespace-nowrap"
                >
                  Cổng thanh toán VietQR
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Payment Reconciliation Confirmation Panel */}
        {showReconcileBox && paymentStatus !== "paid_reconciled" && (
          <div className="no-print rounded-xl border border-[#CBD7E4] bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900">
            <p className="text-xs font-bold text-[#0F172A] dark:text-gray-100">
              Xác nhận đối soát giao dịch ngân hàng
            </p>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-gray-400">
              Chỉ xác nhận khi đã kiểm tra tiền về trên sao kê ngân hàng. Nhập mã giao dịch ngân hàng (FT / Trace ID):
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={reconcileInput}
                onChange={(e) => setReconcileInput(e.target.value.toUpperCase())}
                placeholder="VD: FT2633581294"
                className="h-9 flex-1 min-w-[200px] rounded-lg border border-[#CBD7E4] bg-white px-3 font-mono text-xs uppercase dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              />
              {onMarkAwaitingReconciliation && paymentStatus === "pending_payment" && (
                <button
                  type="button"
                  onClick={() => {
                    onMarkAwaitingReconciliation();
                    setShowReconcileBox(false);
                  }}
                  className="h-9 rounded-lg border border-[#CBD7E4] px-3 text-xs font-medium text-[#475569] hover:bg-[#F7F9FC] dark:border-gray-700 dark:text-gray-300 whitespace-nowrap"
                >
                  Đánh dấu chờ đối soát
                </button>
              )}
              {onReconcilePayment && (
                <button
                  type="button"
                  disabled={!reconcileInput.trim()}
                  onClick={() => {
                    onReconcilePayment(reconcileInput.trim());
                    setShowReconcileBox(false);
                    setReconcileInput("");
                  }}
                  className="h-9 rounded-lg bg-[#15803D] px-4 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-45 whitespace-nowrap"
                >
                  Xác nhận đã thu tiền
                </button>
              )}
            </div>
          </div>
        )}

        {/* Printable A4 Airline Invoice Sheet */}
        <AirlineInvoiceSheet
          {...rest}
          bookingCode={displayBookingCode}
          invoiceNumber={invoiceNumber}
          paymentStatus={paymentStatus}
          isLoading={isLoading}
          isExportingPdf={isExportingPdf}
          invoiceRef={invoiceRef}
          onExportPdf={handleExportPdf}
          onReset={onReset}
        />

        <p className="text-center text-xs text-[#64748B] dark:text-gray-500">
          Trung tâm Hàng không Việt Nam · Chứng từ thanh toán vé máy bay chuẩn VietQR
        </p>
      </div>
    </div>
  );
}
