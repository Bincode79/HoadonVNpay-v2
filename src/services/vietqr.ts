import { parseVndAmount } from "@/lib/currency";
import { normalizeTransferMessage } from "@/lib/invoice-types";
import {
  buildVietQrPayload,
  sanitizeVietQrAccountName,
  verifyVietQrCrc,
} from "@/lib/vietqr-builder";

export interface VietQRRequest {
  accountNo: string;
  accountName: string;
  acqId: string;
  amount?: string;
  addInfo?: string;
  format?: string;
  template?: string;
}

export interface VietQRResponse {
  code: string;
  desc: string;
  data?: {
    qrCodeURL?: string;
    qrCode?: string;
    qrDataURL?: string;
  };
}

const API_BASE_URL = "https://api.vietqr.io/v2/generate";

export async function generateVietQR(request: VietQRRequest): Promise<VietQRResponse> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 6000);

  try {
    const response = await fetch(API_BASE_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(request),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`VietQR service responded with HTTP ${response.status}`);
    }

    const data: VietQRResponse = await response.json();
    if (data.code === "00" && data.data?.qrCode && !verifyVietQrCrc(data.data.qrCode)) {
      throw new Error("VietQR payload failed CRC-16 integrity verification");
    }

    return data;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export function createVietQRRequest(
  bankCode: string,
  accountNumber: string,
  accountName: string,
  amount?: string,
  message?: string
): VietQRRequest {
  const amountNum = parseVndAmount(amount);
  const cleanAddInfo = message ? normalizeTransferMessage(message) : "";

  return {
    accountNo: accountNumber.trim(),
    accountName: sanitizeVietQrAccountName(accountName || ""),
    acqId: bankCode.trim(),
    amount: amountNum > 0 ? String(amountNum) : "",
    addInfo: cleanAddInfo,
    format: "text",
    template: "compact",
  };
}

export function getVietQRImageUrl(
  bankCode: string,
  accountNumber: string,
  accountName: string,
  amount?: string,
  message?: string,
  template: string = "compact"
): string {
  const bank = encodeURIComponent(bankCode.trim());
  const acc = encodeURIComponent(accountNumber.trim());
  const params = new URLSearchParams();

  const amountNum = parseVndAmount(amount);
  if (amountNum > 0) params.set("amount", String(amountNum));

  const cleanInfo = message ? normalizeTransferMessage(message) : "";
  if (cleanInfo) params.set("addInfo", cleanInfo);

  const cleanName = sanitizeVietQrAccountName(accountName || "");
  if (cleanName) params.set("accountName", cleanName);

  const query = params.toString();
  return `https://img.vietqr.io/image/${bank}-${acc}-${encodeURIComponent(template)}.jpg${query ? `?${query}` : ""}`;
}

export interface ResolvedVietQrResult {
  qrCode: string;
  source: "emv-local" | "vietqr-api";
}

/**
 * Resolves a verified EMVCo/NAPAS VietQR payload with exact amount & transfer reference.
 * Uses canonical local EMVCo/CRC-16 builder directly when valid and optionally reconciles with VietQR API.
 */
export async function resolveVerifiedVietQr(params: {
  bankCode: string;
  accountNumber: string;
  accountName?: string;
  amount?: string | number;
  message?: string;
  preferRemoteApi?: boolean;
}): Promise<ResolvedVietQrResult> {
  const localBuild = buildVietQrPayload({
    bankCode: params.bankCode,
    accountNumber: params.accountNumber,
    accountName: params.accountName,
    amount: params.amount,
    message: params.message,
  });

  if (!localBuild.valid) {
    throw new Error(localBuild.errors[0] || "Dữ liệu VietQR không hợp lệ");
  }

  if (params.preferRemoteApi) {
    try {
      const request = createVietQRRequest(
        params.bankCode,
        params.accountNumber,
        params.accountName || "",
        localBuild.amountNumber > 0 ? String(localBuild.amountNumber) : "",
        localBuild.normalizedMessage
      );
      const response = await generateVietQR(request);
      if (response.code === "00" && response.data?.qrCode && verifyVietQrCrc(response.data.qrCode)) {
        return {
          qrCode: response.data.qrCode,
          source: "vietqr-api",
        };
      }
    } catch {
      // Fall through to verified local EMVCo payload
    }
  }

  return {
    qrCode: localBuild.payload,
    source: "emv-local",
  };
}
