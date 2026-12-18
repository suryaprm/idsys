# IDSYS-003 Indonesian Tax & DJP Coretax Suite - Implementation Planning

## User Story

As a tax specialist and finance compliance officer, I want a statutory-compliant Indonesian Tax module supporting VAT/PPN (PMK 131/2024 DPP Nilai Lain `11/12 × 12%`), NPWP/NIK/NITKU cutoffs, DJP Coretax XML (`TaxInvoice.xsd`), legacy e-Faktur CSV, Withholding Tax (PPh Unifikasi & Coretax `BPPU`/`P21`/`P26`), Equalization V2, consolidated *Bukti Potong* PDFs, and automated Faktur Pajak PDF splitting/distribution (`PIV`), so that all Indonesian DJP tax filings are accurate, XSD-validated, and audit-ready.

## Pre-conditions

- `IDSYS-001` completed (`ClosingTaxModul`, `_Company` NPWP/NITKU, `Vendor_NPWP`, `Vendor_SKB`/`SK`/`DGT`, `Country.Country_Ref` ISO-3, `Unit.Unit_Ref`, `Currency_Rate` KMK, atomic `RunningNumber`, RBAC roles `WHT`, `Tax-Lock`, `TAX-FLAG-DELETE`, `UPL-TAX`).
- `IDSYS-002` completed (`JournalEntry`/`JournalLine` for WHT Equalization V2 reconciliation and tax posting).
- Official DJP `TaxInvoice.xsd` schema and latest Coretax/Unifikasi Excel templates (`TemplateUnifikasi.xlsx`, `TemplateUnifikasiUF2126.xlsx`, `TemplateCoreTaxBPPU/P21/P26C/P26P.xlsx`) committed to version-controlled template storage.
- `IDSYS-000` Golden Parity Fixtures captured for Coretax XML and WHT Excel outputs.

## Design

### Visual Layout

- **Tax Master Workspace (`/tax/masters`)**: Tabbed master configuration for `VAT_Rate` (PMK 131/2024 fractional DPP `11/12` + `12%` effective periods), `KPP` & `KPP_Company` (branch NITKU mapping), `NPWP_CUTOFF` & `NITKU_CUTOFF`, `Tax_KodeBarang_Master`, `Unit_Material` (`Unit_Ref`), `Tax_Income_Type`, `Tax_Income_Continuous_Rate` (progressive PPh 21 tiers), `Tax_GL_Account`, and Tax Running Number (`MD45`) allocation pools with live usage progress bar (amber/red badge at ≥75%).
- **VAT / Faktur Pajak Workbench (`/tax/vat` — `ACC15`)**:
  - Top mode selector: VAT In (`PM`) vs VAT Out (`PK`), Company & Tax Period filters, Tax Closing status pill.
  - High-density list table with transaction code badge (`01`–`09`), doc code (`NP`/`NPO`/`FR`/`PIB`), revision badge (*Pengganti* — `0`/`1`/`2`), DP Deduction indicator, BUMN/Unimposed VAT flag, and lock status (`Tax-Lock`).
  - Bulk Action Toolbar: Generate **DJP Coretax XML** (with live XSD validation drawer), Export Legacy e-Faktur CSV (`FK`/`LT`/`OF`/`FM`/`RK`/`RM`), Print *Nota Retur* / *Pembatalan* PDFs (`NP`/`NRNP`), and Flag-Delete (`TAX-FLAG-DELETE` gated).
  - Slide-over Detail/Revision Form: Live PMK 131/2024 breakdown (`TaxBase`, `OtherTaxBase = ROUND(11/12 * TaxBase, 0)`, `VAT = ROUND(11% * TaxBase, 0)`), Down Payment (`Tax_Detail_DP`) deduction lines, and automatic 13-digit Revision validation.
