import { describe, it, expect } from "vitest";
import { parseEmvTlv, parseVietQrPayload } from "./vietqr-parser";
import { crc16CcittFalse } from "./vietqr-builder";

function tlv(tag: string, value: string): string {
  return `${tag}${String(value.length).padStart(2, "0")}${value}`;
}

describe("parseEmvTlv", () => {
  it("extracts nested EMVCo TLV segments", () => {
    const raw = tlv("00", "01") + tlv("01", "12") + tlv("53", "704");
    const map = parseEmvTlv(raw);
    expect(map.get("00")).toBe("01");
    expect(map.get("01")).toBe("12");
    expect(map.get("53")).toBe("704");
  });
});

describe("parseVietQrPayload", () => {
  it("decodes standard EMVCo / NAPAS VietQR TLV payloads with valid CRC-16", () => {
    const beneficiary = tlv("00", "970436") + tlv("01", "1029384756");
    const tag38 = tlv("00", "A000000727") + tlv("01", beneficiary) + tlv("02", "QRIBFTTA");
    const tag62 = tlv("08", "THANH TOAN VE VN210");
    const unsigned =
      tlv("00", "01") +
      tlv("01", "12") +
      tlv("38", tag38) +
      tlv("53", "704") +
      tlv("54", "1850000") +
      tlv("58", "VN") +
      tlv("59", "NGUYEN VAN AN") +
      tlv("62", tag62) +
      "6304";
    const payload = `${unsigned}${crc16CcittFalse(unsigned)}`;

    const parsed = parseVietQrPayload(payload);
    expect(parsed).toEqual({
      bankCode: "970436",
      accountNumber: "1029384756",
      accountName: "NGUYEN VAN AN",
      amount: "1.850.000",
      message: "THANH TOAN VE VN210",
      sourceFormat: "vietqr",
      crcValid: true,
    });
  });

  it("rejects tampered EMVCo payloads with invalid CRC-16 checksum", () => {
    const beneficiary = tlv("00", "970436") + tlv("01", "1029384756");
    const tag38 = tlv("00", "A000000727") + tlv("01", beneficiary) + tlv("02", "QRIBFTTA");
    const tampered =
      tlv("00", "01") +
      tlv("01", "12") +
      tlv("38", tag38) +
      tlv("53", "704") +
      tlv("54", "1850000") +
      tlv("58", "VN") +
      tlv("63", "FFFF");

    expect(parseVietQrPayload(tampered)).toBeNull();
  });

  it("decodes local pipe-delimited QR strings", () => {
    const parsed = parseVietQrPayload(
      "970422|0888999777|TRUNG TAM HANG KHONG|3700000|THANH TOAN VE VN210"
    );
    expect(parsed).toEqual({
      bankCode: "970422",
      accountNumber: "0888999777",
      accountName: "TRUNG TAM HANG KHONG",
      amount: "3.700.000",
      message: "THANH TOAN VE VN210",
      sourceFormat: "local",
    });
  });

  it("decodes VietQR Quicklink URLs and rejects lookalike domains", () => {
    const parsed = parseVietQrPayload(
      "https://img.vietqr.io/image/970407-19034567890-compact.jpg?amount=2500000&addInfo=VE%20VN124&accountName=TRAN%20MINH"
    );
    expect(parsed).toEqual({
      bankCode: "970407",
      accountNumber: "19034567890",
      accountName: "TRAN MINH",
      amount: "2.500.000",
      message: "VE VN124",
      sourceFormat: "quicklink",
    });

    expect(
      parseVietQrPayload("https://evilvietqr.io/image/970407-19034567890-compact.jpg")
    ).toBeNull();
  });

  it("returns null for non-payment or malformed strings", () => {
    expect(parseVietQrPayload("")).toBeNull();
    expect(parseVietQrPayload("https://example.com/hello")).toBeNull();
    expect(parseVietQrPayload("random text")).toBeNull();
  });
});
