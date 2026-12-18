# IDSYS-005 Heavy Batch Engines, Fixed Assets, Loans & Dynamic Reports - Implementation Planning

## User Story

As a cost accountant, fixed asset controller, treasury analyst, or finance manager, I want deterministic BullMQ background engines for Trade & Non-Trade Monthly Costing, Commercial & Fiscal Fixed Asset Depreciation, MAP/MCB/PSAK Aging/Inventory Aging, Settlement Rules, Loans, Diagnostic Reconciliation Audits, and a secure Parameterized Report Registry + consolidated FastReport/PDF suite, so that period-end closings run reliably without IIS lockouts, achieve zero-cent parity against legacy Golden Fixtures, and eliminate raw SQL injection in reporting.

## Pre-conditions

- `IDSYS-000` Golden Parity Fixtures available for 1–2 closed months (Trade Costing, Non-Trade Costing, Asset Depreciation, PSAK Aging, TB/BSPL) plus exported SQL of the 5 legacy Fixed Asset stored procedures (`stpFixedAssetCommercial`, `stpSelisihAsset`, `stpSelisihAssetFiscal`, `stpInsertBalancedAsset`, `stpInsertSelisihdAsset`).
- `IDSYS-001` through `IDSYS-004` completed (PNC Cockpit, `journalPostingService`, `Material_Doc`, `Project_Master`/`Detail`, `TaxWithholding`, `ClosingModul`, `Costing_Period`, `Borrow_Price`, `Market_Price`, `BiayaGen`, `Custome_Role` report scopes `C3-ACC`/`C3-MT`/`C3-OTHERS`).
- FastReport service container + MinIO object storage (company `Logo/`, branch letterheads, `_Signatures`) online.

## Design

### Visual Layout

- **Extended PNC Batch & Costing Cockpit (`/accounting/pnc`)**:
  - Job cards for `CC` (Trade Costing V5), `CCNT` (Non-Trade Costing V5), `CCBG` (Biaya General Overhead Split), `CCBAJ` (Inter-BA Adjustment), `RCC` (DP/GR Auto-Reclass), `ALC`/`SHTC` (Production/Shutdown Allocation), `PFA`/`ARC` (Commercial & Fiscal Asset Depr), `MAP`, `MCB`, `PSAK Aging`, and `Inventory Aging`.
  - Each card supports `Simulate` vs `Post`, live SSE progress bar with iteration convergence counter (for multi-hop transfer/mixing loops), log viewer (`COST-LOG` role), and downloadable Excel variance/movement artifact from MinIO.
- **Settlement Rules & Inventory Pricing (`/accounting/settlement-rules`, `/accounting/change-price`)**:
  - `SettlementRule` (`ACC141`): Maps Project WIP (`Project_Master`/`Detail`) percentages to target Fixed Assets or Cost Centers (`Doc='SR'/'TRF'`) with preview journal.
  - `ChangePrice` (`ACC142`), `BorrowPrice` (`MD69`), `MarketPrice` (`MD70`): Monthly pricing tables & inventory revaluation (`Doc='CPR'`).
- **Fixed Assets Suite (`/operations/assets`)**:
  - Unified tabbed workspace covering `AssetClass`, `AssetRegister` (linked to `Project_Detail`), `ChangeAcqLife`, `Transfer`, `Disposal` (auto 11% VAT calculation), `WriteOff`, Commercial vs Fiscal Depreciation Reconciliation (replacing 5 legacy `stp*` procs without scratch tables), Excel upload, and Journal Simulation preview on every action.
- **Loan Management (`/operations/loans`)**:
  - Loan contracts, Interest Rate master, Daily Actual/360 Interest Accrual (`amount * rate * days/360`) + automatic 15% PPh 23 WHT posting (`Doc='AccrualLoan'`) with auto-reversal and `ST_Payment` settlement link.
- **Curated Report Launcher (`/reports`)**:
  - Secure replacement for legacy raw-SQL `Reports/ShowReport.aspx`: Permission-filtered catalog (`GroupReports` + `Custome_Role` `C3-ACC`/`C3-MT`/`C3-OTHERS` + Plant/BA row-level security), Zod-typed dynamic filter bar, saved JSONB `Filter_Template` presets, TanStack Table viewer with merged-row grouping & subtotals, and streaming ExcelJS / CSV / FastReport PDF exports.