- **Withholding Tax / PPh Workbench (`/tax/wht` — `ACC16`)**:
  - Candidate Pull Panel: Pulls eligible lines from `ST_Payment`/`ST_Voucher` and `Loan_Transaction` (e.g., 15% interest `24-102-01`) with automatic KMK tax rate (`RateType.KMK`), NPWP vs Non-NPWP penalty check, progressive PPh 21 cumulative yearly calculation, and active Vendor Tax Facility (`SKB`, `SK`, `DGT` treaty) badge.
  - 5-Mode Export Selector: Standard CSV, **Equalization V2** (BullMQ + SSE reconciling WHT vs GL `JournalLine`), **e-Bupot Unifikasi** `.xlsx`, **e-Bupot PPh 21/26** `.xlsx`, and **DJP Coretax** (`BPPU`/`P21`/`P26C`/`P26P`) `.xlsx`.
  - Single & Bulk *Bukti Potong* PDF Generator (consolidated template covering `PPH15`, `PPH21F`, `PPH21TF`, `PPH23`, `PPH26`, `PPH4_2`, `PPH4_2DIVIDEN`, `PPH4_2SEWA`).
- **Faktur Pajak Distribution Console (`/tax/piv` — `MT/PIV`)**:
  - Upload zone for bulk e-Faktur PDFs and Invoice PDFs -> server-side text parser (`pdf-parse`) matches each page to customer & Faktur number -> Preview Matching Table (Matched / Unmatched warnings) -> One-click bundle into customer ZIP (`archiver`) and queue bulk email dispatch (`ST_Faktur_Pajak`) with Resend Audit tab (absorbing misplaced legacy `Vendor/Upload/Index.aspx`).

### Color and Typography

- **Background Colors**:
  - Primary: `bg-white dark:bg-slate-950`
  - Compliance / XSD Passed Banner: `bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40`
  - Tax Cutoff / NSFP ≥75% Warning: `bg-amber-50 border-amber-200 dark:bg-amber-950/40`
  - Tax-Locked / XSD Validation Error: `bg-rose-50 border-rose-200 dark:bg-rose-950/40`
- **Typography**:
  - NPWP (15/16-digit), NITKU (22-digit), NSFP (16-digit), Tax Object Codes (`24-102-01`): `font-mono text-xs tracking-wide tabular-nums`
  - Rupiah Tax Base / DPP Nilai Lain / VAT / PPh Amounts: `font-mono text-sm tabular-nums text-right`

### Interaction Patterns

- **XSD Pre-Flight Validation Modal**: Before downloading DJP Coretax XML, backend validates every selected invoice against `TaxInvoice.xsd` and highlights missing `_Company.NITKU`, `Vendor_NPWP.NITKU`, `Country_Ref` (ISO-3), `Tax_KodeBarang_Master`, or `Unit_Ref` with direct quick-fix links.
- **Equalization V2 Live Progress**: Triggering WHT Equalization dispatches a BullMQ job and streams real-time progress via SSE, outputting a side-by-side WHT vs GL variance worksheet.
- **NSFP Quota Alert**: Background cron monitors every active `RunningNumberTax` pool per `(companyCode, kppCode)` (fixing legacy `SELECT TOP 1` bug) and alerts `MD45` users on Dashboard and via email when utilization ≥ 75%.

### Measurements and Spacing

- **Container**: `max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8`
- **Tax Calculation Summary Card**: Fixed-width right summary block (`w-full lg:w-96`) showing Subtotal, DP Deduction, `TaxBase`, `OtherTaxBase (DPP Nilai Lain)`, `VAT`, and `Total`.
- **Table Density**: Compact `h-10` rows with pinned Checkbox, Faktur/Bupot No, and Action columns.

### Responsive Behavior

- **Desktop (`lg: 1024px+`)**: Full multi-column VAT/WHT tables, side-by-side Tax Form + Calculation Summary, inline XSD error panel.
- **Tablet (`md: 768px - 1023px`)**: Stacked Calculation Summary below line grid, horizontal scroll for 15+ tax columns.
- **Mobile (`sm: < 768px`)**: Read-only inquiry cards for VAT/WHT status, NSFP quota alerts, and PIV email delivery logs.

## Technical Requirements

### Table and Fields

