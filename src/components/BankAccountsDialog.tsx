import { useEffect, useState } from "react";
import { BookmarkPlus, Check, Copy, Landmark, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { BANKS } from "@/data/banks";
import {
  deleteBeneficiaryAccount,
  loadBeneficiaryAccounts,
  saveBeneficiaryAccount,
  type SavedBeneficiaryAccount,
} from "@/lib/beneficiary-accounts";
import { isValidNapasBin } from "@/lib/vietqr-builder";

interface BankAccountsDialogProps {
  currentBankCode: string;
  currentAccountNumber: string;
  currentAccountName: string;
  onSelectAccount?: (account: {
    bankCode: string;
    accountNumber: string;
    accountName: string;
  }) => void;
  triggerLabel?: string;
}

export function BankAccountsDialog({
  currentBankCode,
  currentAccountNumber,
  currentAccountName,
  onSelectAccount,
  triggerLabel = "Danh bạ tài khoản thụ hưởng",
}: BankAccountsDialogProps) {
  const [open, setOpen] = useState(false);
  const [savedAccounts, setSavedAccounts] = useState<SavedBeneficiaryAccount[]>(() =>
    loadBeneficiaryAccounts()
  );

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  const canSaveCurrent =
    isValidNapasBin(currentBankCode) &&
    currentAccountNumber.trim().length > 0 &&
    !savedAccounts.some(
      (acc) =>
        acc.bankCode === currentBankCode.trim() &&
        acc.accountNumber === currentAccountNumber.trim()
    );

  const handleSaveCurrent = () => {
    if (!canSaveCurrent) return;
    const next = saveBeneficiaryAccount({
      bankCode: currentBankCode,
      accountNumber: currentAccountNumber,
      accountName: currentAccountName,
    });
    setSavedAccounts(next);
    toast.success("Đã lưu tài khoản thụ hưởng vào danh bạ trình duyệt");
  };

  const handleDelete = (id: string) => {
    const next = deleteBeneficiaryAccount(id);
    setSavedAccounts(next);
    toast.success("Đã xóa tài khoản khỏi danh bạ");
  };

  const handleCopy = async (accountNumber: string) => {
    try {
      await navigator.clipboard.writeText(accountNumber);
      toast.success(`Đã sao chép số tài khoản ${accountNumber}`);
    } catch {
      toast.error("Không thể sao chép số tài khoản");
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSavedAccounts(loadBeneficiaryAccounts());
          setOpen(true);
        }}
        className="no-print inline-flex items-center gap-1.5 text-xs font-medium text-[#005BAC] underline decoration-[#005BAC]/35 underline-offset-2 hover:text-[#002855] dark:text-blue-300 dark:decoration-blue-400/40 whitespace-nowrap"
      >
        <Landmark className="h-3.5 w-3.5" />
        {triggerLabel}
        {savedAccounts.length > 0 ? ` (${savedAccounts.length})` : ""}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Danh bạ tài khoản thụ hưởng đã lưu"
        >
          <div
            className="flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[#CBD7E4] bg-white shadow-xl dark:border-gray-700 dark:bg-gray-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E3EAF2] px-5 py-3.5 dark:border-gray-800">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-gray-100">
                  Danh bạ tài khoản thụ hưởng
                </h3>
                <p className="text-xs text-[#64748B] dark:text-gray-400">
                  Chỉ hiển thị các tài khoản thực tế bạn đã lưu trên trình duyệt
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#EEF3F8] dark:text-gray-400 dark:hover:bg-gray-800"
                aria-label="Đóng"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {canSaveCurrent && (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2.5 dark:border-blue-900/60 dark:bg-blue-950/40">
                  <div className="min-w-0 text-xs">
                    <p className="font-semibold text-[#1E3A8A] dark:text-blue-200 truncate">
                      Tài khoản đang nhập: {currentAccountNumber}
                    </p>
                    <p className="text-[#3B82F6] dark:text-blue-300 truncate">
                      {BANKS.find((b) => b.code === currentBankCode)?.name || currentBankCode}
                      {currentAccountName ? ` · ${currentAccountName}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveCurrent}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#002855] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#004B87] dark:bg-blue-700 whitespace-nowrap"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    Lưu tài khoản
                  </button>
                </div>
              )}

              {savedAccounts.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#CBD7E4] bg-[#F7F9FC] px-4 py-8 text-center dark:border-gray-700 dark:bg-gray-800/40">
                  <p className="text-xs font-semibold text-[#334155] dark:text-gray-200">
                    Chưa có tài khoản thụ hưởng nào được lưu
                  </p>
                  <p className="mt-1 text-xs text-[#64748B] dark:text-gray-400">
                    Nhập ngân hàng và số tài khoản trên biểu mẫu rồi bấm &ldquo;Lưu tài khoản&rdquo; để dùng nhanh cho các lần sau.
                  </p>
                </div>
              ) : (
                savedAccounts.map((acc) => {
                  const bank = BANKS.find((b) => b.code === acc.bankCode);
                  const isCurrent =
                    acc.bankCode === currentBankCode && acc.accountNumber === currentAccountNumber;

                  return (
                    <div
                      key={acc.id}
                      className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-3 ${
                        isCurrent
                          ? "border-[#005BAC] bg-[#F2F7FC] dark:border-blue-400 dark:bg-blue-900/20"
                          : "border-[#CBD7E4] bg-white dark:border-gray-700 dark:bg-gray-800"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="mb-0.5 flex items-center gap-2">
                          {bank?.logo && (
                            <img src={bank.logo} alt="" className="h-5 w-5 rounded-sm object-contain" />
                          )}
                          <span className="truncate text-xs font-semibold text-[#0F172A] dark:text-gray-100">
                            {bank?.name || acc.bankCode}
                          </span>
                          {isCurrent && (
                            <span className="text-[11px] font-semibold text-[#005BAC] dark:text-blue-300">
                              · Đang chọn
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs text-[#475569] dark:text-gray-300">
                          {acc.accountName || "Chưa có tên chủ tài khoản"}
                        </p>
                        <p className="mt-0.5 font-mono text-[13px] font-semibold tabular-nums text-[#0F172A] dark:text-gray-100">
                          {acc.accountNumber}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {onSelectAccount && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectAccount({
                                bankCode: acc.bankCode,
                                accountNumber: acc.accountNumber,
                                accountName: acc.accountName,
                              });
                              setOpen(false);
                              toast.success(`Đã áp dụng tài khoản ${acc.accountNumber}`);
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded-md bg-[#002855] px-2.5 text-[11px] font-semibold text-white hover:bg-[#004B87] dark:bg-blue-700 whitespace-nowrap"
                          >
                            <Check className="h-3 w-3" />
                            Chọn
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCopy(acc.accountNumber)}
                          aria-label={`Sao chép ${acc.accountNumber}`}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-[#CBD7E4] bg-white px-2.5 text-[11px] font-medium text-[#005BAC] hover:bg-[#EEF3F8] dark:border-gray-600 dark:bg-gray-700 dark:text-blue-300 dark:hover:bg-gray-600 whitespace-nowrap"
                        >
                          <Copy className="h-3 w-3" />
                          Sao chép
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(acc.id)}
                          aria-label={`Xóa tài khoản ${acc.accountNumber}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#64748B] hover:bg-red-50 hover:text-red-600 dark:text-gray-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