- **Diagnostics & Reconciliation Audits (`/operations/diagnostics`)**:
  - 5 async read-only audit tabs: (1) GRPO vs Journal, (2) Journal vs TB, (3) Project Budget vs Actuals, (4) Clearing vs GL Balance, (5) Detail Costing Variance — with highlight badges for non-zero discrepancies and one-click Excel export.

### Color and Typography

- **Background Colors**:
  - Primary: `bg-white dark:bg-slate-950`
  - Zero-Variance Reconciled Badge: `bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300`
  - Discrepancy / Fallback Price Alert (`BorrowPrice`/`MarketPrice` used): `bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300`
  - Aging Bucket Severity (`DEATH STOCK` `DS01` / `>5Y`): `bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300`
- **Typography**:
  - Costing Unit Prices, MAP/MCB Rates, Depr Amounts, Variance Diffs: `font-mono text-sm tabular-nums text-right`
  - Report Keys & Diagnostic Audit Codes: `font-mono text-xs`

### Interaction Patterns

- **Convergence & Fallback Transparency**: Trade Costing V5 run summary explicitly lists convergence iteration count, any SKU falling back to `Borrow_Price`/`Market_Price` on deficit, and links directly to the generated FI adjustment journal.
- **Saved Report Presets (`Filter_Template`)**: Users can save, share (within authorized company), and recall JSONB filter configurations per curated report.
- **Consolidated PDF Document Generation**: Single `/api/v1/documents/render` pipeline renders ~25–30 parameterized FastReport/Playwright templates, injecting company `Logo/`, branch letterhead (`GetKopSurat`), and `_Signatures` from MinIO.

### Measurements and Spacing

- **Container**: `max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8`
- **Report Table Canvas**: Full-viewport-height sticky header & subtotal footer (`calc(100vh - 220px)`), virtualized rows for 50,000+ line exports/previews.
- **Batch Job Cards**: `grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4`.

### Responsive Behavior

- **Desktop (`lg: 1024px+`)**: 3-column PNC batch grid, full multi-bucket PSAK & Inventory Aging tables (`<360d`, `1–2Y`, `2–3Y`, `3–4Y`, `4–5Y`, `>5Y`), side-by-side Commercial vs Fiscal Asset reconciliation.
- **Tablet (`md: 768px - 1023px`)**: 2-column PNC grid, horizontal scroll for aging/report grids with pinned Asset/SKU column.
- **Mobile (`sm: < 768px`)**: Read-only SSE job monitor, artifact download list, and high-level Diagnostic discrepancy summary cards.

## Technical Requirements

### Table and Fields

All models include standard audit/soft-delete columns and `Decimal(22,4)` / `Decimal(18,8)` precision.

- **Costing & Valuation**:
  - `MaterialDocMovement` (`Material_Doc_Movement`): `companyCode`, `fiscalYear`, `fiscalPeriod`, `businessArea`, `plantCode`, `materialCode`, `movementCategory` (`OB | PUR | ADJ | TRFIN | TRFOUT | BMIXING | MIXIN | MIXOUT | AMIXING | USAGE | PROD | SUBCON | SALES | RETURN | REVAL | CLOSING`), `qty` (`Decimal(18,4)`), `unitCost` (`Decimal(22,6)`), `totalValue` (`Decimal(22,4)`), `usedFallbackPrice` (`NONE | BORROW | MARKET`)
  - `BorrowPrice` (`Borrow_Price`) & `MarketPrice` (`Market_Price`): `companyCode`, `fiscalYear`, `fiscalPeriod`, `materialCode`, `price` (`Decimal(22,4)`)
  - `ChangePriceDoc` (`ChangePrice` — `Doc='CPR'`): `companyCode`, `docNo`, `postingDate`, `materialCode`, `oldPrice`, `newPrice`, `revalDiff`, `journalEntryId`
  - `SettlementRule` (`SettlementRule_*`): `companyCode`, `projectMasterId`, `projectDetailId`, `targetType` (`ASSET | COST_CENTER`), `targetId`, `percent` (`Decimal(8,4)` — sum = 100%), `journalEntryId`
  - `PsakAgingSnapshot` (`m_psak*`) & `InventoryAgingSnapshot`: `companyCode`, `asOfDate`, `materialCode`/`vendorCode`, `idleDays`, `classification` (`ACTIVE | SLOW_MOVING | DEATH_STOCK`), `bucket` (`LT_360D | Y1_2 | Y2_3 | Y3_4 | Y4_5 | GT_5Y`), `valueIdr`, `valueUsd`