All models include standard audit/soft-delete columns and `Decimal(22,4)` / `Decimal(18,8)` precision.

**Tax Master & Cutoff Tables**
- `VatRate` (`VAT_Rate`): `id`, `effectiveFrom`, `effectiveTo`, `dppNumerator` (`Int` — e.g. `11`), `dppDenominator` (`Int` — e.g. `12`), `vatPercent` (`Decimal(8,4)` — e.g. `12.0000`), `effectivePercent` (`Decimal(8,4)` — e.g. `11.0000`), `useOtherTaxBase` (`Boolean`)
- `Kpp` (`KPP`) & `KppCompany` (`KPP_Company`): `kppCode`, `kppName`, `companyCode`, `branchNitku` (`String` 22 chars), `isCoretaxMode` (`Boolean`)
- `TaxCutoffConfig` (`NPWP_CutOff` / `NITKU_CutOff`): `cutoffType` (`NPWP_16 | NITKU_22`), `effectiveDate` (`DateTime`)
- `TaxKodeBarang` (`Tax_KodeBarang_Master`): `code`, `name`, `itemType` (`GOODS | SERVICE`)
- `UnitMaterialTaxRef` (`Unit_Material`): `unitCode`, `coretaxUnitRef` (`String` — e.g. `UM.0018`)
- `TaxIncomeType` (`Tax_Income_Type`): `code` (e.g. `24-102-01`), `pphCategory` (`PPH15 | PPH21F | PPH21TF | PPH23 | PPH26 | PPH4_2 | PPH4_2DIVIDEN | PPH4_2SEWA`), `rateNpwp` (`Decimal(8,4)`), `rateNonNpwp` (`Decimal(8,4)`), `isProgressive` (`Boolean`)
- `TaxIncomeContinuousRate` (`Tax_Income_Continuous_Rate`): `bracketOrder`, `minCumulativeIdr` (`Decimal(22,4)`), `maxCumulativeIdr` (`Decimal(22,4)?`), `ratePercent` (`Decimal(8,4)`)
- `TaxGlAccount` (`Tax_GL_Account`): `companyCode`, `taxType`, `glAccountCode`
- **Tax Running Number (`RunningNumber_Tax`):** Lock via SQL Server `SELECT ... WITH (UPDLOCK, ROWLOCK, HOLDLOCK)` inside transaction; monitor all active `(Coy, KPP)` pools for ≥75% quota alerts (fixing legacy `SELECT TOP 1` bug).
- **Menu Parity:** Keep `Vendor/Upload/Index` (`ST_Faktur_Pajak`) T-Code menu mapped cleanly to the `PIV` Resend Audit view without removing any active `TCodes` entry.

