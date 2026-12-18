# IDSYS-004 Supply Chain (MT), Project Budgeting & Invoicing - Implementation Planning

## User Story

As a procurement officer, sales coordinator, warehouse clerk, project controller, or AP/AR accountant, I want a unified Next.js Supply Chain (`MT`) suite covering CAPEX/AFCE/Project WBS, P2P, O2C, Inventory & 50+ Movement Types, Weighbridge (`WBNET`) integration, AP/AR Invoicing (including BASSnet), Vouchers, Payments, Bank Giro/Cheque printing (`PPV`), and Mandiri Cash Management (`MCM`), so that end-to-end commercial flows execute with strict budget/credit/stock controls, automated Release Matrix routing, and real-time provisional accounting.

## Pre-conditions

- `IDSYS-001` completed (RBAC incl. `MCP`, `EPPR`, `ASM`, `PAY-CREATOR`, `PAY-CHECKER`, `BASS-INVOICE`, `FreezeStock`, `ClosingModul`, `LimitPrice`, Vendor, Material, Plant/SLoc, UoM).
- `IDSYS-002` completed (`releaseEngineService`, `journalPostingService`, `Clearing`, `Currency_Rate`).
- `IDSYS-003` completed (`vatCalculationService`, `whtCalculationService`, `TaxInvoice` hook for AP/AR invoicing).
- 20 Bank Giro/Cheque `.xlsx` templates (`MT/PPV/Templates/`) and consolidated FastReport/PDF layouts for PO/SO/DO/STO/Invoice uploaded to template repository.

## Design

### Visual Layout

Unified Single-Form Pattern across all `MT` sub-modules (retiring legacy `IndexOld`, `FormEntry.Old`, and duplicate `Create`/`Edit`/`Details` pages):
- **Budget, CAPEX & Project WBS (`/supply-chain/projects`)**:
  - Tabbed lifecycle: Annual `CAPEX` (`ST_CAPEX`) -> `AFCE`/`AFRM`/`AFOC` expenditure authorization -> Interactive 4-level WBS Tree (`PROJECT_MASTER`/`DETAIL`/`Project_Material`) with real-time Budget vs Committed vs Actuals progress bar, Supplementary Budget Release button, Tolerance Unlock badge, and one-click `Create Reservation` / `Create Service PR` actions.
- **Procurement P2P (`/supply-chain/procurement/*`)**:
  - Unified tabbed/typed workspace for `PR` -> `PQ`/`PQ1` (with `Limit_Price` variance highlight) -> `CO` (Contract) -> Unified Purchase Order (`PO` Trade/Non-Trade, `POS` Subcontract w/ BOM components, `SPO` Service) with Pricing Conditions drawer (`ST_PO_DETAIL_CONDITION`) & Back-to-Back `SO` link -> `SES` (Service Entry Sheet).
- **Sales & Delivery O2C (`/supply-chain/sales/*`)**:
  - Unified Sales Order (`SO` Trade, `SON` Non-Trade + `SOComplete`, `SORetur`, `SSO` Service/Chartering) with customer credit-limit & auto-block status badge -> Delivery Orders (`DO` w/ batch & `ASM` stock-minus override, `DOP` linked to `WB_TRANSACTION` weighbridge tickets, `DORetur`, and `DOMemo` late-lifting penalty calculator).
- **Inventory & Logistics (`/supply-chain/inventory/*`)**:
  - Stock Balance Inquiry (`MT/List`), Physical Realization (`Real` w/ gain/loss tolerance check), Direct Material Docs (`Doc` supporting 50+ `_MVT` movement types filtered by `Custome_Role` `_MVT`), Stock Transfer Orders (`STO` + `SPK`/`BA`/`IPM`/`SPAL` PDFs), Project Reservations (`TP` or auto-`PR` at MAP price), and Store Issue Vouchers (`SIV`).
- **AP/AR Invoicing (`/supply-chain/invoicing/*`)**:
  - Clean modular replacement for monolithic 753 KB `MT/Invoice/Form.aspx.cs` and 311 KB `InvoiceBass`: Mode selector (`PUR` AP LIV, `SAL` AR Billing, `DP` Down Payment/Panjar, `INVME` Credit/Debit Memo, `BASS` BASSnet AP) + Source GR/DO/SES picker + Multi-currency FX panel + Embedded Tax/PPN/PPh/Faktur tab + Journal Simulation preview modal before posting.