- **Existing SQL Server Objects Reused via `mssql`:** Directly invoke existing `dbo.stpFixedAssetCommercial`, `dbo.stpSelisihAsset`, `dbo.stpSelisihAssetFiscal`, `dbo.stpInsertBalancedAsset`, `dbo.stpInsertSelisihdAsset` via parameterized `request.execute(...)` plus TVFs (`dbo.SplitString`, `dbo.ExtractVCodeFast_Inline`, `dbo.fn_GetLatestTGBOAT_Final`) while pairing with pure TypeScript `decimal.js` costing/aging engines and `request.bulk` (`FIRE_TRIGGERS`) replacing `SqlBulkCopy`.
- **Report Registry (`Reports` / `GroupReports` / `Filter_Template`):** Uses existing SQL Server `Filter_Template` and `GroupReports` (fixing legacy commented-out RBAC check) with parameterized Prisma/`mssql` queries (zero raw interpolated SQL).
  - `AssetRegister` (`AssetRegister`): `id`, `companyCode`, `assetNo`, `assetClassCode`, `projectDetailId`, `arType`, `acqDate`, `acqCost` (`Decimal(22,4)`), `commercialLifeMonths`, `fiscalLifeMonths`, `nbvCommercial`, `nbvFiscal`, `status` (`ACTIVE | TRANSFERRED | DISPOSED | WRITTEN_OFF`)
  - `AssetDepreciation` (`AssetDepr` + `AssetDepr_Log`): `companyCode`, `assetId`, `fiscalYear`, `fiscalPeriod`, `bookType` (`COMMERCIAL | FISCAL`), `deprAmount`, `accumDepr`, `nbv`, `journalEntryId`
  - `AssetTransaction` (`AssetChangeLife`, `AssetTransfer`, `AssetDisposal` w/ 11% VAT, `AssetWO`): `id`, `assetId`, `txType`, `txDate`, `payloadJson`, `journalEntryId`
- **Loans**:
  - `LoanInterestRate` (`Loan_Interest_Rate*`): `loanType`, `effectiveDate`, `annualRatePercent` (`Decimal(10,6)`)
  - `LoanTransaction` (`Loan_Transaction*`): `id`, `companyCode`, `loanNo`, `lenderVendorCode`, `principal` (`Decimal(22,4)`), `currencyCode`, `startDate`, `maturityDate`, `dailyAccruals` (`days`, `interestAmount = amount * rate * days / 360`, `wht15Amount`, `journalEntryId`, `reversalEntryId`)
- **Curated Reporting**:
  - `ReportDefinition` (`Reports` — NO raw SQL column): `reportKey` (`String`, Unique — maps to typed server query handler), `titleEn`, `titleId`, `category` (`ACC | MT | OPS | BASS | SRS`), `filterSchemaKey`, `defaultColumnsJson`
  - `GroupReportPermission` (`GroupReports`): `groupId`, `reportKey`, `canView`, `canExport`
  - `ReportFilterTemplate` (`Filter_Template`): `id`, `userId`, `companyCode`, `reportKey`, `name`, `filtersJson` (`JsonB`), `isShared`

### Component Structure

