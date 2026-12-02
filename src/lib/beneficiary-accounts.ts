import { toUpperCaseNoAccent } from "@/lib/string-utils";
import { isValidNapasBin } from "@/lib/vietqr-builder";

export const BENEFICIARY_ACCOUNTS_KEY = "vnpay_airline_beneficiaries_v1";

export interface SavedBeneficiaryAccount {
  id: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  label?: string;
  createdAt: string;
}

function getStorage(storage?: Storage): Storage | null {
  if (storage) return storage;
  if (typeof window !== "undefined" && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function loadBeneficiaryAccounts(storage?: Storage): SavedBeneficiaryAccount[] {
  const target = getStorage(storage);
  if (!target) return [];
  try {
    const raw = target.getItem(BENEFICIARY_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is SavedBeneficiaryAccount => {
      if (typeof item !== "object" || item === null) return false;
      const obj = item as Record<string, unknown>;
      return (
        typeof obj.id === "string" &&
        typeof obj.bankCode === "string" &&
        isValidNapasBin(obj.bankCode) &&
        typeof obj.accountNumber === "string" &&
        obj.accountNumber.trim().length > 0 &&
        typeof obj.accountName === "string"
      );
    });
  } catch {
    return [];
  }
}

export function saveBeneficiaryAccount(
  input: {
    bankCode: string;
    accountNumber: string;
    accountName: string;
    label?: string;
  },
  storage?: Storage
): SavedBeneficiaryAccount[] {
  const cleanBank = input.bankCode.trim();
  const cleanAcc = input.accountNumber.trim().replace(/\s+/g, "");
  if (!isValidNapasBin(cleanBank) || !cleanAcc) {
    return loadBeneficiaryAccounts(storage);
  }

  const existing = loadBeneficiaryAccounts(storage);
  const filtered = existing.filter(
    (item) => !(item.bankCode === cleanBank && item.accountNumber === cleanAcc)
  );

  const entry: SavedBeneficiaryAccount = {
    id:
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `ben_${Date.now().toString(36)}`,
    bankCode: cleanBank,
    accountNumber: cleanAcc,
    accountName: toUpperCaseNoAccent(input.accountName || ""),
    label: input.label?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };

  const next = [entry, ...filtered].slice(0, 25);
  const target = getStorage(storage);
  if (target) {
    try {
      target.setItem(BENEFICIARY_ACCOUNTS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function deleteBeneficiaryAccount(id: string, storage?: Storage): SavedBeneficiaryAccount[] {
  const next = loadBeneficiaryAccounts(storage).filter((item) => item.id !== id);
  const target = getStorage(storage);
  if (target) {
    try {
      target.setItem(BENEFICIARY_ACCOUNTS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }
  return next;
}