- **Vouchers, Payments, PPV & Mandiri MCM (`/supply-chain/payments/*`)**:
  - Payment/Receipt Vouchers (`PV`/`RV` with `PAY-CREATOR` / `PAY-CHECKER` segregation of duties), Cash/Bank Settlement (`ST_Payment` settling `Clearing` & `Loan_Transaction` + realized FX `FER`/`FER_BANK`), **`PPV`** Bank Giro/Cheque/RTGS/LOA generator (20 `ExcelJS` templates + Indonesian *Terbilang* + workbook password audit in `m_exportFile`), and **Mandiri `MCM1`–`MCM3`** vendor bank & payment batch exporter (`.xlsx` / encrypted `.csv`, `MCM_Log`).
- **MT Reports (`/supply-chain/reports`)**: Contract vs Billing, DP vs FP Panjar/Pelunasan, GR vs LIV (`GRCompare`), Movement Valuation, Price Comparison (`PCLReport`), Sales Profitability.

### Color and Typography

- **Background Colors**:
  - Primary: `bg-white dark:bg-slate-950`
  - Budget/Credit Safe: `bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300`
  - Tolerance Warning (`Limit_Price` variance / Over-delivery): `bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300`
  - Blocked (`FreezeStock` / Budget Exceeded / Blocked Customer): `bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300`
- **Typography**:
  - Document Chain Badges (`PR -> PO -> GR -> LIV -> PV -> PAY`): `font-mono text-xs font-medium`
  - Quantities, Unit Prices, Conditions, Penalties: `font-mono text-sm tabular-nums text-right`

### Interaction Patterns

- **Document Flow Breadcrumb Drawer**: Every P2P/O2C/Invoice screen shows an interactive document chain (`PR -> PQ -> PO -> Real/GR -> Invoice -> Voucher -> Payment`) with click-through navigation.
- **Invoice Modular Stepper / Tabs**: Splits legacy 753 KB form into 4 focused tabs (`1. Header & Source Docs`, `2. Line Items & Conditions`, `3. Tax / PPN / PPh`, `4. Journal Preview & Post`) with live validation.
- **Segregation of Duties (`PAY-CREATOR` vs `PAY-CHECKER`)**: Creator cannot approve/post their own Payment Voucher; UI disables checker CTA with clear tooltip and backend enforces strict actor check.

### Measurements and Spacing

- **Container**: `max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8`
- **WBS Tree Indentation**: `pl-6` per hierarchy level (Levels 1..4) with aligned right-side monetary columns (`Budget`, `Supplement`, `Committed`, `Actual`, `Available`).
- **Line Item Grid**: Sticky Document Line #, Material/Service, Qty, UoM, Price, Total columns (`h-10` row height).

### Responsive Behavior

- **Desktop (`lg: 1024px+`)**: Full editable line grids, side-by-side WBS tree + detail drawer, split Document Chain view.
- **Tablet (`md: 768px - 1023px`)**: Tabbed horizontal-scroll grids with pinned Material/Total columns.
- **Mobile (`sm: < 768px`)**: Read-only inquiry, Stock Balance lookup, WB ticket viewer, and status tracking cards.

## Technical Requirements

### Table and Fields

All tables include standard audit/soft-delete columns and `Decimal(22,4)` / `Decimal(18,4)` precision.