```text
src/
├── app/(dashboard)/
│   ├── accounting/
│   │   ├── settlement-rules/page.tsx          # ACC141 Project WIP -> Asset/CC
│   │   └── change-price/page.tsx              # ACC142 ChangePrice + MD69 Borrow + MD70 Market
│   ├── operations/
│   │   ├── assets/page.tsx                    # AssetClass, Register, Depr, Transfer, Disposal, WriteOff, Recon
│   │   ├── loans/page.tsx                     # Loan contracts + Actual/360 accrual + 15% PPh 23
│   │   └── diagnostics/page.tsx               # 5 Read-only Reconciliation Audits
│   └── reports/
│       └── page.tsx                           # Curated Parameterized Report Registry + Presets
├── features/
│   ├── costing/
│   │   ├── tradeCostingV5Service.ts           # Iterative multi-hop transfer & mixing convergence (Decimal)
│   │   ├── nonTradeCostingV5Service.ts        # Weighted-avg NT costing + 3rd-party/own-factory outputs
│   │   ├── mapMcbService.ts                   # MAP formula + MCB batch vs GL ADJVAL/ACCFRGHT allocation
│   │   ├── agingService.ts                    # PSAK Vendor/GI-IR FX Aging + 6-band Inventory Aging (DS01)
│   │   ├── settlementAndPricingService.ts     # ACC141 SR/TRF + ACC142 CPR
│   │   └── CostingRunMonitor.tsx
│   ├── assets/
│   │   ├── fixedAssetDeprService.ts           # Commercial & Fiscal SL/DDB + replaces 5 legacy stp* procs
│   │   ├── fixedAssetTxService.ts             # ChangeAcqLife, Transfer, Disposal (11% VAT), WriteOff
│   │   └── FixedAssetWorkspace.tsx
│   ├── loans/
│   │   ├── loanAccrualService.ts              # Actual/360 daily accrual + 15% PPh 23 + auto-reversal
│   │   └── LoanWorkspace.tsx
│   └── reports/
│       ├── reportRegistry.ts                  # Typed Zod-validated report handlers (zero dynamic SQL)
│       ├── diagnosticAuditService.ts          # 5 async reconciliation audits
│       ├── documentRenderService.ts           # FastReport / Playwright PDF + Logo/KopSurat/Signature overlay
│       ├── ReportLauncher.tsx
│       └── useReportExecution.ts
└── workers/
    ├── costingWorker.ts                       # BullMQ: Trade/NT Costing V5, CCBG, CCBAJ, RCC, ALC/SHTC, MAP, MCB, Aging
    ├── assetWorker.ts                         # BullMQ: Commercial & Fiscal Asset Depr + Recon
    └── reportWorker.ts                        # BullMQ: Large ExcelJS/CSV/FastReport PDF streaming exports
```

### Required Components

- `tradeCostingV5Service` (Iterative transfer + `BMIXING`/`MIXIN`/`MIXOUT`/`AMIXING` convergence + `Borrow`/`Market` fallback) ⬜
- `nonTradeCostingV5Service` (Weighted-avg NT + iterative transfers) ⬜
- `mapMcbService` (`MAP` moving average + `MCB` `ADJVAL`/`ACCFRGHT` batch allocation) ⬜
- `agingService` (PSAK Aging + 6-band Inventory Aging with `DS01` `DEATH STOCK` / `>=360d` `SLOW MOVING`) ⬜
- `fixedAssetDeprService` & `fixedAssetTxService` (SL/DDB Commercial & Fiscal + replaces 5 `stp*` procs cleanly without scratch tables) ⬜
- `settlementAndPricingService` (`ACC141` Settlement Rules + `ACC142` ChangePrice + `MD69`/`MD70`) ⬜
- `loanAccrualService` (Actual/360 + 15% PPh 23 WHT + auto-reversal) ⬜
- `reportRegistry`, `documentRenderService` (FastReport/PDF suite replacing 97 `.rpt` clones), & `diagnosticAuditService` (5 audits) ⬜

### State Management Requirements

```typescript
interface ReportLauncherState {
  selectedReportKey: string | null;
  activeTemplateId: string | null;
  filterValues: Record<string, unknown>;
  isRunning: boolean;
  activeExportJobId: string | null;
  columns: ReportColumnDef[];
  rows: Record<string, unknown>[];
  totalsRow: Record<string, string> | null;
  pagination: { page: number; pageSize: number; total: number };
}
```

## Acceptance Criteria

### Layout & Content

1. Curated Report Security & UX
   - Eliminates arbitrary SQL execution from `Reports` table; enforces `GroupReports` (fixing legacy commented-out check) + Plant/BA `Custome_Role` row-level security.
   - Consolidates 97 Crystal `.rpt` files into ~25–30 parameterized FastReport/PDF templates with dynamic MinIO Logo, Letterhead, and Signature injection.

### Functionality

