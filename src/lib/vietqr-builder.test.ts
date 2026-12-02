import { describe, it, expect } from "vitest";
import { buildVietQrPayload, crc16CcittFalse, verifyVietQrCrc } from "./vietqr-builder";
import { parseVietQrPayload } from "./vietqr-parser";

describe("vietqr-builder", () => {
  it("computes standard EMVCo CRC-16/CCITT-FALSE checksum", () => {
    const built = buildVietQrPayload({
      bankCode: "970436",
      accountNumber: "1029384756",
      accountName: "TRUNG TAM HANG KHONG VIET NAM",
      amount: 3700000,
      message: "Thanh toán vé VN210 VN8K92",
    });

    expect(built.valid).toBe(true);
    expect(built.amountNumber).toBe(3700000);
    expect(built.normalizedAccountName).toBe("TRUNG TAM HANG KHONG VIET NAM".slice(0, 25));
    expect(built.normalizedMessage).toBe("THANH TOAN VE VN210 VN8K92");
    expect(verifyVietQrCrc(built.payload)).toBe(true);

    const parsedBack = parseVietQrPayload(built.payload);
    expect(parsedBack).toMatchObject({
      bankCode: "970436",
      accountNumber: "1029384756",
      amount: "3.700.000",
      message: "THANH TOAN VE VN210 VN8K92",
      crcValid: true,
    });
  });

  it("builds static QR when amount is 0 and rejects negative amounts or invalid BIN", () => {
    const staticQr = buildVietQrPayload({
      bankCode: "970422",
      accountNumber: "0888999777",
      amount: 0,
    });
    expect(staticQr.valid).toBe(true);
    expect(staticQr.payload.startsWith("000201010211")).toBe(true);
    expect(verifyVietQrCrc(staticQr.payload)).toBe(true);

    const negAmount = buildVietQrPayload({
      bankCode: "970422",
      accountNumber: "0888999777",
      amount: "-500000",
    });
    expect(negAmount.valid).toBe(false);

    const badBin = buildVietQrPayload({
      bankCode: "123",
      accountNumber: "0888999777",
    });
    expect(badBin.valid).toBe(false);
  });

  it("matches EMVCo reference test vector 000201...6304", () => {
    expect(crc16CcittFalse("123456789")).toBe("29B1");
  });
});
