import { describe, it, expect } from "vitest";
import {
  buildSampleBatchCsv,
  formatSequentialInvoiceNumber,
  parseBatchInvoicesFromCsv,
  parseCsvRows,
  reapplyBatchNumbering,
  resolveBankCode,
} from "./csv-batch";

describe("parseCsvRows", () => {
  it("parses UTF-8 BOM, quoted commas, escaped quotes, and CRLF line endings", () => {
    const csv = `\uFEFFname,route,note\r\n"Nguyen, An","SGN - HAN","He said ""OK"""\r\nTran Binh,HAN - DAD,Simple`;
    const rows = parseCsvRows(csv);
    expect(rows).toEqual([
      ["name", "route", "note"],
      ["Nguyen, An", "SGN - HAN", 'He said "OK"'],
      ["Tran Binh", "HAN - DAD", "Simple"],
    ]);
  });
});

describe("resolveBankCode", () => {
  it("resolves BIN codes, short names, and common aliases", () => {
    expect(resolveBankCode("970436")).toBe("970436");
    expect(resolveBankCode("Vietcombank")).toBe("970436");
    expect(resolveBankCode("vcb")).toBe("970436");
    expect(resolveBankCode("MB Bank")).toBe("970422");
    expect(resolveBankCode("unknown")).toBe("");
  });
});

describe("formatSequentialInvoiceNumber", () => {
  it("formats zero-padded sequential invoice numbers", () => {
    const cfg = { prefix: "VE-202612-", startNumber: 15, padding: 4 };
    expect(formatSequentialInvoiceNumber(0, cfg)).toBe("VE-202612-0015");
    expect(formatSequentialInvoiceNumber(1, cfg)).toBe("VE-202612-0016");
  });
});

describe("parseBatchInvoicesFromCsv", () => {
  it("parses Vietnamese headers, applies auto-numbering, computes missing totals, and validates rows", () => {
    const csv = [
      "Ngân hàng,Số tài khoản,Tên tài khoản,Hành khách,Chuyến bay,Chặng bay,Số lượng,Đơn giá",
      "VCB,1029384756,Trung Tam Hang Khong,Nguyen Van An,VN210,SGN - HAN,2,1850000",
      "TCB,19034567890,Trung Tam Hang Khong,Tran Thi Binh,VN124,HAN - DAD,1,2500000",
      "INVALID,,Trung Tam Hang Khong,Khach Loi,VN999,SGN - PQC,1,1000000",
    ].join("\n");

    const rows = parseBatchInvoicesFromCsv(csv, {
      numbering: { prefix: "VE-202612-", startNumber: 10, padding: 4 },
    });

    expect(rows).toHaveLength(3);
    expect(rows[0].invoiceNumber).toBe("VE-202612-0010");
    expect(rows[0].bookingCode).toBe("PNR010");
    expect(rows[0].bankCode).toBe("970436");
    expect(rows[0].accountName).toBe("TRUNG TAM HANG KHONG");
    expect(rows[0].amount).toBe("3.700.000");
    expect(rows[0].status).toBe("ready");

    expect(rows[1].invoiceNumber).toBe("VE-202612-0011");
    expect(rows[1].bankCode).toBe("970407");
    expect(rows[1].amount).toBe("2.500.000");
    expect(rows[1].status).toBe("ready");

    expect(rows[2].status).toBe("invalid");
    expect(rows[2].errors.length).toBe(2);
  });

  it("uses default receiving bank/account fallback when CSV omits bank columns", () => {
    const csv = [
      "passengerName,flightNumber,route,amount",
      "Le Minh,VN220,SGN - HAN,1950000",
    ].join("\n");

    const rows = parseBatchInvoicesFromCsv(csv, {
      numbering: { prefix: "HD-", startNumber: 1, padding: 3 },
      defaultBankCode: "970422",
      defaultAccountNumber: "0888999777",
      defaultAccountName: "Cong Ty Bay",
    });

    expect(rows[0].status).toBe("ready");
    expect(rows[0].bankCode).toBe("970422");
    expect(rows[0].accountNumber).toBe("0888999777");
    expect(rows[0].invoiceNumber).toBe("HD-001");
  });

  it("reapplies numbering without overwriting explicit CSV booking codes", () => {
    const rows = parseBatchInvoicesFromCsv(buildSampleBatchCsv(), {
      numbering: { prefix: "VE-202612-", startNumber: 1, padding: 4 },
    });

    const updated = reapplyBatchNumbering(rows, {
      prefix: "INV-",
      startNumber: 50,
      padding: 3,
    });

    expect(updated[0].invoiceNumber).toBe("INV-050");
    expect(updated[0].bookingCode).toBe("PNR050");
    expect(updated[1].invoiceNumber).toBe("INV-051");
    expect(updated[1].bookingCode).toBe("VN9M41");
  });

  it("neutralizes CSV formula injection, detects negative amounts and duplicate PNRs/invoice numbers, and outputs EMVCo QR", () => {
    const csv = [
      "invoiceNumber,bankCode,accountNumber,bookingCode,passengerName,flightNumber,route,flightDate,flightTime,unitPrice,taxesAndFees,serviceFee",
      "VE-100,VCB,1029384756,VN1A2B,=CMD|' /C calc'!A0,VN210,SGN - HAN,2026-12-10,08:30,1500000,300000,50000",
      "VE-101,VCB,1029384756,VN1A2B,TRAN THI BINH,VN212,SGN - DAD,2026-12-11,09:00,-500000,0,0",
    ].join("\n");

    const rows = parseBatchInvoicesFromCsv(csv, {
      numbering: { prefix: "VE-", startNumber: 1, padding: 3 },
      existingInvoiceNumbers: ["VE-099"],
    });

    expect(rows[0].status).toBe("ready");
    expect(rows[0].passengerName).not.toMatch(/^[=+\-@]/);
    expect(rows[0].amount).toBe("1.850.000");
    expect(rows[0].qrData).toContain("54071850000");

    expect(rows[1].status).toBe("invalid");
    expect(rows[1].isDuplicate).toBe(true);
    expect(rows[1].cellErrors.some((e) => e.column.includes("bookingCode"))).toBe(true);
    expect(rows[1].cellErrors.some((e) => e.column.includes("unitPrice"))).toBe(true);
  });
});