- **Budget & Project**: `Capex` (`ST_CAPEX`), `Afce` (`ST_AFCE` — `AFCE | AFRM | AFOC`), `ProjectMaster` (`PROJECT_MASTER`: `budget`, `budgetTemp`, `autoTolerance`, `linkedAssetRegisterId`), `ProjectDetail` (4-level WBS), `ProjectMaterial`.
- **P2P**: `PurchaseRequisition` (`ST_PR*`), `PurchaseQuotation` (`ST_PQ*` + `limitPriceVariance`), `Contract` (`ST_CO*`), `PurchaseOrder` (`ST_PO*`/`ST_POS*`/`ST_SPO*` unified with `orderType: TRADE | NON_TRADE | SUBCONTRACT | SERVICE`, `backToBackSoId`, `bomComponents`, `conditions: ST_PO_DETAIL_CONDITION`), `ServiceEntrySheet` (`ST_SES*`).
- **O2C**: `SalesOrder` (`ST_SO*`/`ST_SSO*` unified with `orderType: TRADE | NON_TRADE | RETURN | SERVICE`), `DeliveryOrder` (`ST_DO*` incl. `DOP`, `DORetur`, `batchNo`, `allowStockMinusOverride`), `DoMemo` (`DOMemo`: `outstandingQty`, `penaltyDays`, `penaltyRate`, `surplus`, `discount`, `totalPenalty = (outstandingQty * penaltyDays * penaltyRate) + surplus - discount`), `WeighbridgeTransaction` (`WB_TRANSACTION`).
- **SQL Server Compatibility:** Uses Prisma (`sqlserver`) + `mssql` (`sql.VarChar` bindings on `Material_Doc`, `ST_Invoice`; `request.bulk` for high-volume uploads; `UPDLOCK, ROWLOCK, HOLDLOCK` on stock & sequence locks). Preserves 100% of active `MT/*` `TCodes` menus including all `MT/Reports/*` entries.
- **Invoicing & Payments**: `Invoice` (`ST_Invoice*` + `BASS_Invoice*` via `sourceSystem: IDSYS | BASSNET`, `invoiceType: PUR | SAL | DP | INVME`), `Voucher` (`ST_Voucher*` — `PV | RV`, `creatorUserId`, `checkerUserId`), `Payment` (`ST_Payment*` — links `Clearing` & `Loan_Transaction`, realized FX `FER`/`FER_BANK`), `PpvExportLog` (`m_exportFile`), `McmLog` (`MCM_Log`).

### Component Structure

```text
src/
├── app/
│   ├── (dashboard)/supply-chain/
│   │   ├── projects/page.tsx                  # CAPEX, AFCE, Project WBS
│   │   ├── procurement/
│   │   │   ├── pr/page.tsx
│   │   │   ├── pq/page.tsx
│   │   │   ├── contracts/page.tsx
│   │   │   ├── orders/page.tsx                # Unified PO / POS / SPO
│   │   │   └── ses/page.tsx
│   │   ├── sales/
│   │   │   ├── orders/page.tsx                # Unified SO / SON / SORetur / SSO
│   │   │   ├── delivery/page.tsx              # DO / DOP / DORetur
│   │   │   └── do-memo/page.tsx
│   │   ├── inventory/
│   │   │   ├── balances/page.tsx              # MT/List
│   │   │   ├── realizations/page.tsx          # Real
│   │   │   ├── material-docs/page.tsx         # 50+ _MVT
│   │   │   ├── sto/page.tsx
│   │   │   ├── reservations/page.tsx
│   │   │   └── siv/page.tsx
│   │   ├── invoicing/
│   │   │   ├── page.tsx                       # Unified AP/AR/DP/INVME
│   │   │   └── bassnet/page.tsx               # InvoiceBass
│   │   ├── payments/
│   │   │   ├── vouchers/page.tsx              # PV / RV
│   │   │   ├── execution/page.tsx             # ST_Payment
│   │   │   ├── ppv/page.tsx                   # 20 Bank Giro/Cheque templates
│   │   │   └── mcm/page.tsx                   # Mandiri MCM1-MCM3
│   │   └── reports/page.tsx                   # MT Reports
│   └── api/
│       ├── v1/supply-chain/**/route.ts
│       └── webhooks/wbnet/**/route.ts         # Authenticated REST + optional SOAP adapter
├── features/supply-chain/
│   ├── budgetGuardService.ts                  # Replaces SQL.onBudget + AFCE/WBS/Tolerance checks
│   ├── procurementService.ts                  # PR/PQ(Limit_Price)/CO/PO/POS/SPO/SES + Release hooks
│   ├── salesDeliveryService.ts                # SO/DO/DOP/DOMemo penalty + credit/block check
│   ├── inventoryPostingService.ts             # FreezeStock + ASM check + 50+ _MVT provisional GL posting
│   ├── invoiceService.ts                      # Modular replacement for 753KB Invoice + 311KB InvoiceBass + ReverseInvoice
│   ├── voucherPaymentService.ts               # PV/RV maker-checker + ST_Payment + Clearing/FER
│   ├── ppvBankExportService.ts                # ExcelJS 20 bank templates + Terbilang + password protection
│   ├── mcmExportService.ts                    # Mandiri MCM1-3 .xlsx / encrypted .csv + MCM_Log
│   ├── wbnetAdapterService.ts                 # HMAC/API-Key authenticated 10 WBNET operations
│   ├── ProjectWbsTree.tsx
│   ├── UnifiedInvoiceWizard.tsx
│   ├── DoMemoPenaltyCalculator.tsx
│   └── useInvoiceTotals.ts
```