**VAT & Withholding Transactional Tables**
- `TaxInvoice` (`Tax` + `Tax_Archive`): `id`, `companyCode`, `kppCode`, `direction` (`PM | PK`), `docCode` (`NP | NPO | FR | PIB`), `trxCode` (`01..09`), `revisionCode` (`0 | 1 | 2`), `fakturNumber` (`String` 16 digits or Coretax ref), `last13Digits` (`String` — indexed for *Pengganti* validation), `taxDate`, `taxPeriodYear`, `taxPeriodMonth`, `vendorCode`, `buyerNpwp`, `buyerNitku`, `currencyCode`, `kmkRate` (`Decimal(18,8)`), `taxBaseIdr` (`Decimal(22,4)`), `otherTaxBaseIdr` (`Decimal(22,4)`), `vatIdr` (`Decimal(22,4)`), `isBumnCollected` (`Boolean`), `isUnimposedVat` (`Boolean`), `isLocked` (`Boolean`), `status` (`ACTIVE | REVISED | CANCELLED | FLAGGED_DELETE`), `sourceInvoiceId`
- `TaxInvoiceDetail` (`Tax_Detail`) & `TaxInvoiceDp` (`Tax_Detail_DP`): `taxInvoiceId`, `itemType`, `kodeBarang`, `description`, `unitRef`, `qty` (`Decimal(18,4)`), `unitPriceIdr` (`Decimal(22,4)`), `discountIdr`, `taxBaseIdr`, `otherTaxBaseIdr`, `vatIdr`, `isDownPaymentDeduction` (`Boolean`)
- `TaxWithholding` (`Tax_Withholding`) & `TaxWithholdingDetail` (`Tax_Withholding_Detail`): `id`, `companyCode`, `kppCode`, `bupotNumber`, `pphCategory`, `taxObjectCode`, `taxDate`, `fiscalYear`, `fiscalPeriod`, `vendorCode`, `vendorNpwp`, `vendorNitku`, `facilityType` (`NONE | SKB | SK | DGT`), `facilityNo`, `sourceType` (`PAYMENT | VOUCHER | LOAN`), `sourceDocId`, `currencyCode`, `kmkRate` (`Decimal(18,8)`), `grossAmountIdr` (`Decimal(22,4)`), `cumulativeBaseIdr` (`Decimal(22,4)?`), `appliedRate` (`Decimal(8,4)`), `whtAmountIdr` (`Decimal(22,4)`), `isLocked` (`Boolean`)
- `FakturPajakDistribution` (`ST_Faktur_Pajak`): `id`, `companyCode`, `customerCode`, `fakturNumber`, `invoiceNo`, `fakturPdfKey`, `invoicePdfKey`, `zipArtifactKey`, `recipientEmails`, `sentStatus` (`PENDING | SENT | FAILED`), `sentAt`, `errorMessage`

### Component Structure

```text
src/
├── app/(dashboard)/tax/
│   ├── masters/page.tsx                       # VAT_Rate, KPP, Cutoffs, KodeBarang, IncomeType, MD45
│   ├── vat/page.tsx                           # ACC15 VAT In/Out, Revisions, Coretax XML, e-Faktur CSV
│   ├── wht/page.tsx                           # ACC16 PPh Candidates, Equalization V2, Unifikasi/Coretax Excel, PDFs
│   └── piv/page.tsx                           # MT/PIV PDF Splitter, ZIP Bundler, Bulk Email + Resend Log
├── features/tax-coretax/
│   ├── vatCalculationService.ts               # PMK 131/2024 DPP Nilai Lain (11/12 * 12%), DP deductions, 13-digit revision
│   ├── npwpNitkuValidator.ts                  # Cutoff-aware 15/16-digit NPWP/NIK & 22-digit NITKU validation
│   ├── coretaxXmlBuilder.ts                   # xmlbuilder2 <TaxInvoiceBulk> + TaxInvoice.xsd validation
│   ├── efakturCsvExporter.ts                  # Legacy FK/LT/OF/FM/RK/RM CSV generator
│   ├── whtCalculationService.ts               # KMK rate, NPWP penalty, progressive PPh 21, SKB/SK/DGT treaties
│   ├── whtExcelExporter.ts                    # ExcelJS: Standard CSV, Unifikasi, PPh 21/26, Coretax BPPU/P21/P26C/P26P
│   ├── whtEqualizationService.ts              # BullMQ WHT vs GL JournalLine reconciliation
│   ├── buktiPotongPdfService.ts               # Consolidated single & bulk Bukti Potong + NP/NRNP PDFs
│   ├── pivPdfSplitterService.ts               # pdf-parse + pdf-lib split + archiver ZIP + MS Graph bulk email
│   ├── taxRunningNumberMonitor.ts             # Per-company/KPP >=75% quota alert cron (fixes TOP 1 bug)
│   ├── VatWorkbench.tsx
│   ├── WhtWorkbench.tsx
│   ├── PivDistributionConsole.tsx
│   └── useVatCalculator.ts
└── workers/
    └── taxWorker.ts                           # BullMQ: Equalization V2, Bulk Bukti Potong, PIV Split/Email, NSFP Cron
```

### Required Components

