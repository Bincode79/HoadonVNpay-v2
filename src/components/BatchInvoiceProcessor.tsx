import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Hash,
  Landmark,
  Loader2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BANKS } from "@/data/banks";
import { formatVndCurrency } from "@/lib/currency";
import { toUpperCaseNoAccent } from "@/lib/string-utils";
import {
  buildSampleBatchCsv,
  formatSequentialInvoiceNumber,
  getDefaultNumberingConfig,
  MAX_BATCH_CSV_BYTES,
  MAX_BATCH_CSV_ROWS,
  parseBatchInvoicesFromCsv,
  reapplyBatchNumbering,
  type BatchInvoiceRow,
  type BatchNumberingConfig,
} from "@/lib/csv-batch";
import {
  loadRecentInvoices,
  saveRecentInvoicesBatch,
  type SavedInvoice,
} from "@/lib/invoice-history";
import { exportElementsToMultiPagePdf, exportElementToPdf } from "@/lib/pdf-export";
import { resolveVerifiedVietQr } from "@/services/vietqr";
import { AirlineInvoiceSheet } from "@/components/AirlineInvoice";
import bannerLogo from "@/assets/vnpay-vietqr-banner.png";

interface BatchInvoiceProcessorProps {
  initialBankCode?: string;
  initialAccountNumber?: string;
  initialAccountName?: string;
  onBackToSingle: () => void;
  onInvoicesSaved: (invoices: SavedInvoice[]) => void;
}

