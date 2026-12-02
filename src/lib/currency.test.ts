import { describe, it, expect } from "vitest";
import {
  parseVndDigits,
  formatVndInput,
  formatVndCurrency,
  formatVndWithCursor,
} from "./currency";

describe("parseVndDigits", () => {
  it("strips non-digit characters and redundant leading zeros", () => {
    expect(parseVndDigits("001.500.000đ")).toBe("1500000");
    expect(parseVndDigits("abc")).toBe("");
    expect(parseVndDigits("0")).toBe("0");
    expect(parseVndDigits("000")).toBe("0");
  });
});

describe("formatVndInput", () => {
  it("formats integers with Vietnamese dot thousands separators", () => {
    expect(formatVndInput("1000")).toBe("1.000");
    expect(formatVndInput("1500000")).toBe("1.500.000");
    expect(formatVndInput("25000000")).toBe("25.000.000");
  });

  it("handles small numbers, mixed characters, and empty strings", () => {
    expect(formatVndInput("500")).toBe("500");
    expect(formatVndInput("12a34b56")).toBe("123.456");
    expect(formatVndInput("1.850.000")).toBe("1.850.000");
    expect(formatVndInput("")).toBe("");
  });
});

describe("formatVndCurrency", () => {
  it("formats strings and numbers with VNĐ suffix", () => {
    expect(formatVndCurrency("3700000")).toBe("3.700.000 VNĐ");
    expect(formatVndCurrency(1850000)).toBe("1.850.000 VNĐ");
    expect(formatVndCurrency("")).toBe("");
  });
});

describe("formatVndWithCursor", () => {
  it("tracks cursor position across newly inserted thousands separators", () => {
    // User had "150" and typed "0" at end -> "1500" -> "1.500" (cursor at end = 5)
    const endResult = formatVndWithCursor("1500", 4);
    expect(endResult.raw).toBe("1500");
    expect(endResult.formatted).toBe("1.500");
    expect(endResult.cursorPosition).toBe(5);

    // User inserted "2" after "1" in "1.500" -> "12.500" (2 digits before cursor -> index 2)
    const midResult = formatVndWithCursor("12.500", 2);
    expect(midResult.raw).toBe("12500");
    expect(midResult.formatted).toBe("12.500");
    expect(midResult.cursorPosition).toBe(2);
  });
});
