import { describe, it, expect, beforeEach } from "vitest";
import {
  clearFormDraft,
  FORM_DRAFT_STORAGE_KEY,
  hasMeaningfulDraftContent,
  loadFormDraft,
  saveFormDraft,
  type FormDraftData,
} from "./form-draft";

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

function makeEmptyDraft(overrides: Partial<FormDraftData> = {}): FormDraftData {
  return {
    bankCode: "",
    accountNumber: "",
    accountName: "",
    amount: "",
    message: "",
    bookingCode: "",
    invoiceNumber: "",
    passengerName: "",
    passengerId: "",
    passengerPhone: "",
    passengerEmail: "",
    flightNumber: "",
    route: "",
    flightDate: "",
    flightTime: "",
    seatClass: "Economy",
    ticketQuantity: "1",
    unitPrice: "",
    ...overrides,
  };
}

describe("form-draft", () => {
  let storage: Storage;

  beforeEach(() => {
    storage = createMemoryStorage();
  });

  it("ignores empty default form state and clears storage", () => {
    expect(hasMeaningfulDraftContent(makeEmptyDraft())).toBe(false);
    const saved = saveFormDraft(makeEmptyDraft(), storage);
    expect(saved).toBeNull();
    expect(storage.getItem(FORM_DRAFT_STORAGE_KEY)).toBeNull();
  });

  it("saves and recovers formatted draft fields", () => {
    const draft = makeEmptyDraft({
      bankCode: "970436",
      accountNumber: "1029384756",
      passengerName: "NGUYEN VAN AN",
      unitPrice: "1850000",
      amount: "3700000",
      ticketQuantity: "2",
    });

    const saved = saveFormDraft(draft, storage, "2026-12-01T15:38:00.000Z");
    expect(saved).not.toBeNull();
    expect(saved?.amount).toBe("3.700.000");

    const loaded = loadFormDraft(storage);
    expect(loaded).not.toBeNull();
    expect(loaded?.passengerName).toBe("NGUYEN VAN AN");
    expect(loaded?.unitPrice).toBe("1.850.000");
    expect(loaded?.updatedAt).toBe("2026-12-01T15:38:00.000Z");
  });

  it("clears draft and handles corrupted JSON safely", () => {
    saveFormDraft(makeEmptyDraft({ bookingCode: "VN8K92" }), storage);
    expect(loadFormDraft(storage)).not.toBeNull();

    clearFormDraft(storage);
    expect(loadFormDraft(storage)).toBeNull();

    storage.setItem(FORM_DRAFT_STORAGE_KEY, "{broken-json");
    expect(loadFormDraft(storage)).toBeNull();
  });
});
