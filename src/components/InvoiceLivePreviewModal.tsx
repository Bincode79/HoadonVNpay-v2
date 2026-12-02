import { useEffect, useState } from "react";
import { Eye, FileText, Loader2, Monitor, Smartphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AirlineInvoiceSheet, type AirlineInvoiceSheetProps } from "@/components/AirlineInvoice";

interface InvoiceLivePreviewModalProps
  extends Omit<
    AirlineInvoiceSheetProps,
    "isPreview" | "compact" | "invoiceRef" | "onExportPdf" | "onReset"
  > {
  open: boolean;
  onClose: () => void;
  onGenerate: () => void;
  canGenerate: boolean;
  isLoading: boolean;
}

export function InvoiceLivePreviewModal({
  open,
  onClose,
  onGenerate,
  canGenerate,
  isLoading,
  ...invoiceProps
}: InvoiceLivePreviewModalProps) {
  const [viewportMode, setViewportMode] = useState<"desktop" | "mobile">("desktop");

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-[2px] sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-preview-modal-title"
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#CBD7E4] bg-[#EDF1F6] shadow-2xl dark:border-gray-700 dark:bg-gray-950"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#CBD7E4] bg-white px-4 py-3 sm:px-6 dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EEF3F8] text-[#005BAC] dark:bg-gray-800 dark:text-blue-400">
              <Eye className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="live-preview-modal-title"
                className="truncate text-sm font-bold text-[#0F172A] dark:text-gray-100"
              >
                Xem trước hóa đơn trực tiếp
              </h2>
              <p className="truncate text-xs text-[#64748B] dark:text-gray-400">
                Kiểm tra đầy đủ thông tin hành khách, chuyến bay, thuế phí và mã VietQR trước khi xuất
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center rounded-lg border border-[#CBD7E4] bg-[#F7F9FC] p-0.5 dark:border-gray-700 dark:bg-gray-800">
              <button
                type="button"
                onClick={() => setViewportMode("desktop")}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  viewportMode === "desktop"
                    ? "bg-white text-[#002855] shadow-sm dark:bg-gray-900 dark:text-blue-300"
                    : "text-[#64748B] hover:text-[#0F172A] dark:text-gray-400 dark:hover:text-gray-200"
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
                Khổ A4
              </button>
              <button
                type="button"
                onClick={() => setViewportMode("mobile")}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  viewportMode === "mobile"
                    ? "bg-white text-[#002855] shadow-sm dark:bg-gray-900 dark:text-blue-300"
                    : "text-[#64748B] hover:text-[#0F172A] dark:text-gray-400 dark:hover:text-gray-200"
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                Di động
              </button>
            </div>

            <Button
              type="button"
              size="sm"
              disabled={!canGenerate}
              onClick={() => {
                onClose();
                onGenerate();
              }}
              className="h-9 rounded-lg bg-[#002855] px-3.5 text-xs font-semibold text-white hover:bg-[#004B87] disabled:opacity-45 dark:bg-blue-700 dark:hover:bg-blue-600 whitespace-nowrap"
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Đang xuất...
                </>
              ) : (
                <>
                  <FileText className="mr-1.5 h-3.5 w-3.5" />
                  Xuất hóa đơn &amp; mã QR
                </>
              )}
            </Button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ xem trước"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#CBD7E4] bg-white text-[#475569] transition-colors hover:bg-[#F7F9FC] hover:text-[#0F172A] dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div
            className={`mx-auto transition-[max-width] duration-200 ${
              viewportMode === "mobile" ? "max-w-[400px]" : "max-w-4xl"
            }`}
          >
            <AirlineInvoiceSheet
              {...invoiceProps}
              isPreview
              compact={viewportMode === "mobile"}
              isLoading={isLoading}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
