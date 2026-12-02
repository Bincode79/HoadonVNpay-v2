import { useMemo, useRef, useState } from "react";
import {
  Check,
  Clock,
  Copy,
  CreditCard,
  Download,
  FileText,
  ImageDown,
  Landmark,
  Loader2,
  Printer,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  User,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { BANKS } from "@/data/banks";
import { PAYMENT_METHODS } from "@/data/payment-methods";
import { displayAmount } from "@/lib/string-utils";
import { downloadQrSvgAsPng, exportElementToPdf } from "@/lib/pdf-export";
import {
  calculateInvoiceTotals,
  INVOICE_STATUS_LABELS,
  type InvoicePaymentStatus,
} from "@/lib/invoice-types";
import { buildVietQrPayload } from "@/lib/vietqr-builder";
import { BankAccountsDialog } from "@/components/BankAccountsDialog";
import bannerLogo from "@/assets/vnpay-vietqr-banner.png";

interface QRResultProps {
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
  onToggleInvoiceView: () => void;
  invoiceNumber?: string;
  bookingCode?: string;
  airline?: string;
  baggage?: string;
  taxesAndFees?: string;
  serviceFee?: string;
  notes?: string;
  paymentStatus?: InvoicePaymentStatus;
  reconciliationRef?: string;
  passengerName?: string;
  passengerId?: string;
  passengerPhone?: string;
  passengerEmail?: string;
  flightNumber?: string;
  route?: string;
  flightDate?: string;
  flightTime?: string;
  seatClass?: string;
  ticketQuantity?: string;
  unitPrice?: string;
}

const METHOD_ICONS = {
  atm: CreditCard,
  "atm-vnpay": Smartphone,
  "credit-onepay": CreditCard,
  "credit-vnpay": CreditCard,
  transfer: Landmark,
} as const;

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
    <div className="grid grid-cols-[118px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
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

export function QRResult({
  bankCode,
  accountNumber,
  accountName,
  amount,
  message,
  qrValue,
  qrData,
  useLocalQR,
  isLoading,
  onReset,
  onBackToEdit,
  onToggleInvoiceView,
  invoiceNumber = "",
  bookingCode = "",
  airline = "",
  baggage = "",
  taxesAndFees = "",
  serviceFee = "",
  paymentStatus = "pending_payment",
  reconciliationRef = "",
  passengerName = "",
  passengerId = "",
  passengerPhone = "",
  passengerEmail = "",
  flightNumber = "",
  route = "",
  flightDate = "",
  flightTime = "",
  seatClass = "Economy",
  ticketQuantity = "1",
  unitPrice = "",
}: QRResultProps) {
  const formatInvoiceDate = (dateStr: string) => {
    if (!dateStr) return "—";
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return dateStr;
    return date.toLocaleDateString("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
  };

  const [selectedMethod, setSelectedMethod] = useState("transfer");
  const selectedBank = BANKS.find((b) => b.code === bankCode);
  const selectedPaymentMethod =
    PAYMENT_METHODS.find((method) => method.id === selectedMethod) ?? PAYMENT_METHODS[PAYMENT_METHODS.length - 1];

  const resultCardRef = useRef<HTMLDivElement>(null);
  const qrWrapperRef = useRef<HTMLDivElement>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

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

  const canonicalEmv = useMemo(
    () =>
      buildVietQrPayload({
        bankCode,
        accountNumber,
        accountName,
        amount: totals.finalTotal,
        message,
      }),
    [bankCode, accountNumber, accountName, totals.finalTotal, message]
  );

  const resolvedQrPayload = useLocalQR
    ? canonicalEmv.valid
      ? canonicalEmv.payload
      : qrValue
    : qrData || (canonicalEmv.valid ? canonicalEmv.payload : qrValue);

  const handleCopy = async (text: string, label: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`Đã sao chép ${label}`);
    } catch {
      toast.error("Không thể sao chép vào clipboard");
    }
  };

  const handleDownloadQr = async () => {
    const svgEl = qrWrapperRef.current?.querySelector("svg");
    if (!svgEl) {
      toast.error("Không tìm thấy mã QR để tải xuống");
      return;
    }
    try {
      await downloadQrSvgAsPng(svgEl, `vietqr-${invoiceNumber || bookingCode || "ve-may-bay"}.png`);
      toast.success("Đã tải ảnh mã VietQR!");
    } catch {
      toast.error("Không thể tải ảnh mã QR");
    }
  };

  const handleExportPdf = async () => {
    if (!resultCardRef.current || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const safeAcc = invoiceNumber || bookingCode || accountNumber.slice(-6) || "vietqr";
      await exportElementToPdf({
        element: resultCardRef.current,
        filename: `cong-thanh-toan-${safeAcc}.pdf`,
      });
      toast.success("Đã tải xuống phiếu thanh toán PDF!");
    } catch {
      toast.error("Không thể xuất file PDF. Vui lòng thử lại.");
    } finally {
      setIsExportingPdf(false);
    }
  };

  const hasExtraInfo = Boolean(
    passengerName ||
      passengerId ||
      passengerPhone ||
      passengerEmail ||
      airline ||
      flightNumber ||
      route ||
      flightDate ||
      flightTime ||
      unitPrice
  );

  return (
    <div className="flex min-h-dvh flex-col items-center bg-[#EDF1F6] px-4 py-5 dark:bg-gray-950 sm:px-6 sm:py-8">
      <div className="w-full max-w-4xl space-y-3">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          {onBackToEdit ? (
            <button
              type="button"
              onClick={onBackToEdit}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD7E4] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F7F9FC] dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Chỉnh sửa thông tin
            </button>
          ) : (
            <span />
          )}

          <div className="inline-flex items-center rounded-lg border border-[#CBD7E4] bg-white p-1 dark:border-gray-700 dark:bg-gray-900">
            <button
              type="button"
              onClick={onToggleInvoiceView}
              className="rounded-md px-3 py-1 text-xs font-medium text-[#475569] hover:text-[#0F172A] dark:text-gray-300 dark:hover:text-white whitespace-nowrap"
            >
              Hóa đơn vé máy bay
            </button>
            <button
              type="button"
              className="rounded-md bg-[#002855] px-3 py-1 text-xs font-semibold text-white whitespace-nowrap dark:bg-blue-700"
            >
              Cổng thanh toán VietQR
            </button>
          </div>
        </div>

        <div
          ref={resultCardRef}
          aria-busy={isLoading || isExportingPdf}
          className="overflow-hidden rounded-xl border border-[#CBD7E4] bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900"
        >
          <div className="relative bg-gradient-to-r from-[#002855] via-[#004B87] to-[#002855] px-5 py-4 sm:px-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="text-base font-bold uppercase tracking-[0.06em] text-white sm:text-lg">
                  Cổng thanh toán VietQR · Vé máy bay
                </h1>
                <p className="mt-0.5 text-xs font-medium tracking-[0.1em] text-[#FFD700] uppercase">
                  {invoiceNumber ? `Mã phiếu: ${invoiceNumber} · ` : ""}
                  {INVOICE_STATUS_LABELS[paymentStatus]}
                </p>
              </div>
              <div className="self-start sm:self-auto rounded-lg bg-white px-2.5 py-1.5 shadow-sm">
                <img
                  src={bannerLogo}
                  alt="VNPAY × VietQR"
                  className="h-7 w-auto max-w-[200px] object-contain sm:h-8"
                />
              </div>
            </div>
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#D4A017]" />
          </div>

          <div className="border-b border-[#E3EAF2] px-5 py-4 dark:border-gray-800 sm:px-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#64748B] dark:text-gray-400">
                  Phương thức thanh toán
                </p>
                <h2 className="mt-0.5 text-sm font-bold text-[#0F172A] dark:text-gray-100">
                  Chọn kênh thanh toán phù hợp
                </h2>
              </div>
              <span className="text-xs font-bold tracking-wide text-[#005BAC] dark:text-blue-400">
                VietQR · Napas 24/7
              </span>
            </div>

            <div role="radiogroup" aria-label="Phương thức thanh toán" className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {PAYMENT_METHODS.map((method) => {
                const isSelected = selectedMethod === method.id;
                const Icon = METHOD_ICONS[method.id as keyof typeof METHOD_ICONS] ?? CreditCard;

                return (
                  <button
                    key={method.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={!method.available}
                    onClick={() => setSelectedMethod(method.id)}
                    className={`flex w-full items-center gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                      isSelected
                        ? "border-[#005BAC] bg-[#F2F7FC] ring-1 ring-[#005BAC]/25 dark:border-blue-400 dark:bg-blue-900/20"
                        : "border-[#CBD7E4] bg-white hover:border-[#94B3D6] dark:border-gray-700 dark:bg-gray-800 dark:hover:border-gray-600"
                    } ${method.available ? "cursor-pointer" : "cursor-not-allowed opacity-50"}`}
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                        isSelected
                          ? "border-[#005BAC] bg-[#005BAC] text-white dark:border-blue-400 dark:bg-blue-500"
                          : "border-[#94A3B8] bg-white dark:border-gray-500 dark:bg-gray-700"
                      }`}
                    >
                      {isSelected && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                    </span>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#EEF3F8] text-[#002855] dark:bg-gray-700 dark:text-blue-300">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-[#0F172A] dark:text-gray-100">
                        {method.label}
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] text-[#64748B] dark:text-gray-400">
                        {method.note}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedPaymentMethod.id === "transfer" ? (
            <div>
              <div className="border-b border-[#E3EAF2] bg-[#FFFBEB] px-5 py-2.5 dark:border-gray-800 dark:bg-yellow-900/20 sm:px-6">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#92400E] dark:text-yellow-300" />
                  <p className="text-xs leading-relaxed text-[#92400E] dark:text-yellow-200">
                    Mã QR giúp khách hàng chuyển khoản đúng số tiền &amp; nội dung. Trạng thái chỉ chuyển sang <strong>Đã đối soát</strong> sau khi xác minh sao kê ngân hàng.
                  </p>
                </div>
              </div>

              <div className="grid gap-5 p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_240px]">
                <div className="min-w-0 space-y-3.5">
                  <div className="flex items-center gap-3 rounded-lg border border-[#CBD7E4] bg-[#F7F9FC] px-4 py-3 dark:border-gray-700 dark:bg-gray-800/60">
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
                        {selectedBank?.fullName || selectedBank?.name || "—"}
                      </p>
                    </div>
                  </div>

                  <dl className="divide-y divide-[#E3EAF2] overflow-hidden rounded-lg border border-[#CBD7E4] bg-white dark:divide-gray-700 dark:border-gray-700 dark:bg-gray-800">
                    <DetailRow label="Chủ tài khoản" value={accountName || "Chưa có tên chủ tài khoản"} />
                    <DetailRow
                      label="Số tài khoản"
                      value={accountNumber || "—"}
                      mono
                      onCopy={accountNumber ? () => handleCopy(accountNumber, "số tài khoản") : undefined}
                    />
                    <DetailRow
                      label="Số tiền khớp QR"
                      value={totals.finalTotal > 0 ? `${displayAmount(String(totals.finalTotal))} VNĐ` : "— VNĐ"}
                      strong
                      onCopy={totals.finalTotal > 0 ? () => handleCopy(String(totals.finalTotal), "số tiền") : undefined}
                    />
                    <DetailRow
                      label="Nội dung CK"
                      value={message || "—"}
                      onCopy={message ? () => handleCopy(message, "nội dung chuyển khoản") : undefined}
                    />
                    {reconciliationRef && (
                      <DetailRow label="Mã đối soát" value={reconciliationRef} mono />
                    )}
                  </dl>

                  <BankAccountsDialog
                    currentBankCode={bankCode}
                    currentAccountNumber={accountNumber}
                    currentAccountName={accountName}
                  />
                </div>

                <div className="flex flex-col items-center justify-center rounded-lg border border-[#CBD7E4] bg-[#F7F9FC] p-4 dark:border-gray-700 dark:bg-gray-800/60">
                  <div ref={qrWrapperRef} className="relative w-44 aspect-square">
                    <img
                      src="/qr-frame.png"
                      alt="Khung mã QR VNPAY"
                      className="h-full w-full rounded-lg object-contain"
                    />
                    <div className="absolute inset-x-[19%] top-[19.5%] bottom-[21.5%] flex items-center justify-center bg-white">
                      <QRCodeSVG
                        value={resolvedQrPayload || qrValue}
                        size={128}
                        level="H"
                        fgColor="#000000"
                        bgColor="#ffffff"
                        className="h-full w-full object-contain"
                        includeMargin={false}
                      />
                    </div>
                  </div>
                  <p className="mt-3 text-center text-xs font-semibold text-[#0F172A] dark:text-gray-100">
                    Quét mã QR để thanh toán
                  </p>
                  <p className="mt-0.5 text-center text-[11px] leading-relaxed text-[#64748B] dark:text-gray-400">
                    Chuẩn EMVCo / NAPAS CRC-16
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleDownloadQr()}
                    className="no-print mt-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#CBD7E4] bg-white px-2.5 py-1 text-[11px] font-medium text-[#002855] hover:bg-[#EEF3F8] dark:border-gray-700 dark:bg-gray-800 dark:text-blue-300 whitespace-nowrap"
                  >
                    <ImageDown className="h-3.5 w-3.5" />
                    Tải mã QR (PNG)
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="px-6 py-10 text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-lg bg-[#EEF3F8] text-[#002855] dark:bg-gray-800 dark:text-blue-300">
                <CreditCard className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-gray-100">
                {selectedPaymentMethod.label}
              </h3>
              <p className="mt-1 text-xs text-[#64748B] dark:text-gray-400">
                {selectedPaymentMethod.note}. Kênh thanh toán này yêu cầu tích hợp cổng thanh toán trực tiếp.
              </p>
              <button
                type="button"
                onClick={() => setSelectedMethod("transfer")}
                className="mt-4 rounded-lg bg-[#002855] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#004B87] dark:bg-blue-700 dark:hover:bg-blue-600"
              >
                Chọn chuyển khoản VietQR
              </button>
            </div>
          )}

          {(hasExtraInfo || seatClass || ticketQuantity || amount) && (
            <div className="border-t border-[#E3EAF2] bg-white p-5 dark:border-gray-800 dark:bg-gray-900 sm:p-6">
              <div className="mb-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-[#005BAC] dark:text-blue-400" />
                  <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[#002855] dark:text-blue-300">
                    Thông tin hành khách &amp; chuyến bay
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onToggleInvoiceView}
                  className="no-print inline-flex items-center gap-1.5 rounded-lg border border-[#CBD7E4] bg-[#F7F9FC] px-3 py-1.5 text-xs font-medium text-[#002855] transition-colors hover:bg-[#EEF3F8] dark:border-gray-700 dark:bg-gray-800 dark:text-blue-300 dark:hover:bg-gray-700 whitespace-nowrap"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Xem chứng từ hóa đơn đầy đủ
                </button>
              </div>
              <div className="grid gap-3.5 sm:grid-cols-3">
                {bookingCode && <Field label="Mã đặt chỗ PNR" value={bookingCode} mono strong />}
                {passengerName && <Field label="Họ tên hành khách" value={passengerName} />}
                {passengerId && <Field label="CMND / CCCD / Hộ chiếu" value={passengerId} mono />}
                {passengerPhone && <Field label="Điện thoại" value={passengerPhone} mono />}
                {passengerEmail && <Field label="Email" value={passengerEmail} />}
                {airline && <Field label="Hãng hàng không" value={airline} />}
                {flightNumber && <Field label="Chuyến bay" value={flightNumber} strong />}
                {route && <Field label="Tuyến bay" value={route} />}
                {flightDate && <Field label="Ngày bay" value={formatInvoiceDate(flightDate)} />}
                {flightTime && <Field label="Giờ bay" value={flightTime} mono />}
                {seatClass && <Field label="Hạng vé" value={seatClass} />}
                {baggage && <Field label="Hành lý" value={baggage} />}
                {ticketQuantity && <Field label="Số lượng vé" value={`${ticketQuantity} vé`} strong />}
                {totals.unitPrice > 0 && <Field label="Đơn giá vé" value={`${displayAmount(String(totals.unitPrice))} VNĐ`} mono />}
                {totals.taxesAndFees > 0 && <Field label="Thuế & phụ phí" value={`${displayAmount(String(totals.taxesAndFees))} VNĐ`} mono />}
                {totals.serviceFee > 0 && <Field label="Phí dịch vụ" value={`${displayAmount(String(totals.serviceFee))} VNĐ`} mono />}
                {totals.finalTotal > 0 && <Field label="Tổng thanh toán" value={`${displayAmount(String(totals.finalTotal))} VNĐ`} mono strong />}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-3 border-t border-[#E3EAF2] bg-[#F7F9FC] px-5 py-3.5 dark:border-gray-800 dark:bg-gray-800/50 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B] dark:text-gray-400">
              <span className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#005BAC] dark:text-blue-400" />
                Phiếu xác nhận thanh toán nội bộ VietQR
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleExportPdf}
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
                    Tải PDF
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="no-print inline-flex items-center gap-1.5 rounded-lg border border-[#CBD7E4] bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#EEF3F8] dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                In phiếu
              </button>
              <button
                type="button"
                onClick={onReset}
                className="no-print inline-flex items-center gap-1.5 rounded-lg border border-[#CBD7E4] bg-white px-4 py-2 text-xs font-semibold text-[#334155] transition-colors hover:bg-[#EEF3F8] dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Tạo mới
              </button>
            </div>
          </div>
        </div>

        <p className="mt-3 text-center text-xs text-[#64748B] dark:text-gray-500">
          Trung tâm Hàng không Việt Nam · Chứng từ không thay thế Hóa đơn GTGT điện tử
        </p>
      </div>
    </div>
  );
}