### Required Components

- `budgetGuardService` & `ProjectWbsTree` (CAPEX/AFCE/WBS + `AssetRegister` auto-create + one-click Reservation/Service PR) ⬜
- `procurementService` (`PR`/`PQ1` Limit_Price check/`CO`/unified `PO`/`POS`/`SPO`/`SES`) ⬜
- `salesDeliveryService` (`SO`/`SON`/`SORetur`/`SSO`, `DO`/`DOP`/`DORetur`, `DOMemo` penalty formula) ⬜
- `inventoryPostingService` (`FreezeStock` guard, `ASM` stock-minus override, 50+ `_MVT` provisional GLs, `STO`, `Reservation`, `SIV`) ⬜
- `wbnetAdapterService` (Authenticated `/api/v1/wbnet/*` replacing unauthenticated `WBNET.asmx`) ⬜
- `invoiceService` & `UnifiedInvoiceWizard` (AP/AR/DP/INVME/BASSnet + `TaxInvoice` + `Journal` + `ReverseInvoice`) ⬜
- `voucherPaymentService` (`PAY-CREATOR`/`PAY-CHECKER`, `Clearing`, `Loan_Transaction`, realized FX `FER`/`FER_BANK`) ⬜
- `ppvBankExportService` (20 `ExcelJS` bank templates + *Terbilang* + password log) & `mcmExportService` (Mandiri `MCM1`–`MCM3`) ⬜

### State Management Requirements

```typescript
interface UnifiedInvoiceState {
  activeTab: 'HEADER' | 'LINES' | 'TAX' | 'PREVIEW';
  invoiceType: 'PUR' | 'SAL' | 'DP' | 'INVME';
  sourceSystem: 'IDSYS' | 'BASSNET';
  companyCode: string;
  vendorCode: string;
  currencyCode: string;
  fxRateLocal: string;
  selectedSourceDocs: string[]; // GR / DO / SES / BASS IDs
  lines: InvoiceLineDraft[];
  taxSummary: {
    dppIdr: string;
    otherTaxBaseIdr: string;
    vatIdr: string;
    whtIdr: string;
    grandTotalDoc: string;
  };
  simulatedJournalLines: JournalLinePreview[];
  isPosting: boolean;
}
```

## Acceptance Criteria

### Layout & Content

1. Decomposed Invoice UX
   - Replaces monolithic 753 KB `MT/Invoice/Form` and 311 KB `InvoiceBass` with a 4-tab `UnifiedInvoiceWizard` featuring live journal simulation preview prior to commit.
2. Consolidated Document Printing
   - Consolidates 34 legacy MT `.rpt` files into parameterized FastReport/PDF templates (PO, SO, DO, STO `SPK`/`BA`/`IPM`/`SPAL`, Invoice, Voucher).

### Functionality

1. Budget, CAPEX, AFCE & Project WBS
   - [ ] `budgetGuardService` enforces budget availability before PR/PO/Reservation/SES creation and supports tolerance unlocks.
   - [ ] Final approval of a Project automatically copies `budgetTemp -> budget`, applies `_AR.Auto_Tolerance`, auto-creates `AssetRegister` (`AR_Type='A'`), and enables one-click Reservation & Service PR.

2. Procurement (P2P) & Sales (O2C)
   - [ ] `PQ1` validates unit prices against time-sliced `Limit_Price` and flags variances; `PO` supports Trade, Non-Trade, Subcontract (`POS` BOM components), Service (`SPO`), pricing conditions, back-to-back `SO` links, and Release Matrix routing.
   - [ ] `SES` posts expense/asset `JournalEntry` + `MaterialDoc` atomically.
   - [ ] `DO` enforces stock availability unless user has `ASM` role; `DOP` links weighbridge tickets (`WB_TRANSACTION`); `DOMemo` computes `Total_Denda = (Outstanding_Qty * Hari_Denda * Nominal_Denda) + Surplus - Discount` and posts `JournalEntry`.