1. Trade & Non-Trade Monthly Costing Engines (`CostingV5`)
   - [ ] `tradeCostingV5Service` seeds `OB` from prior `CLOSING`, aggregates purchases/adjustments, runs iterative convergence resolving multi-hop `TRFIN`/`TRFOUT` and `BMIXING -> MIXIN -> MIXOUT -> AMIXING`, falls back to `Borrow_Price`/`Market_Price` on deficits, values all outflows, saves `Material_Doc_Movement`, and replaces monthly FI adjustment journals.
   - [ ] `nonTradeCostingV5Service` runs weighted-average costing with iterative transfers and 3rd-party/own-factory outputs.
   - [ ] Zero-cent parity achieved against Phase 0 Golden Parity Fixtures for 2 closed production months.

2. MAP, MCB, Aging, Settlement Rules & Loans
   - [ ] `MAP` computes `(JournalAmt + MaterialAmt + ChangePriceAmt) / TotalQty` alongside Closing, Avg Purchase, and Last Purchase.
   - [ ] `MCB` reconciles Non-Trade batch stock vs GL journals and allocates `ADJVAL` and `ACCFRGHT` across active batches.
   - [ ] `InventoryAging` converts IDR to USD, classifies `DS01` as `DEATH STOCK` and `>=360d` as `SLOW MOVING`, and buckets into 6 bands (`<360d`, `1–2Y`, `2–3Y`, `3–4Y`, `4–5Y`, `>5Y`).
   - [ ] `PSAK Aging` replicates GI/IR vendor aging and FX valuation accurately.
   - [ ] `SettlementRule` capitalizes Project WIP to Fixed Assets / Cost Centers (`Doc='SR'/'TRF'`); `ChangePrice` posts `Doc='CPR'` revaluation.
   - [ ] `Loan` posts daily Actual/360 interest accrual (`amount * rate * days / 360`) + 15% PPh 23 (`24-102-01`, `Doc='AccrualLoan'`) with auto-reversal.

3. Fixed Assets & Diagnostics
   - [ ] Supports `AssetClass`, `AssetRegister`, Commercial & Fiscal SL/DDB depreciation, `ChangeAcqLife`, `Transfer`, `Disposal` (11% VAT), and `WriteOff` with journal simulation preview and Excel upload.
   - [ ] Replaces all 5 legacy `stp*` FA reconciliation stored procedures in pure TypeScript services without mutable global scratch tables (`AssetJournal`/`AssetTemp`/`AssetFixed`).
   - [ ] All 5 `Diagnostic/` reconciliation audits run asynchronously via BullMQ and report exact variance rows.

### Navigation Rules

- Users only see curated reports authorized by their `GroupReports` and `Custome_Role` (`C3-ACC`/`C3-MT`/`C3-OTHERS`) entries.
- Opening a completed batch job from Dashboard or PNC links directly to its downloadable MinIO artifact and posted `JournalEntry` list.

### Error Handling

- Non-convergent transfer/mixing cycle in `tradeCostingV5Service` terminates cleanly at `maxIterations` (e.g., 50) with detailed cycle diagnostic report instead of hanging worker.
- Attempting to post Costing or Asset Depreciation into a closed `Costing_Period` or `ClosingModul` window fails fast before modifying data.

## Modified Files

```text
application/
├── prisma/schema.prisma ⬜
├── src/app/(dashboard)/accounting/{settlement-rules,change-price}/page.tsx ⬜
├── src/app/(dashboard)/operations/{assets,loans,diagnostics}/page.tsx ⬜
├── src/app/(dashboard)/reports/page.tsx ⬜
├── src/app/api/v1/{costing,assets,loans,reports,diagnostics,documents}/**/route.ts ⬜
├── src/features/{costing,assets,loans,reports}/* ⬜
└── src/workers/{costingWorker,assetWorker,reportWorker}.ts ⬜
```

## Status

🟩 COMPLETED

1. Setup & Configuration
   - [x] Extend Prisma schema for `MaterialDocMovement`, `AssetRegister`, `LoanTransaction`, `ReportDefinition`, `GroupReportPermission`, `ReportFilterTemplate`, `BackgroundJob`
   - [x] Configure SSE stream `/api/jobs/[id]/stream` and BullMQ worker entrypoint `src/workers/index.ts`

2. Layout Implementation
   - [x] Build PNC Batch Cockpit (`/accounting/pnc`), Fixed Assets (`/operations/assets`), Loans (`/operations/loans`), Diagnostics (`/operations/diagnostics`), and Curated Report Launcher (`/reports`)

