import { describe, it, expect } from "vitest";
import {
  calculateInvoiceTotals,
  validateInvoiceForm,
} from "./invoice-types";
import {
  createInvoiceRevision,
  exportInvoicesBackupJson,
  generateUniqueInvoiceNumber,
  importInvoicesBackupJson,
  saveRecentInvoice,
  updateInvoiceStatus,
} from "./invoice-history";

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe("invoice-types & lifecycle integration", () => {
  it("computes fare subtotal + taxesAndFees + serviceFee accurately", () => {
    const totals = calculateInvoiceTotals({
      ticketQuantity: "2",
      unitPrice: "1.600.000",
      taxesAndFees: "400.000",
      serviceFee: "100.000",
    });

    expect(totals.ticketQuantity).toBe(2);
    expect(totals.fareSubtotal).toBe(3200000);
    expect(totals.taxesAndFees).toBe(400000);
    expect(totals.serviceFee).toBe(100000);
    expect(totals.computedTotal).toBe(3700000);
    expect(totals.finalTotal).toBe(3700000);
  });

  it("rejects negative amounts, identical origin/destination, and invalid email/date/time", () => {
    const result = validateInvoiceForm({
      bankCode: "970436",
      accountNumber: "1029384756",
      origin: "SGN",
      destination: "SGN",
      flightDate: "2026-02-30",
      flightTime: "25:99",
      passengerEmail: "not-an-email",
      passengerPhone: "123",
      unitPrice: "-100000",
      ticketQuantity: "0",
    });

    expect(result.valid).toBe(false);
    expect(result.errors.destination).toBeDefined();
    expect(result.errors.flightDate).toBeDefined();
    expect(result.errors.flightTime).toBeDefined();
    expect(result.errors.passengerEmail).toBeDefined();
    expect(result.errors.passengerPhone).toBeDefined();
    expect(result.errors.unitPrice).toBeDefined();
    expect(result.errors.ticketQuantity).toBeDefined();
  });

  it("enforces bank reference on reconciliation and preserves version history on revisions", () => {
    const storage = createMemoryStorage();
    const invNo1 = generateUniqueInvoiceNumber(storage, "VE-202612-");
    expect(invNo1).toBe("VE-202612-0001");

    const saved = saveRecentInvoice(
      {
        invoiceNumber: invNo1,
        bankCode: "970436",
        accountNumber: "1029384756",
        accountName: "TRUNG TAM HANG KHONG",
        amount: "3700000",
        message: "THANH TOAN VE VN210",
        bookingCode: "VN8K92",
        passengerName: "NGUYEN VAN AN",
        passengerId: "",
        passengerPhone: "0909123456",
        passengerEmail: "",
        flightNumber: "VN210",
        route: "SGN - HAN",
        flightDate: "2026-12-10",
        flightTime: "08:30",
        seatClass: "Economy",
        ticketQuantity: "2",
        unitPrice: "1600000",
        taxesAndFees: "400000",
        serviceFee: "100000",
        qrData: "000201...",
        useLocalQR: true,
      },
      storage
    );

    expect(saved).toHaveLength(1);
    const id = saved[0].id;

    // Cannot mark paid_reconciled without a bank trace reference
    expect(() =>
      updateInvoiceStatus(id, "paid_reconciled", { reconciliationRef: "" }, storage)
    ).toThrow();

    const reconciled = updateInvoiceStatus(
      id,
      "paid_reconciled",
      { reconciliationRef: "FT2633581294" },
      storage
    );
    expect(reconciled[0].paymentStatus).toBe("paid_reconciled");
    expect(reconciled[0].reconciliationRef).toBe("FT2633581294");

    const revised = createInvoiceRevision(
      id,
      {
        ...reconciled[0],
        amount: "3900000",
        paymentStatus: "pending_payment",
      },
      "Đổi hạng vé theo yêu cầu khách",
      storage
    );
    expect(revised[0].version).toBe(2);
    expect(revised[0].revisionHistory?.length).toBeGreaterThanOrEqual(2);

    const backupJson = exportInvoicesBackupJson(storage);
    const emptyStorage = createMemoryStorage();
    const restored = importInvoicesBackupJson(backupJson, emptyStorage);
    expect(restored.importedCount).toBe(1);
    expect(restored.invoices[0].invoiceNumber).toBe("VE-202612-0001");
  });
});
