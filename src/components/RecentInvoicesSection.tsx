import { useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  CheckCircle2,
  CopyPlus,
  Download,
  FileDown,
  FileText,
  History,
  Pencil,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { BANKS } from "@/data/banks";
import { formatVndCurrency } from "@/lib/currency";
import {
  exportInvoicesBackupJson,
  getInvoiceStorageStats,
  importInvoicesBackupJson,
  resolveInvoiceTotalAmount,
  type SavedInvoice,
} from "@/lib/invoice-history";
import {
  INVOICE_STATUS_LABELS,
  type InvoicePaymentStatus,
} from "@/lib/invoice-types";
import { exportElementToPdf } from "@/lib/pdf-export";
import { AirlineInvoiceSheet } from "@/components/AirlineInvoice";

interface RecentInvoicesSectionProps {
  invoices: SavedInvoice[];
  onOpenInvoice: (invoice: SavedInvoice) => void;
  onEditInvoice: (invoice: SavedInvoice) => void;
  onCloneInvoice: (invoice: SavedInvoice) => void;
  onReconcileInvoice: (id: string, refCode: string) => void;
  onDeleteInvoice: (id: string) => void;
  onClearAll: () => void;
  onImportBackup: (invoices: SavedInvoice[]) => void;
}

type DateFilterOption = "all" | "today" | "7d" | "30d";
type SortOption = "newest" | "oldest" | "highest";

function formatSavedTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime()) || date.getTime() === 0) return "Vừa tạo";
  return date.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getStatusTextClass(status: InvoicePaymentStatus): string {
  switch (status) {
    case "paid_reconciled":
      return "text-[#15803D] dark:text-green-400";
    case "awaiting_reconciliation":
      return "text-[#B45309] dark:text-amber-400";
    case "cancelled":
      return "text-[#DC2626] dark:text-red-400";
    default:
      return "text-[#005BAC] dark:text-blue-400";
  }
}