export function BatchInvoiceProcessor({
  initialBankCode = "",
  initialAccountNumber = "",
  initialAccountName = "",
  onBackToSingle,
  onInvoicesSaved,
}: BatchInvoiceProcessorProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const singleModalInvoiceRef = useRef<HTMLDivElement>(null);
  const batchPdfRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const [rawCsvText, setRawCsvText] = useState<string>("");
  const [fileName, setFileName] = useState<string>("");
  const [isDragging, setIsDragging] = useState(false);

  const [numbering, setNumbering] = useState<BatchNumberingConfig>(() =>
    getDefaultNumberingConfig()
  );
  const [defaultBankCode, setDefaultBankCode] = useState(initialBankCode);
  const [defaultAccountNumber, setDefaultAccountNumber] = useState(initialAccountNumber);
  const [defaultAccountName, setDefaultAccountName] = useState(initialAccountName);

  const [rows, setRows] = useState<BatchInvoiceRow[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [batchReport, setBatchReport] = useState<{
    processedAt: string;
    totalRows: number;
    createdCount: number;
    skippedInvalidCount: number;
    duplicateCount: number;
  } | null>(null);
  const [isExportingBatchPdf, setIsExportingBatchPdf] = useState(false);
  const [isExportingSinglePdf, setIsExportingSinglePdf] = useState(false);
  const [previewRow, setPreviewRow] = useState<BatchInvoiceRow | null>(null);

  const bankNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const bank of BANKS) {
      map.set(bank.code, bank.name);
    }
    return map;
  }, []);

  useEffect(() => {
    if (!previewRow) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreviewRow(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewRow]);

  const getExistingInvoiceNumbers = (): string[] =>
    loadRecentInvoices()
      .map((inv) => inv.invoiceNumber || "")
      .filter(Boolean);

  const parseAndSetCsv = (
    csvText: string,
    sourceName: string,
    nextNumbering = numbering,
    nextBank = defaultBankCode,
    nextAcc = defaultAccountNumber,
    nextAccName = defaultAccountName
  ) => {
    const parsed = parseBatchInvoicesFromCsv(csvText, {
      numbering: nextNumbering,
      defaultBankCode: nextBank,
      defaultAccountNumber: nextAcc,
      defaultAccountName: nextAccName,
      existingInvoiceNumbers: getExistingInvoiceNumbers(),
    });

    if (parsed.length === 0) {
      toast.error("Tệp CSV không có dữ liệu hợp lệ hoặc thiếu dòng tiêu đề.");
      return;
    }

    setBatchReport(null);
    setRawCsvText(csvText);
    setFileName(sourceName);
    setRows(parsed);
    toast.success(`Đã nạp ${parsed.length} dòng dữ liệu từ ${sourceName}`);
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    const lowerName = file.name.toLowerCase();
    const isCsvMime =
      !file.type ||
      file.type === "text/csv" ||
      file.type === "application/vnd.ms-excel" ||
      file.type === "text/plain";

    if (!lowerName.endsWith(".csv") || !isCsvMime) {
      toast.error("Chỉ chấp nhận tệp định dạng .csv hợp lệ");
      return;
    }
    if (file.size > MAX_BATCH_CSV_BYTES) {
      toast.error("Kích thước tệp CSV tối đa 5 MB để đảm bảo an toàn trình duyệt");
      return;
    }

    try {
      const content = await file.text();
      parseAndSetCsv(content, file.name);
    } catch {
      toast.error("Không thể đọc nội dung tệp CSV.");
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    void handleFileSelected(file);
    e.target.value = "";
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    void handleFileSelected(file);
  };

  const handleDownloadSampleCsv = () => {
    const csv = buildSampleBatchCsv();
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "mau-hoa-don-hang-loat.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Đã tải tệp CSV mẫu!");
  };

  const handleLoadSampleData = () => {
    parseAndSetCsv(buildSampleBatchCsv(), "du-lieu-mau.csv");
  };

  const updateNumbering = (patch: Partial<BatchNumberingConfig>) => {
    const next = { ...numbering, ...patch };
    setNumbering(next);
    if (rawCsvText) {
      const reparsed = parseBatchInvoicesFromCsv(rawCsvText, {
        numbering: next,
        defaultBankCode,
        defaultAccountNumber,
        defaultAccountName,
        existingInvoiceNumbers: getExistingInvoiceNumbers(),
      });
      setRows(reparsed);
    } else {
      setRows((prev) => reapplyBatchNumbering(prev, next));
    }
  };

  const handleReapplyDefaults = (
    nextBank = defaultBankCode,
    nextAcc = defaultAccountNumber,
    nextAccName = defaultAccountName
  ) => {
    if (!rawCsvText) return;
    const reparsed = parseBatchInvoicesFromCsv(rawCsvText, {
      numbering,
      defaultBankCode: nextBank,
      defaultAccountNumber: nextAcc,
      defaultAccountName: nextAccName,
      existingInvoiceNumbers: getExistingInvoiceNumbers(),
    });
    setRows(reparsed);
  };

  const handleRemoveRow = (rowIndex: number) => {
    setRows((prev) => {
      const remaining = prev.filter((item) => item.rowIndex !== rowIndex);
      return reapplyBatchNumbering(remaining, numbering);
    });
  };

  const handleClearCsv = () => {
    setRawCsvText("");
    setFileName("");
    setRows([]);
    setBatchReport(null);
  };

  const validRows = useMemo(() => rows.filter((r) => r.status !== "invalid"), [rows]);
  const invalidRows = useMemo(() => rows.filter((r) => r.status === "invalid"), [rows]);
  const duplicateCount = useMemo(() => rows.filter((r) => r.isDuplicate).length, [rows]);
  const generatedRows = useMemo(() => rows.filter((r) => r.status === "generated"), [rows]);

  const handleGenerateBatch = async () => {
    if (validRows.length === 0 || isProcessing) return;

    setIsProcessing(true);
    setProgress({ current: 0, total: validRows.length });

    const updatedMap = new Map<number, BatchInvoiceRow>();
    const snapshotsToSave: Parameters<typeof saveRecentInvoicesBatch>[0] = [];

    try {
      for (let i = 0; i < validRows.length; i++) {
        const row = validRows[i];
        setProgress({ current: i + 1, total: validRows.length });

        const qrResult = await resolveVerifiedVietQr({
          bankCode: row.bankCode,
          accountNumber: row.accountNumber,
          accountName: row.accountName,
          amount: row.amount,
          message: row.message,
          preferRemoteApi: false,
        });

        const completedRow: BatchInvoiceRow = {
          ...row,
          qrData: qrResult.qrCode,
          useLocalQR: qrResult.source === "emv-local",
          status: "generated",
        };
        updatedMap.set(row.rowIndex, completedRow);

        snapshotsToSave.push({
          bankCode: completedRow.bankCode,
          accountNumber: completedRow.accountNumber,
          accountName: completedRow.accountName,
          amount: completedRow.amount,
          message: completedRow.message,
          bookingCode: completedRow.bookingCode,
          invoiceNumber: completedRow.invoiceNumber,
          airline: completedRow.airline,
          origin: completedRow.origin,
          destination: completedRow.destination,
          baggage: completedRow.baggage,
          taxesAndFees: completedRow.taxesAndFees,
          serviceFee: completedRow.serviceFee,
          notes: completedRow.notes,
          passengerName: completedRow.passengerName,
          passengerId: completedRow.passengerId,
          passengerPhone: completedRow.passengerPhone,
          passengerEmail: completedRow.passengerEmail,
          flightNumber: completedRow.flightNumber,
          route: completedRow.route,
          flightDate: completedRow.flightDate,
          flightTime: completedRow.flightTime,
          seatClass: completedRow.seatClass,
          ticketQuantity: completedRow.ticketQuantity,
          unitPrice: completedRow.unitPrice,
          qrData: completedRow.qrData,
          useLocalQR: completedRow.useLocalQR,
          paymentStatus: "pending_payment",
        });
      }

      const savedHistory = saveRecentInvoicesBatch(snapshotsToSave);
      setRows((prev) => prev.map((r) => updatedMap.get(r.rowIndex) || r));
      onInvoicesSaved(savedHistory);

      setBatchReport({
        processedAt: new Date().toLocaleTimeString("vi-VN"),
        totalRows: rows.length,
        createdCount: validRows.length,
        skippedInvalidCount: invalidRows.length,
        duplicateCount,
      });

      toast.success(
        invalidRows.length > 0
          ? `Đã tạo ${validRows.length} hóa đơn hợp lệ (bỏ qua ${invalidRows.length} dòng lỗi)`
          : `Đã tạo thành công ${validRows.length} hóa đơn & lưu vào lịch sử!`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể xử lý lô hóa đơn CSV");
    } finally {
      setIsProcessing(false);
      setProgress(null);
    }
  };

  const handleExportCombinedPdf = async () => {
    const targetRows = generatedRows.length > 0 ? generatedRows : validRows;
    if (targetRows.length === 0 || isExportingBatchPdf) return;

    const elements = targetRows
      .map((row) => batchPdfRefs.current[`${row.rowIndex}-${row.invoiceNumber}`])
      .filter((el): el is HTMLDivElement => el !== null && el !== undefined);

    if (elements.length === 0) {
      toast.error("Không tìm thấy dữ liệu hóa đơn để xuất PDF.");
      return;
    }

    setIsExportingBatchPdf(true);
    try {
      await exportElementsToMultiPagePdf({
        elements,
        filename: `hoa-don-hang-loat-${numbering.prefix.replace(/[^a-zA-Z0-9-_]/g, "") || "batch"}.pdf`,
      });
      toast.success(`Đã xuất ${elements.length} hóa đơn ra tệp PDF!`);
    } catch {
      toast.error("Không thể xuất tệp PDF hàng loạt.");
    } finally {
      setIsExportingBatchPdf(false);
    }
  };

  const handleExportPreviewRowPdf = async () => {
    if (!previewRow || !singleModalInvoiceRef.current || isExportingSinglePdf) return;
    setIsExportingSinglePdf(true);
    try {
      await exportElementToPdf({
        element: singleModalInvoiceRef.current,
        filename: `hoa-don-${previewRow.invoiceNumber}.pdf`,
      });
      toast.success(`Đã tải PDF hóa đơn ${previewRow.invoiceNumber}`);
    } catch {
      toast.error("Không thể xuất PDF hóa đơn này.");
    } finally {
      setIsExportingSinglePdf(false);
    }
  };

  const sampleFirstNumber = formatSequentialInvoiceNumber(0, numbering);
  const sampleSecondNumber = formatSequentialInvoiceNumber(1, numbering);

  return (
    <div className="min-h-dvh bg-[#EDF1F6] dark:bg-gray-950 py-5 px-4 sm:py-8 sm:px-6">
      <div className="mx-auto w-full max-w-6xl space-y-5">
        <header className="overflow-hidden rounded-xl border border-[#CBD7E4] bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="h-1 w-full bg-gradient-to-r from-[#002855] via-[#005BAC] to-[#D4A017]" />
          <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#D4A017] bg-[#002855]">
                <FileSpreadsheet className="h-5 w-5 text-[#FFD700]" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#005BAC] dark:text-blue-400">
                  Trung tâm Hàng không Việt Nam · Xử lý hàng loạt
                </p>
                <h1 className="mt-0.5 text-lg font-bold tracking-tight text-[#0F172A] dark:text-gray-100 sm:text-xl [text-wrap:balance]">
                  Tạo hóa đơn hàng loạt từ tệp CSV
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onBackToSingle}
                className="h-9 rounded-lg border-[#CBD7E4] px-3 text-xs font-medium text-[#002855] hover:bg-[#EEF3F8] dark:border-gray-700 dark:text-blue-300 dark:hover:bg-gray-800 whitespace-nowrap"
              >
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                Quay lại hóa đơn lẻ
              </Button>
              <div className="shrink-0 rounded-lg bg-white px-2 py-1 dark:bg-white/95">
                <img
                  src={bannerLogo}
                  alt="VNPAY × VietQR"
                  className="h-8 w-auto max-w-[160px] object-contain"
                />
              </div>
            </div>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <section className="overflow-hidden rounded-xl border border-[#CBD7E4] bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
            <div className="mb-3 flex items-center gap-2">
              <Upload className="h-4 w-4 text-[#005BAC] dark:text-blue-400" />
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-gray-100">
                1. Tải lên tệp CSV
              </h2>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileInputChange}
              className="hidden"
            />

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors ${
                isDragging
                  ? "border-[#005BAC] bg-[#EEF5FC] dark:border-blue-400 dark:bg-blue-950/30"
                  : "border-[#CBD7E4] bg-[#F7F9FC] hover:border-[#005BAC] dark:border-gray-700 dark:bg-gray-800/60 dark:hover:border-blue-400"
              }`}
            >
              <FileSpreadsheet className="h-8 w-8 text-[#005BAC] dark:text-blue-400" />
              <p className="mt-2 text-xs font-semibold text-[#0F172A] dark:text-gray-100">
                {fileName ? fileName : "Chọn hoặc kéo thả tệp .CSV vào đây"}
              </p>
              <p className="mt-1 text-[11px] text-[#64748B] dark:text-gray-400">
                Tối đa {MAX_BATCH_CSV_ROWS} dòng / 5 MB · Hỗ trợ cột Việt/Anh
              </p>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownloadSampleCsv}
                className="h-9 flex-1 rounded-lg border-[#CBD7E4] text-xs font-medium text-[#002855] hover:bg-[#F2F7FC] dark:border-gray-700 dark:text-blue-300 dark:hover:bg-gray-800 whitespace-nowrap"
              >
                <Download className="mr-1.5 h-3.5 w-3.5" />
                Tải CSV mẫu
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleLoadSampleData}
                className="h-9 flex-1 rounded-lg border-[#CBD7E4] text-xs font-medium text-[#002855] hover:bg-[#F2F7FC] dark:border-gray-700 dark:text-blue-300 dark:hover:bg-gray-800 whitespace-nowrap"
              >
                <ClipboardList className="mr-1.5 h-3.5 w-3.5" />
                Nạp dữ liệu mẫu
              </Button>
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border border-[#CBD7E4] bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
            <div className="mb-3 flex items-center gap-2">
              <Hash className="h-4 w-4 text-[#005BAC] dark:text-blue-400" />
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-gray-100">
                2. Đánh số hóa đơn tự động
              </h2>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                  Tiền tố số hóa đơn
                </Label>
                <Input
                  value={numbering.prefix}
                  onChange={(e) => updateNumbering({ prefix: e.target.value.toUpperCase() })}
                  placeholder="VD: VE-202612-"
                  className="h-9 rounded-lg border-[#CBD7E4] font-mono text-xs uppercase dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                  maxLength={20}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                    Số bắt đầu
                  </Label>
                  <Input
                    type="number"
                    min={1}
                    max={999999}
                    value={numbering.startNumber}
                    onChange={(e) =>
                      updateNumbering({
                        startNumber: Math.max(1, parseInt(e.target.value, 10) || 1),
                      })
                    }
                    className="h-9 rounded-lg border-[#CBD7E4] font-mono text-xs tabular-nums dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                    Độ dài số thứ tự
                  </Label>
                  <Select
                    value={String(numbering.padding)}
                    onValueChange={(val) => updateNumbering({ padding: Number(val) || 4 })}
                  >
                    <SelectTrigger className="h-9 rounded-lg border-[#CBD7E4] text-xs dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="3">3 chữ số (001)</SelectItem>
                      <SelectItem value="4">4 chữ số (0001)</SelectItem>
                      <SelectItem value="5">5 chữ số (00001)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="rounded-lg border border-[#E3EAF2] bg-[#F7FAFE] px-3 py-2 text-xs text-[#475569] dark:border-gray-800 dark:bg-gray-800/50 dark:text-gray-300">
                <span className="text-[#64748B] dark:text-gray-400">Dãy số tự động: </span>
                <span className="font-mono font-semibold text-[#002855] dark:text-blue-300 tabular-nums">
                  {sampleFirstNumber}
                </span>
                <span className="mx-1.5 text-[#94A3B8]">→</span>
                <span className="font-mono font-semibold text-[#002855] dark:text-blue-300 tabular-nums">
                  {sampleSecondNumber}
                </span>
              </div>
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border border-[#CBD7E4] bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Landmark className="h-4 w-4 text-[#005BAC] dark:text-blue-400" />
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-gray-100">
                  3. Tài khoản mặc định
                </h2>
              </div>
              <span className="text-[11px] text-[#64748B] dark:text-gray-400">
                Dùng nếu CSV trống
              </span>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                  Ngân hàng mặc định
                </Label>
                <Select
                  value={defaultBankCode}
                  onValueChange={(val) => {
                    setDefaultBankCode(val);
                    handleReapplyDefaults(val, defaultAccountNumber, defaultAccountName);
                  }}
                >
                  <SelectTrigger className="h-9 rounded-lg border-[#CBD7E4] text-xs dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100">
                    <SelectValue placeholder="— Chọn ngân hàng —" />
                  </SelectTrigger>
                  <SelectContent className="max-h-[300px]">
                    {BANKS.map((bank) => (
                      <SelectItem key={bank.code} value={bank.code}>
                        {bank.name} · {bank.code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                    Số tài khoản
                  </Label>
                  <Input
                    value={defaultAccountNumber}
                    onChange={(e) => {
                      const nextAcc = e.target.value.replace(/\D/g, "");
                      setDefaultAccountNumber(nextAcc);
                      handleReapplyDefaults(defaultBankCode, nextAcc, defaultAccountName);
                    }}
                    placeholder="VD: 1029384756"
                    maxLength={19}
                    className="h-9 rounded-lg border-[#CBD7E4] font-mono text-xs tabular-nums dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-medium text-[#334155] dark:text-gray-200">
                    Tên chủ TK
                  </Label>
                  <Input
                    value={defaultAccountName}
                    onChange={(e) => {
                      const nextName = toUpperCaseNoAccent(e.target.value);
                      setDefaultAccountName(nextName);
                      handleReapplyDefaults(defaultBankCode, defaultAccountNumber, nextName);
                    }}
                    placeholder="TRUNG TAM HK"
                    className="h-9 rounded-lg border-[#CBD7E4] text-xs uppercase dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                  />
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Batch Processing Summary Report */}
        {batchReport && (
          <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-5 py-3.5 text-xs dark:border-green-900/50 dark:bg-green-950/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-[#15803D] dark:text-green-400">
                Báo cáo xử lý hàng loạt lúc {batchReport.processedAt}
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-medium text-[#334155] dark:text-gray-300 tabular-nums">
                <span>Tổng: {batchReport.totalRows} dòng</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#15803D] dark:text-green-400">
                  Tạo thành công: {batchReport.createdCount}
                </span>
                <span aria-hidden="true">·</span>
                <span className={batchReport.skippedInvalidCount > 0 ? "text-[#DC2626] dark:text-red-400" : ""}>
                  Dòng lỗi bỏ qua: {batchReport.skippedInvalidCount}
                </span>
                {batchReport.duplicateCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#B45309] dark:text-amber-400">
                      Trùng lặp phát hiện: {batchReport.duplicateCount}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Row/Column Error Breakdown Box */}
        {invalidRows.length > 0 && (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs dark:border-red-900/50 dark:bg-red-950/30">
            <p className="flex items-center gap-1.5 font-bold text-[#B91C1C] dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Phát hiện {invalidRows.length} dòng có dữ liệu lỗi (các dòng hợp lệ vẫn được giữ nguyên để xuất):
            </p>
            <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto pl-5 list-disc text-[#991B1B] dark:text-red-200">
              {invalidRows.map((bad) =>
                bad.cellErrors.map((err, idx) => (
                  <li key={`${bad.rowIndex}-${idx}`}>
                    <strong className="font-mono">Dòng #{bad.rowIndex}</strong> · Cột{" "}
                    <strong>{err.column}</strong>: {err.message}
                  </li>
                ))
              )}
            </ul>
          </div>
        )}

        {/* Parsed CSV Queue Table */}
        <section className="overflow-hidden rounded-xl border border-[#CBD7E4] bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="flex flex-col gap-3 border-b border-[#E3EAF2] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:border-gray-800">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-gray-100">
                Danh sách xem trước từ CSV
              </h2>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#64748B] dark:text-gray-400 tabular-nums">
                <span>Tổng {rows.length} dòng</span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-[#16A34A] dark:text-green-400">
                  {validRows.length} hợp lệ
                </span>
                {invalidRows.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[#DC2626] dark:text-red-400">
                      {invalidRows.length} dòng lỗi
                    </span>
                  </>
                )}
                {generatedRows.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#005BAC] dark:text-blue-400">
                      {generatedRows.length} đã tạo xong
                    </span>
                  </>
                )}
              </div>
            </div>

            {rows.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleClearCsv}
                  disabled={isProcessing}
                  className="h-9 rounded-lg border-[#CBD7E4] px-3 text-xs font-medium text-[#475569] hover:bg-[#F7F9FC] dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800 whitespace-nowrap"
                >
                  Xóa danh sách
                </Button>

                {validRows.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleExportCombinedPdf}
                    disabled={isExportingBatchPdf || isProcessing}
                    className="h-9 rounded-lg border-[#CBD7E4] px-3 text-xs font-medium text-[#002855] hover:bg-[#EEF3F8] dark:border-gray-700 dark:text-blue-300 dark:hover:bg-gray-800 whitespace-nowrap"
                  >
                    {isExportingBatchPdf ? (
                      <>
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        Đang gộp PDF...
                      </>
                    ) : (
                      <>
                        <Download className="mr-1.5 h-3.5 w-3.5" />
                        Tải PDF gộp ({generatedRows.length > 0 ? generatedRows.length : validRows.length})
                      </>
                    )}
                  </Button>
                )}

                <Button
                  type="button"
                  size="sm"
                  onClick={handleGenerateBatch}
                  disabled={validRows.length === 0 || isProcessing}
                  className="h-9 rounded-lg bg-[#002855] px-4 text-xs font-semibold text-white hover:bg-[#004B87] disabled:opacity-45 dark:bg-blue-700 dark:hover:bg-blue-600 whitespace-nowrap"
                >
                  {isProcessing && progress ? (
                    <>
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      Đang tạo {progress.current}/{progress.total}...
                    </>
                  ) : (
                    <>
                      <FileText className="mr-1.5 h-3.5 w-3.5" />
                      Tạo {validRows.length} hóa đơn hợp lệ
                    </>
                  )}
                </Button>
              </div>
            )}
          </div>

          {rows.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <FileSpreadsheet className="mx-auto h-10 w-10 text-[#94A3B8] dark:text-gray-600" />
              <p className="mt-3 text-sm font-semibold text-[#334155] dark:text-gray-200">
                Chưa có tệp CSV nào được nạp
              </p>
              <p className="mx-auto mt-1 max-w-lg text-xs leading-relaxed text-[#64748B] dark:text-gray-400">
                Tải lên tệp CSV chứa danh sách hành khách, chuyến bay, giá vé, thuế phí và tài khoản nhận, hoặc bấm &ldquo;Nạp dữ liệu mẫu&rdquo; để kiểm thử quy trình kiểm tra lỗi và đánh số tự động.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E3EAF2] bg-[#F7F9FC] text-[11px] font-semibold uppercase tracking-[0.05em] text-[#64748B] dark:border-gray-800 dark:bg-gray-800/60 dark:text-gray-400">
                    <th className="px-4 py-2.5">Số hóa đơn</th>
                    <th className="px-4 py-2.5">PNR</th>
                    <th className="px-4 py-2.5">Hành khách &amp; hành trình</th>
                    <th className="px-4 py-2.5">Ngân hàng &amp; STK</th>
                    <th className="px-4 py-2.5 text-right">SL</th>
                    <th className="px-4 py-2.5 text-right">Tổng tiền</th>
                    <th className="px-4 py-2.5">Kiểm tra</th>
                    <th className="px-4 py-2.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3EAF2] text-xs dark:divide-gray-800">
                  {rows.map((row) => {
                    const bankName = bankNameMap.get(row.bankCode) || row.bankCode || "—";
                    return (
                      <tr
                        key={`${row.rowIndex}-${row.invoiceNumber}`}
                        className="transition-colors hover:bg-[#F7FAFE] dark:hover:bg-gray-800/40"
                      >
                        <td className="px-4 py-3 font-mono font-bold text-[#002855] dark:text-blue-300 tabular-nums whitespace-nowrap">
                          {row.invoiceNumber}
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-[#0F172A] dark:text-gray-100 tabular-nums whitespace-nowrap">
                          {row.bookingCode}
                        </td>
                        <td className="px-4 py-3 min-w-[200px]">
                          <p className="font-semibold text-[#0F172A] dark:text-gray-100 truncate max-w-[240px]">
                            {row.passengerName || "Khách lẻ"}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-gray-400">
                            {row.airline ? `${row.airline} · ` : ""}
                            {row.route || "—"}
                            {row.flightNumber ? ` · ${row.flightNumber}` : ""}
                            {row.flightDate ? ` · ${row.flightDate}` : ""}
                          </p>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <p className="font-medium text-[#0F172A] dark:text-gray-100">{bankName}</p>
                          <p className="mt-0.5 font-mono text-[11px] text-[#64748B] dark:text-gray-400 tabular-nums">
                            {row.accountNumber || "Thiếu STK"}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#0F172A] dark:text-gray-100">
                          {row.ticketQuantity}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#005BAC] dark:text-blue-400 whitespace-nowrap">
                          {row.amount ? formatVndCurrency(row.amount) : "Tùy chuyển"}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {row.status === "generated" ? (
                            <span className="inline-flex items-center gap-1 font-medium text-[#16A34A] dark:text-green-400">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Đã tạo &amp; lưu
                            </span>
                          ) : row.status === "invalid" ? (
                            <span className="inline-flex items-center gap-1 font-medium text-[#DC2626] dark:text-red-400">
                              <AlertCircle className="h-3.5 w-3.5" />
                              {row.errors[0]}
                            </span>
                          ) : (
                            <span className="font-medium text-[#475569] dark:text-gray-300">
                              Sẵn sàng
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setPreviewRow(row)}
                              className="h-8 rounded-md border-[#CBD7E4] px-2.5 text-[11px] font-medium text-[#002855] hover:bg-[#EEF3F8] dark:border-gray-700 dark:text-blue-300 dark:hover:bg-gray-800 whitespace-nowrap"
                            >
                              <Eye className="mr-1 h-3 w-3" />
                              Xem
                            </Button>
                            <button
                              type="button"
                              onClick={() => handleRemoveRow(row.rowIndex)}
                              aria-label={`Xóa dòng ${row.invoiceNumber}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#64748B] transition-colors hover:bg-red-50 hover:text-red-600 dark:text-gray-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Offscreen Staging Area for Multi-Page Batch PDF Capture */}
      {validRows.length > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed left-[-99999px] top-0 w-[820px] space-y-6"
        >
          {(generatedRows.length > 0 ? generatedRows : validRows).map((row) => {
            const refKey = `${row.rowIndex}-${row.invoiceNumber}`;
            return (
              <div
                key={`pdf-${refKey}`}
                ref={(el) => {
                  batchPdfRefs.current[refKey] = el;
                }}
              >
                <AirlineInvoiceSheet
                  bankCode={row.bankCode}
                  accountNumber={row.accountNumber}
                  accountName={row.accountName}
                  amount={row.amount}
                  message={row.message}
                  qrValue={row.qrData}
                  qrData={row.qrData}
                  useLocalQR={row.useLocalQR}
                  bookingCode={row.bookingCode}
                  invoiceNumber={row.invoiceNumber}
                  airline={row.airline}
                  origin={row.origin}
                  destination={row.destination}
                  baggage={row.baggage}
                  taxesAndFees={row.taxesAndFees}
                  serviceFee={row.serviceFee}
                  notes={row.notes}
                  passengerName={row.passengerName}
                  passengerId={row.passengerId}
                  passengerPhone={row.passengerPhone}
                  passengerEmail={row.passengerEmail}
                  flightNumber={row.flightNumber}
                  route={row.route}
                  flightDate={row.flightDate}
                  flightTime={row.flightTime}
                  seatClass={row.seatClass}
                  ticketQuantity={row.ticketQuantity}
                  unitPrice={row.unitPrice}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Single Row Preview Modal */}
      {previewRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-[2px] sm:p-5"
          onClick={() => setPreviewRow(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="batch-row-preview-title"
        >
          <div
            className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#CBD7E4] bg-[#EDF1F6] shadow-2xl dark:border-gray-700 dark:bg-gray-950"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#CBD7E4] bg-white px-5 py-3 dark:border-gray-800 dark:bg-gray-900">
              <div className="min-w-0">
                <h2
                  id="batch-row-preview-title"
                  className="truncate text-sm font-bold text-[#0F172A] dark:text-gray-100"
                >
                  Hóa đơn {previewRow.invoiceNumber} · {previewRow.passengerName || previewRow.bookingCode}
                </h2>
                <p className="text-xs text-[#64748B] dark:text-gray-400">
                  Dòng #{previewRow.rowIndex} từ tệp CSV
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={handleExportPreviewRowPdf}
                  disabled={isExportingSinglePdf}
                  className="h-9 rounded-lg bg-[#002855] px-3.5 text-xs font-semibold text-white hover:bg-[#004B87] dark:bg-blue-700 dark:hover:bg-blue-600 whitespace-nowrap"
                >
                  {isExportingSinglePdf ? (
                    <>
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      Đang xuất PDF...
                    </>
                  ) : (
                    <>
                      <Download className="mr-1.5 h-3.5 w-3.5" />
                      Tải PDF hóa đơn này
                    </>
                  )}
                </Button>
                <button
                  type="button"
                  onClick={() => setPreviewRow(null)}
                  aria-label="Đóng cửa sổ xem hóa đơn"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#CBD7E4] bg-white text-[#475569] hover:bg-[#F7F9FC] dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              <AirlineInvoiceSheet
                invoiceRef={singleModalInvoiceRef}
                bankCode={previewRow.bankCode}
                accountNumber={previewRow.accountNumber}
                accountName={previewRow.accountName}
                amount={previewRow.amount}
                message={previewRow.message}
                qrValue={previewRow.qrData}
                qrData={previewRow.qrData}
                useLocalQR={previewRow.useLocalQR}
                bookingCode={previewRow.bookingCode}
                invoiceNumber={previewRow.invoiceNumber}
                airline={previewRow.airline}
                origin={previewRow.origin}
                destination={previewRow.destination}
                baggage={previewRow.baggage}
                taxesAndFees={previewRow.taxesAndFees}
                serviceFee={previewRow.serviceFee}
                notes={previewRow.notes}
                passengerName={previewRow.passengerName}
                passengerId={previewRow.passengerId}
                passengerPhone={previewRow.passengerPhone}
                passengerEmail={previewRow.passengerEmail}
                flightNumber={previewRow.flightNumber}
                route={previewRow.route}
                flightDate={previewRow.flightDate}
                flightTime={previewRow.flightTime}
                seatClass={previewRow.seatClass}
                ticketQuantity={previewRow.ticketQuantity}
                unitPrice={previewRow.unitPrice}
                isPreview
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
