# Security Summary

**Reviewed Files**: 28
**Issues Resolved**: 7

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Client-Side Secret Prefix Exposure | `.env.example`, `src/services/vietqr.ts` | 1–3, 31–58 | `.env.example` exposed `VITE_VIETQR_CLIENT_ID` and `VITE_VIETQR_API_KEY` client-side prefixes, and `vietqr.ts` could ship credentials into browser bundles. | High | Fixed | Removed `VITE_VIETQR_*` client-side secret variables and client auth headers; canonical EMVCo/NAPAS VietQR generation runs deterministically without client-embedded API keys. |
| Unverified QR Integrity & Broken Amount Lock | `src/services/vietqr.ts`, `src/lib/vietqr-parser.ts`, `src/components/QRGenerator.tsx` | 50–52, 146–150, 417–428 | `createVietQRRequest` previously cleared `amount` and `addInfo`, UI fell back to non-EMVCo pipe strings, and `parseVietQrPayload` accepted Tag 63 without verifying the CRC-16 checksum. | High | Fixed | Added `buildVietQrPayload` with exact Tag 54 integer VND amounts and Tag 63 CRC-16/CCITT-FALSE checksums; enforced `verifyVietQrCrc` in both API verification and QR scanner decoding. |
| CSV Formula Injection & Unbounded Import | `src/lib/csv-batch.ts`, `src/components/BatchInvoiceProcessor.tsx` | 134–148, 16–17 | Imported and exported CSV cells starting with `=`, `+`, `-`, `@`, tab, or CR could execute formulas in Excel/Sheets; no file size or row cap was enforced. | High | Fixed | Added `sanitizeCsvTextValue` (strips leading formula triggers and control characters on import), `escapeCsvCellForExport` (prefixes single quote on export), 5 MB file cap, and 500-row cap. |
| Lookalike Quicklink Domain Spoofing | `src/lib/vietqr-parser.ts` | 55–61 | Quicklink URL parsing needed strict domain matching so spoofed domains cannot mimic `img.vietqr.io`. | Medium | Fixed | Restricted Quicklink URL hostname strictly to `url.hostname === "img.vietqr.io" || url.hostname.endsWith(".vietqr.io")`. |
| Unbounded File Upload / Non-Raster SVG QR Input | `src/components/QrScannerDialog.tsx` | 28–36, 240–257 | Uploaded QR image files lacked strict size and raster MIME checks before rendering into canvas. | Medium | Fixed | Enforced 10 MB maximum file size and strict raster allowlist (`png`, `jpeg`, `jpg`, `webp`, `gif`, `bmp`). |
| PII Console Logging & `allowTaint` PDF Capture | `src/components/ErrorBoundary.tsx`, `src/components/QRResult.tsx`, `src/components/BatchInvoiceProcessor.tsx`, `src/lib/pdf-export.ts` | 18–23, 37–41 | Runtime `console.error` calls risked leaking passenger/account payloads; `html2canvas` used `allowTaint: true` and unsanitized filenames. | Medium | Fixed | Removed unnecessary `console.error` of sensitive records, switched `html2canvas` to `allowTaint: false`, and added `sanitizePdfFilename`. |
| Hardcoded Dummy Beneficiary Accounts | `src/components/BankAccountsDialog.tsx` | 25–75 | Dialog returned hardcoded sample accounts (`CONG TY ABC`), creating misdirected payment risk if accidentally selected. | High | Fixed | Replaced hardcoded entries with real `localStorage`-backed beneficiary persistence (`src/lib/beneficiary-accounts.ts`). |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| EMVCo CRC-16 Integrity | `src/lib/vietqr-builder.ts` | Computes and validates polynomial `0x1021` (init `0xFFFF`) CRC-16 checksum on Tag 63 and locks integer VND amount in Tag 54. |
| Invoice Validation & Non-Negative Math | `src/lib/invoice-types.ts` | Rejects negative amounts, malformed dates/times/emails/phones, identical origin/destination, and invalid 6-digit NAPAS BIN codes. |
| Payment Reconciliation Guard | `src/lib/invoice-history.ts` | Requires an explicit bank statement trace reference (`reconciliationRef`) before an invoice can transition to `paid_reconciled`, preventing QR generation from impersonating completed payment. |
| Safe React Rendering & No Raw HTML Sinks | `src/components/*.tsx` | All user-supplied invoice, CSV, and QR text fields are rendered via React JSX escaping (no `dangerouslySetInnerHTML`, `eval`, or inline HTML injection). |
| Dependency Audit (`bun audit`) | `package.json`, `bun.lock` | `bun audit` flagged upstream advisories in `react-router-dom` / `react-router` (SSR deserialization/ReDoS/tab redirect) and `vite` / `esbuild` dev server (Windows/local dev-only). This SPA uses client-only `<BrowserRouter>` with static `/` and `*` routes (no SSR/loader/untrusted redirect params) and builds static production assets via `vite build`. |