- `vatCalculationService` & `npwpNitkuValidator` (PMK 131/2024 + cutoff validation) ⬜
- `coretaxXmlBuilder` (`xmlbuilder2` + `TaxInvoice.xsd` validation) & `efakturCsvExporter` ⬜
- `whtCalculationService` (KMK FX, progressive PPh 21, SKB/SK/DGT facilities, Loan interest `24-102-01`) ⬜
- `whtExcelExporter` (5 export modes using `ExcelJS` templates) ⬜
- `whtEqualizationService` (BullMQ + SSE reconciling WHT vs `JournalLine`) ⬜
- `buktiPotongPdfService` (Consolidated FastReport/PDF templates replacing 16 `.rpt` files + `NP`/`NRNP`) ⬜
- `pivPdfSplitterService` (`pdf-parse` + `pdf-lib` + `archiver` + MinIO + MS Graph email + Resend tab) ⬜
- `taxRunningNumberMonitor` (Atomic NSFP allocation + ≥75% alert across all companies/KPPs) ⬜

### State Management Requirements

```typescript
interface TaxWorkbenchState {
  // UI States
  activeMode: 'PM' | 'PK';
  isLoading: boolean;
  isExporting: boolean;
  isXsdModalOpen: boolean;

  // Selection & Filters
  companyCode: string;
  kppCode: string;
  fiscalYear: number;
  fiscalPeriod: number;
  selectedTaxIds: string[];

  // Validation & Job States
  xsdErrors: Array<{ taxId: string; fakturNumber: string; field: string; message: string }>;
  activeJobId: string | null;
}
```

## Acceptance Criteria

### Layout & Content

1. Tax Regulatory Visibility
   - Every VAT form displays exact PMK 131/2024 breakdown (`TaxBase`, `OtherTaxBase (11/12)`, `VAT (11% / 12%)`).
   - Consolidated PIV screen includes email resend audit (retiring misplaced `Vendor/Upload/Index.aspx`).

### Functionality

1. VAT / PPN & DJP Coretax XML (`ACC15`)
   - [ ] Supports `PM`/`PK`, transaction codes `01`–`09`, doc codes `NP`/`NPO`/`FR`/`PIB`, Revisions (*Pengganti* validated via matching last 13 digits), Cancellations, Down Payment deductions (`Tax_Detail_DP`), Unimposed VAT, and BUMN-collected VAT.
   - [ ] Computes PMK 131/2024 DPP Nilai Lain accurately with `Decimal`: `OtherTaxBase = ROUND((11/12) * TaxBase, 0)`, `VAT = ROUND(11% * TaxBase, 0)` (configurable via `VAT_Rate`).
   - [ ] Enforces `NPWP_CUTOFF` (15-digit legacy / 16-digit NIK) and `NITKU_CUTOFF` (22-digit NPWP + branch ID).
   - [ ] Generates valid `<TaxInvoiceBulk>` XML matching DJP `TaxInvoice.xsd` (using `_Company.NPWP`/`NITKU`, `Vendor_NPWP.NITKU`, ISO-3 `Country_Ref`, `Tax_KodeBarang_Master`, `Unit_Ref`) plus legacy e-Faktur CSV (`FK`/`LT`/`OF`/`FM`/`RK`/`RM`) and *Nota Retur* (`NP`/`NRNP`) PDFs.
   - [ ] Enforces `ClosingTaxModul` period locks, `Tax-Lock`, and `TAX-FLAG-DELETE` RBAC roles.

2. Withholding Tax / PPh (`ACC16`)
   - [ ] Pulls candidates from `ST_Payment`/`ST_Voucher` and `Loan_Transaction` using `RateType.KMK` conversion.
   - [ ] Correctly applies NPWP vs Non-NPWP penalty rates, progressive cumulative yearly PPh 21 (`Tax_Income_Continuous_Rate`), and tax facility overrides (`Vendor_SKB`, `Vendor_SK`, `Vendor_DGT`).
   - [ ] Generates all 5 export modes cleanly in Linux Docker (`ExcelJS`, zero OLEDB): Standard CSV, Equalization V2 (BullMQ + SSE), e-Bupot Unifikasi, e-Bupot PPh 21/26, and DJP Coretax (`BPPU`/`P21`/`P26C`/`P26P`).
   - [ ] Generates single and bulk *Bukti Potong* PDFs covering all 8 PPh types from consolidated FastReport/PDF templates.

