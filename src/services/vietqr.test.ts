import { describe, it, expect } from "vitest";
import {
  createVietQRRequest,
  getVietQRImageUrl,
  resolveVerifiedVietQr,
} from "./vietqr";
import { verifyVietQrCrc } from "@/lib/vietqr-builder";

describe("vietqr service", () => {
  it("builds VietQR request with sanitized amount and transfer reference", () => {
    const result = createVietQRRequest(
      "970422",
      "123456789",
      "Nguyễn Văn A",
      "500.000",
      "Thanh toán vé VN210"
    );

    expect(result.accountNo).toBe("123456789");
    expect(result.accountName).toBe("NGUYEN VAN A");
    expect(result.acqId).toBe("970422");
    expect(result.amount).toBe("500000");
    expect(result.addInfo).toBe("THANH TOAN VE VN210");
    expect(result.format).toBe("text");
    expect(result.template).toBe("compact");
  });

  it("handles optional amount and message cleanly", () => {
    const result = createVietQRRequest("970422", "123456789", "NGUYEN VAN A");

    expect(result.accountNo).toBe("123456789");
    expect(result.amount).toBe("");
    expect(result.addInfo).toBe("");
  });

  it("encodes Quicklink URL query params safely", () => {
    const url = getVietQRImageUrl(
      "970436",
      "1029384756",
      "TRUNG TÂM HÀNG KHÔNG",
      "3.700.000",
      "Thanh toán vé VN8K92"
    );
    expect(url).toContain("https://img.vietqr.io/image/970436-1029384756-compact.jpg?");
    expect(url).toContain("amount=3700000");
    expect(url).toContain("addInfo=THANH+TOAN+VE+VN8K92");
    expect(url).toContain("accountName=TRUNG+TAM+HANG+KHONG");
  });

  it("resolves verified local EMVCo VietQR payload with valid CRC-16", async () => {
    const res = await resolveVerifiedVietQr({
      bankCode: "970436",
      accountNumber: "1029384756",
      accountName: "NGUYEN VAN AN",
      amount: 1850000,
      message: "THANH TOAN VE VN210",
    });

    expect(res.source).toBe("emv-local");
    expect(verifyVietQrCrc(res.qrCode)).toBe(true);
    expect(res.qrCode).toContain("54071850000");
  });
});