## PoC Verification

### 1. CSV Formula Injection via Malicious Passenger Name
#### Summary
| Field | Value |
|---|---|
| Issue Type | CSV Formula Injection & Negative Price Bypass |
| Impact | High |
| Affected File | `src/lib/csv-batch.ts:134-148`, `src/lib/csv-batch.ts:485-505` |
| Test Scenario | Uploading a CSV row containing `=CMD\|' /C calc'!A0` in `passengerName` and `-500000` in `unitPrice`. |

#### How It Was Fixed
`sanitizeCsvTextValue` strips control characters and leading formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) before parsing, `escapeCsvCellForExport` neutralizes exported cells, and `parseBatchInvoicesFromCsv` rejects any negative amount row with column-level error reporting.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | CSV row is parsed into raw cells via `parseCsvRows` in `src/lib/csv-batch.ts:325` | Raw string enters row mapper |
| 2 | `sanitizeCsvTextValue(raw.passengerName)` at `src/lib/csv-batch.ts:134` strips leading `=` | Payload becomes benign text `CMD\|' /C calc'!A0` |
| 3 | `raw.unitPrice.trim().startsWith("-")` check at `src/lib/csv-batch.ts:491` flags `cellErrors` | Row marked `invalid`; no QR payload generated |

#### Conclusion
**Fix Verified** - Verified by unit test in `src/lib/csv-batch.test.ts` that formula triggers are neutralized and negative-priced rows cannot generate QR codes or invoices.

---

### 2. Tampered EMVCo VietQR Payload (CRC-16 Bypass) & Spoofed Quicklink URL
#### Summary
| Field | Value |
|---|---|
| Issue Type | Payment Payload Integrity Bypass |
| Impact | High |
| Affected File | `src/lib/vietqr-parser.ts:55-61`, `src/lib/vietqr-parser.ts:141-150` |
| Test Scenario | Scanning an EMVCo QR string whose amount was altered without recalculating Tag 63 (`6304FFFF`), or scanning `https://evilvietqr.io/image/970407-19034567890-compact.jpg`. |

#### How It Was Fixed
`parseEmvVietQr` enforces `verifyVietQrCrc(trimmed)` whenever Tag `63` is present, and `parseQuicklinkUrl` restricts hostnames strictly to `img.vietqr.io` or `.vietqr.io`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Scanned string enters `parseVietQrPayload` at `src/lib/vietqr-parser.ts:197` | Dispatched by URL vs EMV TLV |
| 2 | `verifyVietQrCrc` at `src/lib/vietqr-parser.ts:147` detects mismatch against Tag 63 `FFFF`; `url.hostname` check at `src/lib/vietqr-parser.ts:58` rejects `evilvietqr.io` | Both functions immediately return `null` |
| 3 | `QrScannerDialog` displays invalid QR / CRC-16 error banner | Payee fields are never overwritten |

#### Conclusion
**Fix Verified** - Verified by `src/lib/vietqr-parser.test.ts` and `src/lib/vietqr-builder.test.ts` that tampered CRC-16 payloads and spoofed Quicklink domains are rejected cleanly.