3. Inventory, Logistics & WBNET API
   - [ ] Enforces `FreezeStock` (`FSSet`) blocks (global or BA/Plant/SLoc/Material) and `Custome_Role` `_MVT` restrictions across all 50+ movement types (`OB`, `GRPO`, `GISO`, `TP`, `MIX`, `GIC`, `GIA`, `GIP`, `ADJ_SO`, `PRDIN/OUT`, `*/C`).
   - [ ] Posts provisional GL journals (GR/IR, SIT, Valuation Class GLs) ready for Phase 5 monthly costing finalization.
   - [ ] Exposes authenticated `/api/v1/wbnet/*` (API-Key / HMAC) covering all 10 legacy `WBNET.asmx` weighbridge adoption, ticket upload, and realization posting methods.

4. AP/AR Invoicing, Vouchers, Payments, PPV & MCM
   - [ ] Posts unified AP (`PUR`), AR (`SAL`), Down Payment (`DP`), Credit/Debit Memo (`INVME`), and `InvoiceBass` (`BASS-INVOICE` gated) with transactional `JournalEntry` + `TaxInvoice` creation and clean `ReverseInvoice` support.
   - [ ] Enforces `PAY-CREATOR` vs `PAY-CHECKER` maker-checker rules on `PV`/`RV`; `ST_Payment` settles `Clearing` & `Loan_Transaction` and posts realized FX (`FER`/`FER_BANK`).
   - [ ] `PPV` generates all 20 BCA/Mandiri Giro/Cheque/RTGS/LOA `.xlsx` files via `ExcelJS` with Indonesian *Terbilang* and logs workbook passwords to `m_exportFile`.
   - [ ] Mandiri `MCM1`–`MCM3` exports vendor bank & payment batches (`.xlsx` / encrypted `.csv`) logged in `MCM_Log`.

### Navigation Rules

- Clicking any linked document in the P2P/O2C Document Chain opens that document in its respective screen with context preserved.
- Attempting to edit a posted Invoice or paid Voucher switches form to read-only mode with a `Reverse` action instead.

### Error Handling

- Active `FreezeStock` window blocks inventory posting with exact matching freeze rule (`versionNo`, Plant/SLoc/Material).
- Insufficient stock without `ASM` role returns exact per-line shortfall (`requestedQty` vs `availableQty`).
- Blocked customer (`AutoBlockCustomer`) blocks new `SO`/`DO` creation with clear unblock contact message.

## Modified Files

```text
application/
├── prisma/schema.prisma ⬜
├── src/app/(dashboard)/supply-chain/**/page.tsx ⬜
├── src/app/api/v1/supply-chain/**/route.ts ⬜
├── src/app/api/webhooks/wbnet/**/route.ts ⬜
├── src/features/supply-chain/* ⬜
└── src/lib/terbilang.ts ⬜
```

## Status

🟩 COMPLETED

1. Setup & Configuration
   - [x] Extend Prisma schema for CAPEX/AFCE/Project, P2P/O2C `SupplyChainDoc`, `MovementType`, `MaterialDoc`, `WeighbridgeTransaction`, `Invoice`, `PaymentVoucher`
   - [x] Port Indonesian *Terbilang* utility (`src/lib/terbilang.ts`) and `ExcelJS` PPV workbook generator

2. Layout Implementation
   - [x] Build Supply Chain UI (`/supply-chain/projects`, `procurement`, `sales`, `inventory`, `invoicing`, `payments`)

3. Feature Implementation
   - [x] Implement `assertProjectBudgetAvailable`, `calculateDoMemoPenalty`, `assertStockNotFrozen`, and provisional GL inventory posting
   - [x] Implement HMAC-SHA256 authenticated `/api/webhooks/wbnet`
   - [x] Implement unified Invoice simulation/posting (`PUR`/`SAL`/`DP`/`INVME`/`BASSNET`), Maker-Checker Vouchers (`PAY-CREATOR` != `PAY-CHECKER`), `PPV` ExcelJS, and Mandiri `MCM` CSV

4. Testing
   - [x] Unit tests for `DOMemo` penalty formula, *Terbilang*, `WBNET` HMAC signature, `PPV` ExcelJS buffer, and Mandiri `MCM` CSV

## Dependencies