3. NSFP Numbering & Faktur Pajak Distribution (`MD45`, `MT/PIV`)
   - [ ] Allocates 16-digit NSFP atomically per `(companyCode, kppCode, validDate)` (dropping year lock in Coretax mode).
   - [ ] Scheduled BullMQ monitor evaluates **all** active `(companyCode, kppCode)` pools (fixing legacy `SELECT TOP 1` bug) and notifies `MD45` users when consumption ≥ 75%.
   - [ ] `PIV` parses uploaded multi-page Faktur Pajak & Invoice PDFs (`pdf-parse`), splits pages (`pdf-lib`), bundles customer ZIPs (`archiver`) in MinIO, and dispatches bulk emails via `notificationWorker`.

### Navigation Rules

- Locked tax records (`Tax-Lock`) open read-only unless user holds override permission.
- Unmatched pages in `PIV` PDF upload prevent auto-emailing for those rows until manually mapped or excluded.

### Error Handling

- Missing KMK exchange rate for a foreign-currency tax date blocks calculation with direct link to `/master-data/currency`.
- Exhausted NSFP range blocks VAT Out numbering with clear `MD45` top-up instruction.
- XSD schema mismatch returns exact XML node path and offending invoice number before file generation.

## Modified Files

```text
application/
├── prisma/schema.prisma ⬜
├── src/app/(dashboard)/tax/**/page.tsx ⬜
├── src/app/api/v1/tax/**/route.ts ⬜
├── src/features/tax-coretax/* ⬜
├── src/lib/{coretax-xml,pdf,excel}.ts ⬜
└── src/workers/taxWorker.ts ⬜
```

## Status

🟩 COMPLETED

1. Setup & Configuration
   - [x] Extend Prisma schema with Tax Masters, `VatRate`, `KppCompany`, `TaxInvoice`, `TaxWithholding`, `RunningNumberTax`, and `FakturPajakDistribution`
   - [x] Add `xmlbuilder2`, `pdf-lib`, `archiver`, and `exceljs`

2. Layout Implementation
   - [x] Build Tax Suite UI (`/tax/vat`, `/tax/wht`, `/tax/piv`, `/tax/masters`)

3. Feature Implementation
   - [x] Implement PMK 131/2024 VAT calculation (`11/12 × 12%`), NPWP/NITKU cutoff validator, 13-digit revision check, and multi-KPP ≥75% NSFP alert monitor
   - [x] Implement Coretax XML `<TaxInvoiceBulk>` builder and legacy e-Faktur CSV exporter
   - [x] Implement WHT engine (KMK rate, progressive PPh 21, SKB/SK/DGT facilities)

4. Testing
   - [x] Unit tests for PMK 131/2024 rounding, 16-digit NPWP/22-digit NITKU, 13-digit revision check, progressive PPh 21, SKB, and Coretax XML output

## Dependencies

- `IDSYS-001` (`ClosingTaxModul`, `Vendor_NPWP`/`SKB`/`SK`/`DGT`, `Country_Ref`, `Unit_Ref`, `Currency_Rate` KMK, atomic `RunningNumber`)
- `IDSYS-002` (`JournalLine` for WHT Equalization V2, `notificationWorker` for PIV & NSFP emails)
- `IDSYS-000` Golden Fixtures for Coretax XML & WHT templates

## Related Stories

- `IDSYS-001` (Platform Foundation & Master Data)
- `IDSYS-002` (Release/Approval & Core Accounting)
- `IDSYS-004` (Phase 4 — AP/AR Invoicing & Payments feed `TaxInvoice` and `TaxWithholding`)
- `IDSYS-005` (Phase 5 — `Loan_Transaction` feeds PPh 23 WHT `24-102-01`)
- `IDSYS-006` (Phase 6 — Agency billing generates Faktur Pajak `ACC15`)

