import { describe, it, expect, beforeEach } from "vitest";
import {
  clearRecentInvoices,
  deleteRecentInvoice,
  loadRecentInvoices,
  MAX_RECENT_INVOICES,
  RECENT_INVOICES_STORAGE_KEY,
  resolveInvoiceTotalAmount,
  saveRecentInvoice,
  type InvoiceFormSnapshot,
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

function makeSnapshot(overrides: Partial<InvoiceFormSnapshot> = {}): InvoiceFormSnapshot {
  return {
    bankCode: "970436",
    accountNumber: "1029384756",
    accountName: "TRUNG TAM HANG KHONG VIET NAM",
    amount: "3700000",
    message: "THANH TOAN VE VN210",
    bookingCode: "VN8K92",
    passengerName: "NGUYEN VAN AN",
    passengerId: "079092001234",
    passengerPhone: "0909123456",
    passengerEmail: "nguyenvanan@example.com",
    flightNumber: "VN210",
    route: "SGN - HAN",
    flightDate: "2026-12-05",
    flightTime: "08:30",
    seatClass: "Economy",
    ticketQuantity: "2",
    unitPrice: "1850000",
    qrData: "970436|1029384756|TRUNG TAM HANG KHONG VIET NAM|3700000|THANH TOAN VE VN210",
    useLocalQR: true,
    ...overrides,
  };
}

describe("invoice-history", () => {
  let storage: Storage;

  beforeEach(() => {
    storage = createMemoryStorage();
  });

  it("saves and loads formatted invoices in newest-first order", () => {
    saveRecentInvoice(makeSnapshot({ bookingCode: "PNR001" }), storage, {
      id: "inv-1",
      createdAt: "2026-12-01T10:00:00.000Z",
    });
    const list = saveRecentInvoice(makeSnapshot({ bookingCode: "PNR002", amount: "2400000" }), storage, {
      id: "inv-2",
      createdAt: "2026-12-01T11:00:00.000Z",
    });

    expect(list).toHaveLength(2);
    expect(list[0].bookingCode).toBe("PNR002");
    expect(list[0].amount).toBe("2.400.000");
    expect(list[1].bookingCode).toBe("PNR001");
    expect(loadRecentInvoices(storage)).toHaveLength(2);
  });

  it("deduplicates identical invoice snapshots and updates timestamp", () => {
    saveRecentInvoice(makeSnapshot(), storage, {
      id: "old-id",
      createdAt: "2026-12-01T09:00:00.000Z",
    });
    const updated = saveRecentInvoice(makeSnapshot({ amount: "3.700.000" }), storage, {
      id: "new-id",
      createdAt: "2026-12-01T12:00:00.000Z",
    });

    expect(updated).toHaveLength(1);
    expect(updated[0].id).toBe("new-id");
  });

  it("caps stored invoices at MAX_RECENT_INVOICES", () => {
    for (let i = 0; i < MAX_RECENT_INVOICES + 5; i++) {
      saveRecentInvoice(makeSnapshot({ bookingCode: `PNR${i}` }), storage, {
        id: `inv-${i}`,
        createdAt: new Date(1700000000000 + i * 1000).toISOString(),
      });
    }

    const loaded = loadRecentInvoices(storage);
    expect(loaded).toHaveLength(MAX_RECENT_INVOICES);
    expect(loaded[0].bookingCode).toBe(`PNR${MAX_RECENT_INVOICES + 4}`);
  });

  it("deletes a single invoice and clears all invoices", () => {
    saveRecentInvoice(makeSnapshot({ bookingCode: "A1" }), storage, {
      id: "id-1",
      createdAt: "2026-12-01T10:00:00.000Z",
    });
    saveRecentInvoice(makeSnapshot({ bookingCode: "A2" }), storage, {
      id: "id-2",
      createdAt: "2026-12-01T11:00:00.000Z",
    });

    const afterDelete = deleteRecentInvoice("id-1", storage);
    expect(afterDelete).toHaveLength(1);
    expect(afterDelete[0].id).toBe("id-2");

    const afterClear = clearRecentInvoices(storage);
    expect(afterClear).toHaveLength(0);
    expect(loadRecentInvoices(storage)).toHaveLength(0);
  });

  it("handles malformed JSON gracefully", () => {
    storage.setItem(RECENT_INVOICES_STORAGE_KEY, "{not-valid-json");
    expect(loadRecentInvoices(storage)).toEqual([]);
  });

  it("computes total amount from amount or unitPrice * ticketQuantity", () => {
    expect(
      resolveInvoiceTotalAmount({ amount: "3.700.000", unitPrice: "1.850.000", ticketQuantity: "2" })
    ).toBe(3700000);
    expect(
      resolveInvoiceTotalAmount({ amount: "", unitPrice: "1.500.000", ticketQuantity: "3" })
    ).toBe(4500000);
  });
});