export function RecentInvoicesSection({
  invoices,
  onOpenInvoice,
  onEditInvoice,
  onCloneInvoice,
  onReconcileInvoice,
  onDeleteInvoice,
  onClearAll,
  onImportBackup,
}: RecentInvoicesSectionProps) {
  const backupInputRef = useRef<HTMLInputElement>(null);
  const offscreenPdfRef = useRef<HTMLDivElement>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [dateFilter, setDateFilter] = useState<DateFilterOption>("all");
  const [statusFilter, setStatusFilter] = useState<InvoicePaymentStatus | "all">("all");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [reconcilingId, setReconcilingId] = useState<string | null>(null);
  const [reconcileRefInput, setReconcileRefInput] = useState("");
  const [exportingInvoice, setExportingInvoice] = useState<SavedInvoice | null>(null);

  const bankNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const bank of BANKS) {
      map.set(bank.code, bank.name);
    }
    return map;
  }, []);

  const storageStats = useMemo(() => getInvoiceStorageStats(undefined, invoices), [invoices]);

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const dayMs = 24 * 60 * 60 * 1000;

    const list = invoices.filter((inv) => {
      if (statusFilter !== "all" && inv.paymentStatus !== statusFilter) {
        return false;
      }

      if (dateFilter !== "all") {
        const createdMs = new Date(inv.createdAt).getTime();
        if (Number.isNaN(createdMs)) return false;
        if (dateFilter === "today" && createdMs < startOfToday) return false;
        if (dateFilter === "7d" && now.getTime() - createdMs > 7 * dayMs) return false;
        if (dateFilter === "30d" && now.getTime() - createdMs > 30 * dayMs) return false;
      }

      if (!q) return true;
      const bankName = (bankNameMap.get(inv.bankCode) || inv.bankCode).toLowerCase();
      return (
        (inv.invoiceNumber || "").toLowerCase().includes(q) ||
        inv.bookingCode.toLowerCase().includes(q) ||
        inv.passengerName.toLowerCase().includes(q) ||
        inv.flightNumber.toLowerCase().includes(q) ||
        inv.route.toLowerCase().includes(q) ||
        inv.accountNumber.toLowerCase().includes(q) ||
        bankName.includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === "oldest") {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      if (sortBy === "highest") {
        return resolveInvoiceTotalAmount(b) - resolveInvoiceTotalAmount(a);
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [invoices, searchQuery, dateFilter, statusFilter, sortBy, bankNameMap]);

  const handleExportSinglePdf = async (inv: SavedInvoice) => {
    if (exportingInvoice) return;
    setExportingInvoice(inv);
    requestAnimationFrame(() => {
      requestAnimationFrame(async () => {
        try {
          if (!offscreenPdfRef.current) return;
          const code = inv.invoiceNumber || inv.bookingCode || inv.accountNumber;
          await exportElementToPdf({
            element: offscreenPdfRef.current,
            filename: `phieu-thanh-toan-ve-${code}.pdf`,
          });
          toast.success(`Đã tải PDF hóa đơn ${code}`);
        } catch {
          toast.error("Không thể xuất PDF hóa đơn này");
        } finally {
          setExportingInvoice(null);
        }
      });
    });
  };

  const handleDownloadBackup = () => {
    const json = exportInvoicesBackupJson();
    const blob = new Blob([json], { type: "application/json;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `sao-luu-hoa-don-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Đã xuất tệp sao lưu JSON");
  };

  const handleImportBackup = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Tệp sao lưu vượt quá 5 MB");
      return;
    }
    try {
      const content = await file.text();
      const result = importInvoicesBackupJson(content);
      onImportBackup(result.invoices);
      toast.success(`Đã khôi phục ${result.importedCount} hóa đơn từ tệp sao lưu`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể đọc tệp sao lưu JSON");
    }
  };

  return (
    <section
      id="recent-invoices"
      aria-labelledby="recent-invoices-heading"
      className="overflow-hidden rounded-xl border border-[#CBD7E4] bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900"
    >
      <input
        ref={backupInputRef}
        type="file"
        accept="application/json,.json"
        onChange={(e) => void handleImportBackup(e)}
        className="hidden"
      />

      {/* Header */}
      <div className="space-y-3 border-b border-[#E3EAF2] px-5 py-4 sm:px-6 dark:border-gray-800">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <History className="h-4 w-4 shrink-0 text-[#005BAC] dark:text-blue-400" />
              <h2
                id="recent-invoices-heading"
                className="text-sm font-bold text-[#0F172A] dark:text-gray-100"
              >
                Quản lý lịch sử hóa đơn
              </h2>
              {invoices.length > 0 && (
                <span className="text-xs font-medium text-[#64748B] dark:text-gray-400 tabular-nums">
                  · {invoices.length}/{storageStats.maxCount} bản ghi · {Math.round(storageStats.usedBytes / 1024)} KB trình duyệt
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-gray-400">
              Lưu cục bộ trên thiết bị hiện tại (khuyến nghị sao lưu JSON định kỳ hoặc kết nối CSDL tập trung khi vận hành nhiều nhân viên).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => backupInputRef.current?.click()}
              className="h-9 rounded-lg border-[#CBD7E4] px-3 text-xs font-medium text-[#002855] hover:bg-[#F7F9FC] dark:border-gray-700 dark:text-blue-300 dark:hover:bg-gray-800 whitespace-nowrap"
            >
              <Upload className="mr-1.5 h-3.5 w-3.5" />
              Khôi phục JSON
            </Button>

            {invoices.length > 0 && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadBackup}
                  className="h-9 rounded-lg border-[#CBD7E4] px-3 text-xs font-medium text-[#002855] hover:bg-[#F7F9FC] dark:border-gray-700 dark:text-blue-300 dark:hover:bg-gray-800 whitespace-nowrap"
                >
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                  Sao lưu JSON
                </Button>

                {confirmClearAll ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        onClearAll();
                        setConfirmClearAll(false);
                        setSearchQuery("");
                      }}
                      className="h-9 rounded-lg px-3 text-xs font-medium whitespace-nowrap"
                    >
                      Xác nhận xóa tất cả
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmClearAll(false)}
                      className="h-9 rounded-lg border-[#CBD7E4] px-3 text-xs font-medium dark:border-gray-700 whitespace-nowrap"
                    >
                      Hủy
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setConfirmClearAll(true)}
                    className="h-9 rounded-lg border-[#CBD7E4] px-3 text-xs font-medium text-[#475569] hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:border-gray-700 dark:text-gray-300 dark:hover:border-red-900 dark:hover:bg-red-950/40 dark:hover:text-red-300 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                    Xóa tất cả
                  </Button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Search, Date, Status, and Sort Controls */}
        {invoices.length > 0 && (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_150px_175px_155px]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-gray-400" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm số hóa đơn, mã PNR, tên hành khách, chuyến bay, STK..."
                aria-label="Tìm kiếm lịch sử hóa đơn"
                className="h-9 rounded-lg border-[#CBD7E4] bg-[#F7F9FC] pl-8 pr-8 text-xs dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#64748B] hover:text-[#0F172A] dark:text-gray-400 dark:hover:text-gray-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as DateFilterOption)}
              aria-label="Lọc theo ngày lập"
              className="h-9 rounded-lg border border-[#CBD7E4] bg-[#F7F9FC] px-3 text-xs font-medium text-[#0F172A] dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            >
              <option value="all">Tất cả ngày</option>
              <option value="today">Hôm nay</option>
              <option value="7d">7 ngày gần đây</option>
              <option value="30d">30 ngày gần đây</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as InvoicePaymentStatus | "all")}
              aria-label="Lọc theo trạng thái"
              className="h-9 rounded-lg border border-[#CBD7E4] bg-[#F7F9FC] px-3 text-xs font-medium text-[#0F172A] dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            >
              <option value="all">Mọi trạng thái</option>
              <option value="pending_payment">Chờ thanh toán</option>
              <option value="awaiting_reconciliation">Chờ đối soát</option>
              <option value="paid_reconciled">Đã đối soát</option>
              <option value="cancelled">Đã hủy</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sắp xếp hóa đơn"
              className="h-9 rounded-lg border border-[#CBD7E4] bg-[#F7F9FC] px-3 text-xs font-medium text-[#0F172A] dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            >
              <option value="newest">Mới nhất trước</option>
              <option value="oldest">Cũ nhất trước</option>
              <option value="highest">Giá trị cao nhất</option>
            </select>
          </div>
        )}
      </div>

      {/* Body */}
      {invoices.length === 0 ? (
        <div className="px-5 py-8 text-center sm:px-6">
          <p className="text-sm font-medium text-[#334155] dark:text-gray-200">
            Chưa có hóa đơn nào được lưu
          </p>
          <p className="mt-1 text-xs text-[#64748B] dark:text-gray-400">
            Sau khi bấm &ldquo;Xuất hóa đơn &amp; mã QR&rdquo;, chứng từ sẽ tự động lưu tại đây để bạn đối soát, nhân bản hoặc xuất PDF bất cứ lúc nào.
          </p>
        </div>
      ) : filteredInvoices.length === 0 ? (
        <div className="px-5 py-8 text-center sm:px-6">
          <p className="text-sm font-medium text-[#334155] dark:text-gray-200">
            Không có hóa đơn phù hợp với bộ lọc hiện tại
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setDateFilter("all");
              setStatusFilter("all");
            }}
            className="mt-2 text-xs font-medium text-[#005BAC] hover:underline dark:text-blue-400"
          >
            Đặt lại bộ lọc ({invoices.length} hóa đơn)
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-[#E3EAF2] dark:divide-gray-800">
          {filteredInvoices.map((inv) => {
            const bankName = bankNameMap.get(inv.bankCode) || inv.bankCode;
            const totalAmount = resolveInvoiceTotalAmount(inv);
            const formattedTotal =
              totalAmount > 0 ? formatVndCurrency(totalAmount) : "Tùy người chuyển";
            const primaryTitle = inv.passengerName
              ? inv.passengerName
              : inv.route
                ? `Hành trình ${inv.route}`
                : `${bankName} · ${inv.accountNumber}`;

            return (
              <li
                key={inv.id}
                className="space-y-2.5 px-5 py-3.5 transition-colors hover:bg-[#F7FAFE] sm:px-6 dark:hover:bg-gray-800/40"
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      {inv.invoiceNumber && (
                        <span className="font-mono text-xs font-bold text-[#005BAC] dark:text-blue-300 tabular-nums">
                          {inv.invoiceNumber}
                        </span>
                      )}
                      {inv.invoiceNumber && inv.bookingCode && (
                        <span className="text-[#CBD7E4] dark:text-gray-700" aria-hidden="true">
                          ·
                        </span>
                      )}
                      {inv.bookingCode && (
                        <span className="font-mono text-xs font-bold tracking-wide text-[#002855] dark:text-blue-200 tabular-nums">
                          PNR {inv.bookingCode}
                        </span>
                      )}
                      <span className="text-[#CBD7E4] dark:text-gray-700" aria-hidden="true">
                        ·
                      </span>
                      <span className="truncate text-[13px] font-semibold text-[#0F172A] dark:text-gray-100">
                        {primaryTitle}
                      </span>
                      {inv.route && inv.passengerName && (
                        <>
                          <span className="text-[#CBD7E4] dark:text-gray-700" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono text-xs font-medium text-[#005BAC] dark:text-blue-400">
                            {inv.route}
                          </span>
                        </>
                      )}
                      {inv.flightNumber && (
                        <>
                          <span className="text-[#CBD7E4] dark:text-gray-700" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono text-xs text-[#475569] dark:text-gray-300">
                            {inv.flightNumber}
                          </span>
                        </>
                      )}
                      {(inv.version || 1) > 1 && (
                        <>
                          <span className="text-[#CBD7E4] dark:text-gray-700" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono text-[11px] font-semibold text-[#64748B] dark:text-gray-400">
                            v{inv.version}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B] dark:text-gray-400">
                      <span className={`font-semibold ${getStatusTextClass(inv.paymentStatus)}`}>
                        {INVOICE_STATUS_LABELS[inv.paymentStatus]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-[#334155] dark:text-gray-300">
                        {bankName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{inv.accountNumber}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-[#005BAC] dark:text-blue-400 tabular-nums">
                        {formattedTotal}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatSavedTimestamp(inv.createdAt)}</span>
                      {inv.reconciliationRef && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[11px] text-[#15803D] dark:text-green-400">
                            Ref: {inv.reconciliationRef}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => onOpenInvoice(inv)}
                      className="h-9 rounded-lg bg-[#002855] px-3 text-xs font-medium text-white hover:bg-[#004B87] dark:bg-blue-700 dark:hover:bg-blue-600 whitespace-nowrap"
                    >
                      <FileText className="mr-1.5 h-3.5 w-3.5" />
                      Chi tiết
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleExportSinglePdf(inv)}
                      disabled={Boolean(exportingInvoice)}
                      className="h-9 rounded-lg border-[#CBD7E4] px-2.5 text-xs font-medium text-[#002855] hover:bg-[#EEF3F8] dark:border-gray-700 dark:text-blue-300 dark:hover:bg-gray-800 whitespace-nowrap"
                    >
                      <FileDown className="mr-1 h-3.5 w-3.5" />
                      PDF
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onEditInvoice(inv)}
                      className="h-9 rounded-lg border-[#CBD7E4] px-2.5 text-xs font-medium text-[#002855] hover:bg-[#EEF3F8] dark:border-gray-700 dark:text-blue-300 dark:hover:bg-gray-800 whitespace-nowrap"
                    >
                      <Pencil className="mr-1 h-3.5 w-3.5" />
                      {inv.paymentStatus === "paid_reconciled" ? "Lập bản mới" : "Sửa"}
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onCloneInvoice(inv)}
                      className="h-9 rounded-lg border-[#CBD7E4] px-2.5 text-xs font-medium text-[#475569] hover:bg-[#EEF3F8] dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800 whitespace-nowrap"
                    >
                      <CopyPlus className="mr-1 h-3.5 w-3.5" />
                      Sao chép
                    </Button>

                    {inv.paymentStatus !== "paid_reconciled" && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setReconcilingId((prev) => (prev === inv.id ? null : inv.id));
                          setReconcileRefInput("");
                        }}
                        className="h-9 rounded-lg border-[#BBF7D0] px-2.5 text-xs font-medium text-[#15803D] hover:bg-[#F0FDF4] dark:border-green-900 dark:text-green-400 dark:hover:bg-green-950/30 whitespace-nowrap"
                      >
                        <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                        Đối soát
                      </Button>
                    )}

                    {confirmDeleteId === inv.id ? (
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => {
                            onDeleteInvoice(inv.id);
                            setConfirmDeleteId(null);
                          }}
                          className="h-9 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap"
                        >
                          Xác nhận xóa
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-9 rounded-lg border-[#CBD7E4] px-2.5 text-xs dark:border-gray-700 whitespace-nowrap"
                        >
                          Hủy
                        </Button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(inv.id)}
                        aria-label={`Xóa hóa đơn ${inv.invoiceNumber || inv.bookingCode || inv.accountNumber}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-[#64748B] transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005BAC] dark:text-gray-400 dark:hover:border-red-900 dark:hover:bg-red-950/40 dark:hover:text-red-400 shrink-0"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Controlled Reconciliation Form */}
                {reconcilingId === inv.id && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-3 text-xs dark:border-green-900/50 dark:bg-green-950/30">
                    <span className="font-semibold text-[#15803D] dark:text-green-400">
                      Mã đối soát sao kê ngân hàng:
                    </span>
                    <input
                      type="text"
                      value={reconcileRefInput}
                      onChange={(e) => setReconcileRefInput(e.target.value.toUpperCase())}
                      placeholder="VD: FT2633581294"
                      className="h-8 flex-1 min-w-[180px] rounded-md border border-[#86EFAC] bg-white px-2.5 font-mono text-xs uppercase dark:border-green-800 dark:bg-gray-900 dark:text-gray-100"
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={!reconcileRefInput.trim()}
                      onClick={() => {
                        onReconcileInvoice(inv.id, reconcileRefInput.trim());
                        setReconcilingId(null);
                        setReconcileRefInput("");
                      }}
                      className="h-8 rounded-md bg-[#15803D] px-3 text-xs font-semibold text-white hover:bg-[#166534] whitespace-nowrap"
                    >
                      Lưu đã đối soát
                    </Button>
                    <button
                      type="button"
                      onClick={() => setReconcilingId(null)}
                      className="h-8 rounded-md px-2 text-xs text-[#475569] hover:text-[#0F172A] dark:text-gray-400"
                    >
                      Hủy
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Hidden A4 Staging Sheet for Direct History Row PDF Export */}
      {exportingInvoice && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed left-[-99999px] top-0 w-[820px]"
        >
          <div ref={offscreenPdfRef}>
            <AirlineInvoiceSheet
              bankCode={exportingInvoice.bankCode}
              accountNumber={exportingInvoice.accountNumber}
              accountName={exportingInvoice.accountName}
              amount={exportingInvoice.amount}
              message={exportingInvoice.message}
              qrValue={exportingInvoice.qrData}
              qrData={exportingInvoice.qrData}
              useLocalQR={exportingInvoice.useLocalQR}
              bookingCode={exportingInvoice.bookingCode}
              invoiceNumber={exportingInvoice.invoiceNumber}
              airline={exportingInvoice.airline}
              origin={exportingInvoice.origin}
              destination={exportingInvoice.destination}
              baggage={exportingInvoice.baggage}
              taxesAndFees={exportingInvoice.taxesAndFees}
              serviceFee={exportingInvoice.serviceFee}
              notes={exportingInvoice.notes}
              passengers={exportingInvoice.passengers}
              segments={exportingInvoice.segments}
              passengerName={exportingInvoice.passengerName}
              passengerId={exportingInvoice.passengerId}
              passengerPhone={exportingInvoice.passengerPhone}
              passengerEmail={exportingInvoice.passengerEmail}
              flightNumber={exportingInvoice.flightNumber}
              route={exportingInvoice.route}
              flightDate={exportingInvoice.flightDate}
              flightTime={exportingInvoice.flightTime}
              seatClass={exportingInvoice.seatClass}
              ticketQuantity={exportingInvoice.ticketQuantity}
              unitPrice={exportingInvoice.unitPrice}
              paymentStatus={exportingInvoice.paymentStatus}
              reconciliationRef={exportingInvoice.reconciliationRef}
              reconciledAt={exportingInvoice.reconciledAt}
              version={exportingInvoice.version}
            />
          </div>
        </div>
      )}
    </section>
  );
}