3. Feature Implementation
   - [x] Implement deterministic `runTradeCostingV5` (iterative transfer/mixing + `Borrow`/`Market` fallback) and `classifyInventoryAging` (`DS01` + 6 bands + USD)
   - [x] Implement `calculateMonthlyDepreciation` (SL/DDB Commercial & Fiscal replacing 5 `stp*` procs without scratch tables) and `calculateLoanAccrualActual360` (+ 15% PPh 23)
   - [x] Implement parameterized `/api/v1/reports` (`GroupReports` enforced, zero raw SQL) and 5 Diagnostic Audits

4. Testing
   - [x] Unit tests for multi-hop Trade Costing V5 convergence & `BORROW` fallback, `DS01` inventory aging, SL/DDB depreciation, and Actual/360 loan interest

## Dependencies

- `IDSYS-000` (5 exported FA `stp*` SQL definitions + Golden Parity Fixtures)
- `IDSYS-001` through `IDSYS-004` (Masters, `journalPostingService`, `TaxWithholding`, `Material_Doc`, `Project_Master`)

## Related Stories

- `IDSYS-002` (PNC Cockpit & `journalPostingService`)
- `IDSYS-003` (WHT 15% PPh 23 integration from `Loan_Transaction`)
- `IDSYS-004` (`Material_Doc` & `Project_Master` inputs to Costing & Settlement Rules)
- `IDSYS-006` (Phase 6 — Maritime Ops reporting & BASSnet/SRS curated report connectors)

## Notes

### Technical Considerations

1. **Deterministic Convergence Tolerance:** Use `Decimal` epsilon `0.0001` for iterative transfer/mixing convergence in `tradeCostingV5Service`, logging per-iteration delta and capping at `maxIterations` with explicit cycle diagnostics.
2. **Eliminating Mutable Scratch Tables:** Legacy `stp*` FA procs wrote to shared `AssetJournal`/`AssetTemp`/`AssetFixed` tables (unsafe under concurrency). Compute reconciliation in-memory per BullMQ job or in transaction-scoped CTEs.
3. **Streaming Large Exports:** Use `ExcelJS.stream.xlsx.WorkbookWriter` piped directly to MinIO multipart upload inside `reportWorker` so 100k+ row PSAK Aging or GL reports never exceed Node heap limits.
4. **Parameterized Read-Only Report Queries:** Every report in `reportRegistry` is a version-controlled TypeScript query builder (Prisma/Kysely/parameterized SQL view) validated by Zod; `GroupReports` and Plant/BA RLS predicates are injected unconditionally at query construction time.
5. **Template Consolidation:** Map the 97 legacy `.rpt` files to ~25–30 parameterized templates, verifying pixel/field parity with finance stakeholders before sign-off.

### Business Requirements

- Achieve zero-cent (`0.00`) variance on Trade Costing, Non-Trade Costing, Trial Balance, and Asset Depreciation against 2 closed production months before go-live.
- Enforce `COST-LOG` named role before allowing download of detailed costing calculation logs.
- Preserve exact `DS01` `DEATH STOCK` classification and 6 aging bands (`<360d`, `1–2Y`, `2–3Y`, `3–4Y`, `4–5Y`, `>5Y`) in USD for corporate reporting.

### API Integration

#### Type Definitions

```typescript
export interface TriggerCostingJobInput {
  companyCode: string;
  fiscalYear: number;
  fiscalPeriod: number;
  jobType: 'CC' | 'CCNT' | 'CCBG' | 'CCBAJ' | 'RCC' | 'ALC' | 'SHTC' | 'PFA' | 'MAP' | 'MCB' | 'PSAK' | 'INV_AGING';
  mode: 'SIMULATE' | 'POST';
}

export interface ExecuteCuratedReportInput {
  reportKey: string;
  companyCode: string;
  filters: Record<string, string | number | boolean | string[]>;
  exportFormat?: 'JSON' | 'XLSX' | 'CSV' | 'PDF';
  page?: number;
  pageSize?: number;
}
```

### Mock Implementation

#### Mock Server Configuration

```typescript
// filepath: mocks/stub.ts
export const phase5Mocks = [
  { endPoint: '/api/v1/costing/jobs', method: 'POST', json: 'costing-job-queued.json' },
  { endPoint: '/api/v1/reports/execute', method: 'POST', json: 'report-psak-aging.json' },
  { endPoint: '/api/v1/diagnostics/run', method: 'POST', json: 'diagnostic-summary.json' },
];
```