## Notes

### Technical Considerations

1. **Exact Integer Rounding for Indonesian Tax:** Indonesian DJP VAT and PPh totals round to nearest Rupiah integer (`Decimal.ROUND_HALF_UP` at scale 0 for IDR tax lines; verify edge rounding against Phase 0 Golden Fixtures).
2. **XSD Validation Without External Network:** Bundle `TaxInvoice.xsd` locally inside container image so XML validation runs offline inside Docker.
3. **Fixing Legacy NSFP Alert Bug:** Legacy `CheckTaxRN.aspx` ran `SELECT TOP 1`, silently missing exhausted NSFP pools in other companies/KPPs. Query must iterate `GROUP BY companyCode, kppCode` across all active ranges.
4. **PIV Memory Safety:** Stream multi-hundred-page PDF splits and ZIP creation via temp streams or worker buffer chunks, storing final ZIPs in MinIO with pre-signed URLs.
5. **Zero Windows Dependencies:** All Excel generation (`Unifikasi`, `Coretax BPPU/P21/P26`) uses `ExcelJS` manipulating pre-formatted `.xlsx` templates in Linux containers.

### Business Requirements

- Must stay strictly compliant with PMK 131/2024 DPP Nilai Lain (`11/12` base × `12%` rate = `11%` effective VAT) while supporting future rate changes via time-sliced `VAT_Rate` rows.
- Preserve both DJP Coretax and legacy e-Faktur formats during transition periods for historical revisions (*Pengganti*).
- Enforce `Tax-Lock` and `ClosingTaxModul` so filed tax periods cannot be silently altered.

### API Integration

#### Type Definitions

```typescript
export interface VatCalculationInput {
  taxDate: string;
  taxBaseIdr: string;
  downPaymentDeductionIdr?: string;
  trxCode: '01' | '02' | '03' | '04' | '05' | '06' | '07' | '08' | '09';
  isUnimposedVat?: boolean;
}

export interface VatCalculationResult {
  netTaxBaseIdr: string;
  otherTaxBaseIdr: string; // DPP Nilai Lain: ROUND((11/12) * netTaxBaseIdr, 0)
  vatIdr: string;          // ROUND(11% * netTaxBaseIdr, 0)
  appliedRateId: string;
}

export interface CoretaxXmlExportRequest {
  companyCode: string;
  taxInvoiceIds: string[];
  validateOnly?: boolean;
}

export interface WhtCandidatePullRequest {
  companyCode: string;
  sourceType: 'PAYMENT' | 'VOUCHER' | 'LOAN';
  dateFrom: string;
  dateTo: string;
}
```

### Mock Implementation

#### Mock Server Configuration

```typescript
// filepath: mocks/stub.ts
export const phase3Mocks = [
  { endPoint: '/api/v1/tax/vat/calculate', method: 'POST', json: 'vat-pmk131-calc.json' },
  { endPoint: '/api/v1/tax/vat/coretax-xml', method: 'POST', json: 'coretax-xsd-validation.json' },
  { endPoint: '/api/v1/tax/wht/equalization', method: 'POST', json: 'wht-equalization-job.json' },
];
```

#### Mock Response

```json
// filepath: mocks/responses/vat-pmk131-calc.json
{
  "status": "SUCCESS",
  "data": {
    "netTaxBaseIdr": "120000000",
    "otherTaxBaseIdr": "110000000",
    "vatIdr": "13200000",
    "appliedRateId": "vat_pmk131_2025"
  }
}
```

### State Management Flow

```mermaid
sequenceDiagram
    participant U as Tax Officer
    participant UI as VAT / WHT Workbench
    participant API as Tax API
    participant SVC as Tax / Coretax Service
    participant DB as Prisma DB
    participant S3 as MinIO

    U->>UI: Select VAT Out rows -> Export Coretax XML
    UI->>API: POST /api/v1/tax/vat/coretax-xml
    API->>DB: Fetch TaxInvoices + Company NITKU + Vendor NITKU + Refs
    API->>SVC: Build <TaxInvoiceBulk> + validate TaxInvoice.xsd
    alt XSD Validation Fails
        SVC-->>API: Return line-level XSD errors
        API-->>UI: 422 { xsdErrors }
    else XSD Valid
        SVC->>S3: Save XML artifact
        API-->>UI: 200 { signedDownloadUrl }
    end
```

