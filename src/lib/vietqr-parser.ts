import { BANKS } from "@/data/banks";
import { formatVndInput } from "@/lib/currency";
import { resolveBankCode } from "@/lib/csv-batch";
import { toUpperCaseNoAccent } from "@/lib/string-utils";
import { verifyVietQrCrc } from "@/lib/vietqr-builder";

export interface ParsedVietQrPayee {
  bankCode: string;
  accountNumber: string;
  accountName: string;
  amount: string;
  message: string;
  sourceFormat: "vietqr" | "local" | "quicklink";
  crcValid?: boolean;
}

/**
 * Parses EMVCo / VietQR Tag-Length-Value (TLV) segments:
 * 2-char Tag + 2-digit decimal Length + Value.
 */
export function parseEmvTlv(payload: string): Map<string, string> {
  const result = new Map<string, string>();
  let cursor = 0;

  while (cursor + 4 <= payload.length) {
    const tag = payload.slice(cursor, cursor + 2);
    const lenStr = payload.slice(cursor + 2, cursor + 4);
    if (!/^\d{2}$/.test(lenStr)) {
      break;
    }
    const len = parseInt(lenStr, 10);
    const valueStart = cursor + 4;
    const valueEnd = valueStart + len;
    if (valueEnd > payload.length) {
      break;
    }
    result.set(tag, payload.slice(valueStart, valueEnd));
    cursor = valueEnd;
  }

  return result;
}

function resolveBinOrBank(rawBank: string): string {
  const trimmed = rawBank.trim();
  if (!trimmed) return "";

  const resolved = resolveBankCode(trimmed);
  if (resolved) return resolved;

  const byPrefix = BANKS.find((b) => trimmed.startsWith(b.code));
  return byPrefix ? byPrefix.code : "";
}

function parseQuicklinkUrl(rawText: string): ParsedVietQrPayee | null {
  try {
    const url = new URL(rawText.trim());
    if (url.hostname !== "img.vietqr.io" && !url.hostname.endsWith(".vietqr.io")) {
      return null;
    }

    // Expected path: /image/<bank>-<account>-<template>.jpg
    const match = url.pathname.match(/\/image\/([a-zA-Z0-9]+)-([a-zA-Z0-9]+)(?:-[a-zA-Z0-9]+)?\./);
    if (!match) return null;

    const bankCode = resolveBinOrBank(match[1]);
    const accountNumber = match[2].trim();
    if (!bankCode || !accountNumber) return null;

    const amount = formatVndInput(url.searchParams.get("amount") || "");
    const message = (url.searchParams.get("addInfo") || "").trim();
    const accountName = toUpperCaseNoAccent(url.searchParams.get("accountName") || "");

    return {
      bankCode,
      accountNumber,
      accountName,
      amount,
      message,
      sourceFormat: "quicklink",
    };
  } catch {
    return null;
  }
}

function parsePipeLocalQr(rawText: string): ParsedVietQrPayee | null {
  const parts = rawText.trim().split("|");
  if (parts.length < 2) return null;

  const bankCode = resolveBinOrBank(parts[0] || "");
  const accountNumber = (parts[1] || "").trim().replace(/\s+/g, "");
  if (!bankCode || !accountNumber) return null;

  const accountName = toUpperCaseNoAccent(parts[2] || "");
  const rawAmount = (parts[3] || "").trim();
  const amount = rawAmount === "0" ? "" : formatVndInput(rawAmount);
  const message = (parts[4] || "").trim();

  return {
    bankCode,
    accountNumber,
    accountName,
    amount,
    message,
    sourceFormat: "local",
  };
}

function extractBeneficiaryFromTag(tagValue: string): { bankCode: string; accountNumber: string } | null {
  const nested = parseEmvTlv(tagValue);
  if (nested.size === 0) return null;

  const guid = (nested.get("00") || "").toUpperCase();
  const beneficiaryRaw = nested.get("01") || "";
  if (!beneficiaryRaw) return null;

  // Standard VietQR (NAPAS GUID A000000727) nests tag 00 (BIN) and tag 01 (Account No) inside 38.01
  const sub = parseEmvTlv(beneficiaryRaw);
  if (sub.size > 0 && (sub.has("00") || sub.has("01"))) {
    const rawBin = sub.get("00") || "";
    const rawAcc = (sub.get("01") || "").trim();
    const bankCode = resolveBinOrBank(rawBin);
    if (bankCode && rawAcc) {
      return { bankCode, accountNumber: rawAcc };
    }
  }

  // Fallback for NAPAS/wallet formats where 38.01 or 26..51 stores BIN/bank directly
  if (guid === "A000000727" && beneficiaryRaw.length >= 7) {
    const possibleBin = beneficiaryRaw.slice(0, 6);
    const bankCode = resolveBinOrBank(possibleBin);
    if (bankCode) {
      return { bankCode, accountNumber: beneficiaryRaw.slice(6).trim() };
    }
  }

  return null;
}

function parseEmvVietQr(rawText: string): ParsedVietQrPayee | null {
  const trimmed = rawText.trim();
  const top = parseEmvTlv(trimmed);
  if (!top.has("00") || top.size < 2) return null;

  const hasCrcTag = top.has("63");
  const crcValid = hasCrcTag ? verifyVietQrCrc(trimmed) : undefined;
  if (hasCrcTag && !crcValid) {
    return null;
  }

  // Prefer tag 38 (NAPAS VietQR standard), then fall back to tags 26..51
  let beneficiary: { bankCode: string; accountNumber: string } | null = null;
  const tag38 = top.get("38");
  if (tag38) {
    beneficiary = extractBeneficiaryFromTag(tag38);
  }

  if (!beneficiary) {
    for (let tagNum = 26; tagNum <= 51; tagNum++) {
      const val = top.get(String(tagNum));
      if (val) {
        beneficiary = extractBeneficiaryFromTag(val);
        if (beneficiary) break;
      }
    }
  }

  if (!beneficiary) return null;

  const accountName = toUpperCaseNoAccent(top.get("59") || "");
  const rawAmount = top.get("54") || "";
  const amount = formatVndInput(rawAmount.split(".")[0] || "");

  let message = "";
  const tag62 = top.get("62");
  if (tag62) {
    const addData = parseEmvTlv(tag62);
    message = (addData.get("08") || addData.get("05") || addData.get("01") || "").trim();
  }

  return {
    bankCode: beneficiary.bankCode,
    accountNumber: beneficiary.accountNumber,
    accountName,
    amount,
    message,
    sourceFormat: "vietqr",
    crcValid,
  };
}

/**
 * Decodes payee details from a scanned QR code string.
 * Enforces CRC-16 checksum verification on EMVCo/NAPAS VietQR payloads and strict hostname checks on Quicklink URLs.
 */
export function parseVietQrPayload(rawText: string): ParsedVietQrPayee | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return parseQuicklinkUrl(trimmed);
  }

  if (trimmed.includes("|")) {
    return parsePipeLocalQr(trimmed);
  }

  return parseEmvVietQr(trimmed);
}