- `IDSYS-001` (`FreezeStock`, `ClosingModul`, `LimitPrice`, Vendor, Material, Plant/SLoc, RBAC roles)
- `IDSYS-002` (`releaseEngineService`, `journalPostingService`, `Clearing`, `Currency_Rate`)
- `IDSYS-003` (`vatCalculationService`, `whtCalculationService`, `TaxInvoice`)

## Related Stories

- `IDSYS-002` (Release/Approval & Core Accounting)
- `IDSYS-003` (Indonesian Tax & DJP Coretax Suite)
- `IDSYS-005` (Phase 5 — Monthly Trade/Non-Trade Costing finalizes `Material_Doc` provisional GLs; Settlement Rules capitalize `Project_Master` WIP)
- `IDSYS-006` (Phase 6 — Chartering & Agency auto-generate `ST_SSO`/`ST_SPO`/`ST_Invoice`; ShipRepair generates `Project_Master` WBS)

## Notes

### Technical Considerations

1. **Decomposing 753 KB `Invoice/Form.aspx.cs`:** Split into pure strategy modules (`PurInvoiceStrategy`, `SalInvoiceStrategy`, `DpInvoiceStrategy`, `CreditDebitMemoStrategy`, `BassInvoiceStrategy`) sharing one core validator and atomic posting transaction.
2. **Provisional vs Final Valuation:** Inventory transactions (`Material_Doc`) post provisional GLs immediately (GR/IR, SIT, Valuation Class) and tag lines for Phase 5 monthly weighted-average costing revaluation.
3. **WBNET Backwards Compatibility:** Implement core weighbridge logic behind authenticated `/api/v1/wbnet/*` REST endpoints; add a thin XML/SOAP compatibility route only if legacy weighbridge terminal firmware cannot be updated in Phase 4.
4. **Concurrence on Stock Deduction:** Lock `(companyCode, plantCode, slocCode, materialCode)` balance row during GI/DO posting so concurrent deliveries cannot drive stock negative without `ASM`.
5. **Password-Protected Bank Exports:** Use `ExcelJS` sheet/workbook protection for `PPV` giro/cheque exports and audit every download (`userId`, timestamp, hash) in `m_exportFile`.

### Business Requirements

- Preserve exact `DOMemo` penalty formula: `Total_Denda = (Outstanding_Qty * Hari_Denda * Nominal_Denda) + Surplus - Discount`.
- Enforce maker-checker separation (`PAY-CREATOR` vs `PAY-CHECKER`) on payment vouchers to satisfy external audit controls.
- Maintain exact Mandiri `MCM1`–`MCM3` bank batch column ordering and CSV encryption format accepted by Mandiri host-to-host portal.

### API Integration

#### Type Definitions

```typescript
export interface CreateInvoiceInput {
  idempotencyKey: string;
  companyCode: string;
  invoiceType: 'PUR' | 'SAL' | 'DP' | 'INVME';
  sourceSystem: 'IDSYS' | 'BASSNET';
  vendorCode: string;
  invoiceDate: string;
  dueDate: string;
  currencyCode: string;
  fxRateLocal: string;
  sourceDocIds: string[];
  lines: Array<{
    materialCode?: string;
    glAccountCode?: string;
    qty: string;
    unitPriceDoc: string;
    taxCode?: string;
    whtObjectCode?: string;
    costCenterCode?: string;
    projectDetailId?: string;
  }>;
  simulateOnly?: boolean;
}

export interface WbnetTicketUploadPayload {
  ticketNo: string;
  doNo: string;
  vehicleNo: string;
  grossWeightKg: string;
  tareWeightKg: string;
  netWeightKg: string;
  weighedAt: string;
  terminalId: string;
}
```

### Mock Implementation

#### Mock Server Configuration

```typescript
// filepath: mocks/stub.ts
export const phase4Mocks = [
  { endPoint: '/api/v1/supply-chain/invoicing', method: 'POST', json: 'invoice-simulate.json' },
  { endPoint: '/api/v1/supply-chain/sales/do-memo/calc', method: 'POST', json: 'do-memo-penalty.json' },
  { endPoint: '/api/webhooks/wbnet/tickets', method: 'POST', json: 'wbnet-ticket-ack.json' },
];
```

#### Mock Response