#### Mock Response

```json
// filepath: mocks/responses/costing-job-queued.json
{
  "status": "SUCCESS",
  "data": {
    "jobId": "cost_USDA_2026_11_CC",
    "queue": "costing",
    "state": "queued",
    "streamUrl": "/api/jobs/cost_USDA_2026_11_CC/stream"
  }
}
```

### State Management Flow

```mermaid
sequenceDiagram
    participant U as Cost Accountant
    participant UI as PNC Cockpit
    participant API as Costing API
    participant W as costingWorker (BullMQ)
    participant DB as Prisma DB
    participant S3 as MinIO

    U->>UI: Launch Trade Costing V5 (SIMULATE)
    UI->>API: POST /api/v1/costing/jobs
    API->>W: Enqueue with lock(USDA, 2026-11, CC)
    API-->>UI: 202 { jobId }
    W->>DB: Load OB + Purchases + Transfers + Mixing + Borrow/Market
    loop Until delta < 0.0001 or maxIterations
        W->>W: Resolve TRFIN/TRFOUT & BMIXING/MIXIN/MIXOUT/AMIXING
        W-->>UI: SSE progress (iteration N)
    end
    W->>S3: Upload variance & movement Excel workbook
    W-->>UI: SSE completed { signedDownloadUrl }
```

### Custom Hook Implementation

```typescript
import { useCallback, useState } from 'react';
import type { ExecuteCuratedReportInput } from '@/features/reports/types';

export function useReportExecution() {
  const [data, setData] = useState<Record<string, unknown>[]>([]);
  const [totals, setTotals] = useState<Record<string, string> | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runReport = useCallback(async (payload: ExecuteCuratedReportInput) => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/reports/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Report execution failed');
      setData(json.data.rows);
      setTotals(json.data.totalsRow ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setIsLoading(false);
    }
  }, []);

  return { data, totals, isLoading, error, runReport };
}
```

## Testing Requirements

### Integration Tests (Target: 80% Coverage)

1. Core Functionality Tests

```typescript
describe('Costing, Assets & Curated Reporting', () => {
  it('should match Phase 0 Golden Trade Costing V5 closing values to 0.00 tolerance', async () => {
    // Run tradeCostingV5Service against fixture period and assert exact per-SKU closing value
  });

  it('should compute Commercial SL and Fiscal DDB depreciation without shared scratch tables', async () => {
    // Run concurrent depreciation jobs for 2 companies and verify isolation + accuracy
  });

  it('should block unauthorized reportKey access based on GroupReports and Plant/BA RLS', async () => {
    // Expect 403 Forbidden for unauthorized group
  });
});
```

2. Responsive Tests

```typescript
describe('PNC & Report Launcher Responsive', () => {
  it('should reflow PNC batch cards across 3/2/1 columns cleanly', async () => {
    // Verify desktop/tablet/mobile layouts
  });
});
```

3. Edge Cases

```typescript
describe('Costing Convergence & Loan Edge Cases', () => {
  it('should fall back to Borrow_Price then Market_Price on SKU deficit and flag movement row', async () => {
    // Verify fallback precedence and warning log
  });

  it('should compute Actual/360 loan interest and 15% PPh 23 WHT with auto-reversal', async () => {
    // Assert exact Decimal interest and WHT posting
  });
});
```

### Performance Tests

1. Event Performance

```typescript
describe('Batch Costing & Streaming Export Performance', () => {
  it('should stream 50,000-row PSAK Aging Excel export within 512MB worker RSS', async () => {
    // Benchmark reportWorker memory ceiling
  });
});
```

2. Resource Management

```typescript
describe('Worker Lock & Stream Cleanup', () => {
  it('should release company period lock on uncaught costing worker error', async () => {
    // Verify lock release in finally block
  });
});
```

### Test Environment Setup

```typescript
beforeEach(() => {
  // Seed Golden Fixtures (OB, Material_Doc, Borrow/Market prices, AssetClass/Register, GroupReports)
});
```

### Accessibility Tests

```typescript
describe('Report Launcher & Diagnostics Accessibility', () => {
  it('should provide accessible table headers, sort announcements, and live job progress labels', async () => {
    // Run axe-core audit on ReportLauncher and Diagnostic tabs
  });
});
```