### Custom Hook Implementation

```typescript
import { useMemo } from 'react';
import Decimal from 'decimal.js';

export function useVatCalculator(
  taxBaseIdr: string,
  dpDeductionIdr: string,
  dppNumerator = 11,
  dppDenominator = 12,
  vatPercent = '12',
  isUnimposed = false
) {
  return useMemo(() => {
    const base = new Decimal(taxBaseIdr || '0');
    const dp = new Decimal(dpDeductionIdr || '0');
    const netBase = Decimal.max(0, base.minus(dp));

    if (isUnimposed) {
      return { netTaxBaseIdr: netBase.toFixed(0), otherTaxBaseIdr: '0', vatIdr: '0' };
    }

    const otherBase = netBase
      .times(dppNumerator)
      .dividedBy(dppDenominator)
      .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
    const vat = otherBase
      .times(new Decimal(vatPercent).dividedBy(100))
      .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);

    return {
      netTaxBaseIdr: netBase.toFixed(0),
      otherTaxBaseIdr: otherBase.toFixed(0),
      vatIdr: vat.toFixed(0),
    };
  }, [taxBaseIdr, dpDeductionIdr, dppNumerator, dppDenominator, vatPercent, isUnimposed]);
}
```

## Testing Requirements

### Integration Tests (Target: 80% Coverage)

1. Core Functionality Tests

```typescript
describe('Indonesian Tax & Coretax Compliance', () => {
  it('should compute PMK 131/2024 DPP Nilai Lain (11/12 * 12%) with exact integer rounding', async () => {
    // Assert 120,000,000 -> OtherTaxBase 110,000,000 -> VAT 13,200,000
  });

  it('should generate XSD-valid <TaxInvoiceBulk> XML matching Golden Fixture', async () => {
    // Validate XML structure against TaxInvoice.xsd
  });

  it('should compute progressive PPh 21 across yearly cumulative brackets and honor Vendor_SKB/DGT', async () => {
    // Verify bracket split and treaty override rate
  });
});
```

2. Responsive Tests

```typescript
describe('Tax Workbench Responsive Behavior', () => {
  it('should keep Tax Calculation Summary visible and accessible on tablet and mobile', async () => {
    // Verify summary card reflow
  });
});
```

3. Edge Cases

```typescript
describe('Tax Regulatory Edge Cases', () => {
  it('should reject Faktur Revision when last 13 digits do not match original Faktur', async () => {
    // Expect 422 validation error
  });

  it('should alert MD45 users across ALL companies/KPPs hitting >=75% NSFP consumption', async () => {
    // Seed 2 KPPs (>75% on second KPP) and verify both checked (no TOP 1 bug)
  });
});
```

### Performance Tests

1. Event Performance

```typescript
describe('Bulk Tax Export & PIV Performance', () => {
  it('should build and XSD-validate 500 Coretax invoices in under 3 seconds', async () => {
    // Benchmark coretaxXmlBuilder
  });
});
```

2. Resource Management

```typescript
describe('PIV Stream Cleanup', () => {
  it('should clean temporary buffers after splitting 200-page Faktur PDF', async () => {
    // Verify bounded worker RSS memory
  });
});
```

### Test Environment Setup

```typescript
beforeEach(() => {
  // Seed VAT_Rate (PMK 131/2024), KPP_Company, Cutoffs, Vendor_NPWP/SKB/DGT, TaxIncomeContinuousRate
});
```

### Accessibility Tests

```typescript
describe('Tax & XSD Validation Accessibility', () => {
  it('should provide keyboard-navigable XSD error list linking directly to invalid invoices', async () => {
    // Verify focus management and ARIA error descriptions
  });
});
```