```json
// filepath: mocks/responses/do-memo-penalty.json
{
  "status": "SUCCESS",
  "data": {
    "outstandingQty": "250.0000",
    "penaltyDays": 5,
    "penaltyRate": "15000.0000",
    "surplus": "500000.0000",
    "discount": "250000.0000",
    "totalPenalty": "19000000.0000"
  }
}
```

### State Management Flow

```mermaid
sequenceDiagram
    participant U as AP Accountant
    participant W as UnifiedInvoiceWizard
    participant API as Invoice API
    participant INV as invoiceService
    participant TAX as Tax Service
    participant GL as journalPostingService
    participant DB as Prisma DB

    U->>W: Select GRs + Tax -> Click Simulate
    W->>API: POST /api/v1/supply-chain/invoicing (simulateOnly: true)
    API->>INV: Validate KPP, Period, GR balances, FX
    INV->>TAX: Calculate PMK 131/2024 VAT + PPh
    API-->>W: Return preview JournalLines + Tax breakdown
    U->>W: Confirm & Post
    W->>API: POST /api/v1/supply-chain/invoicing (simulateOnly: false)
    API->>DB: Single transaction: Invoice + TaxInvoice + JournalEntry
    API-->>W: 201 Created { invoiceNo, journalDocNo }
```

### Custom Hook Implementation

```typescript
import { useMemo } from 'react';
import Decimal from 'decimal.js';

export function useDoMemoPenalty(
  outstandingQty: string,
  penaltyDays: number,
  penaltyRate: string,
  surplus: string,
  discount: string
) {
  return useMemo(() => {
    const qty = new Decimal(outstandingQty || '0');
    const days = new Decimal(Math.max(0, penaltyDays || 0));
    const rate = new Decimal(penaltyRate || '0');
    const plus = new Decimal(surplus || '0');
    const minus = new Decimal(discount || '0');

    const total = qty.times(days).times(rate).plus(plus).minus(minus);
    return Decimal.max(0, total).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
  }, [outstandingQty, penaltyDays, penaltyRate, surplus, discount]);
}
```

## Testing Requirements

### Integration Tests (Target: 80% Coverage)

1. Core Functionality Tests

```typescript
describe('Supply Chain End-to-End Posting', () => {
  it('should enforce budget check on PR/PO and auto-create AssetRegister on Project final approval', async () => {
    // Verify over-budget rejection and post-approval hook execution
  });

  it('should block inventory GI during active FreezeStock window and block negative stock without ASM role', async () => {
    // Expect 409 Conflict with FreezeStock versionNo / shortfall detail
  });

  it('should enforce PAY-CREATOR != PAY-CHECKER on Voucher approval and settle Clearing on Payment', async () => {
    // Verify self-approval rejected with 403
  });
});
```

2. Responsive Tests

```typescript
describe('WBS Tree & Invoice Wizard Responsive', () => {
  it('should collapse 4-tab Invoice Wizard steps cleanly on tablet viewports', async () => {
    // Verify step navigation and totals visibility
  });
});
```

3. Edge Cases

```typescript
describe('WBNET & Invoicing Edge Cases', () => {
  it('should reject WBNET ticket upload missing valid HMAC signature with 401', async () => {
    // Verify unauthenticated request blocked
  });

  it('should reverse Invoice, TaxInvoice, and JournalEntry atomically on ReverseInvoice', async () => {
    // Verify zero orphaned tax or journal records
  });
});
```

### Performance Tests

1. Event Performance

```typescript
describe('Inventory & Invoice Performance', () => {
  it('should simulate a 150-line AP Invoice with VAT/WHT in under 500ms', async () => {
    // Benchmark simulateOnly endpoint
  });
});
```

2. Resource Management

```typescript
describe('Bank Export Cleanup', () => {
  it('should release ExcelJS workbook buffers cleanly after generating 20 PPV templates', async () => {
    // Verify stable heap across batch exports
  });
});
```

### Test Environment Setup

```typescript
beforeEach(() => {
  // Seed _MVT (50+ types), FreezeStock, LimitPrice, Project_Master, ValuationClass GLSet, Vendor, Material
});
```

### Accessibility Tests

```typescript
describe('WBS Tree & Invoice Accessibility', () => {
  it('should support ARIA treegrid keyboard expand/collapse in ProjectWbsTree', async () => {
    // Verify ArrowRight/ArrowLeft/ArrowDown navigation
  });
});
```
