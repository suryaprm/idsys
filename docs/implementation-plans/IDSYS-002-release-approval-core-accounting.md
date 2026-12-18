# IDSYS-002 Release/Approval Engine & Core Accounting - Implementation Planning

## User Story

As a finance controller, accountant, or approver, I want a unified multi-channel Release/Approval workflow and a normalized, multi-currency Core Accounting suite (Journals, Ledger Inquiry, Clearing, Offset, Cash/Bank, Forex/Unrealized FX, Dunning, Trial Balance, and BS/PL formula statements), so that every financial posting is balanced, period-locked, auditable, and reconciled with exact `Decimal` precision.

## Pre-conditions

- `IDSYS-001` completed (Auth, 4-layer RBAC, `ClosingModul`, `GLSet`, `BSPLSet`, `RunningNumber`, CoA, Currency/Rates, Vendor, Material).
- MS Graph App Registration (`@azure/identity` Client Credentials), SMTP fallback config, and LINE Bot endpoint configured via environment variables.
- Redis + BullMQ workers operational for notifications, Auto-Resend, Trial Balance rebuild, Auto-Clearing, Unrealized FX (`FEU`), and PNC batch cockpit.

## Design

### Visual Layout

- **Approval Inbox & Matrix (`/approvals/*`)**:
  - **Inbox (`RLS`)**: Split-pane master-detail view — pending approval cards grouped by Document Type (`PO`, `SO`, `PR`, `AFCE`, `PRJ`, `Agency`, `SHP`, etc.) with USD threshold badge and Revision counter (left), document summary + line items + approval timeline + Approve/Reject with mandatory rejection comment (right).
  - **Matrix Config (`MD39`)**: Filterable by `Coy`, `Doc`, `Purchasing_Org`, `Material_Group`, `Project` (`AR_Group`/`BA`/`Cost_Category`), switching cleanly between `HIERARCHY` (ordered Level 1..N + USD threshold + `Release_Group`) and flat `AND`/`OR` rules.
  - **Email Approval Landing (`/approvals/action?token=<jwt>`)**: Clean signed-JWT confirmation screen replacing insecure legacy `mailto:`/MD5 `MailApproval.aspx` and TripleDES `MRelease.aspx`.
- **Core Accounting Workspace (`/accounting/*`)**:
  - **Manual & Recurring Journals (`ACC07`, `ACC08`)**: Header bar (Company, Posting Date, Period incl. Period 13+, Doc Type, Currency, Auto-fetched FX Rate) + Editable multi-line ledger grid supporting Normal GL, Vendor Special GL, Asset, and Material lines + Sticky live Debit/Credit/Balance footer bar (`Diff = 0.00` indicator) + Excel upload & Mass Reversal modal.
  - **GL Inquiry (`ACC13`) & Cash/Bank Book (`ACC981`)**: High-density TanStack Table with drill-down drawer to source Voucher/Invoice/Material Doc and running balance column.
  - **Open-Item Clearing (`ACC18`) & Vendor Offset**: Dual-pane selectable open-item matcher showing live Total Selected Debit vs Credit, Realized FX Gain/Loss preview (`GL_Forex_RGAIN`/`RLOSS`), Charge-of-Difference write-off GL, and async `Auto1` batch trigger.
  - **Forex Deals & Unrealized FX (`ACC20`)**: Tabbed FX Fixture Note (`FE`) + Month-End Unrealized FX (`FEU`) simulator showing open foreign items, `RateType.Closing`, local adjustment preview, and `IsReversedNextMonth` Day-1 auto-reversal toggle.
  - **Trial Balance & Financial Statements (`/accounting/tb`, `/accounting/bspl`)**: Unified TB screen (consolidating legacy `TB2`, `TrialBalance`, `AdvancedTB`) and unified Formula BS/PL & Vessel P&L screen (consolidating 8 legacy BSPL variants) with Period 13+ toggle, drill-down to GL lines, and Excel/PDF export.
  - **Dunning Letters (`ACC22`/`MD73`)**: Overdue AR selector + Excel import + EN/ID template selector + e-signature preview + batch PDF/email dispatch.
  - **Period-End Batch Cockpit (`PNC` — `ACC14`/`ACC19`)**: Unified simulate-vs-post launcher for `RCR`, `PFEU`, and Phase 5 costing/asset hooks, with embedded SSE live progress tracker.

### Color and Typography

- **Background Colors**:
  - Primary: `bg-white dark:bg-slate-950`
  - Balanced Footer Bar: `bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800`
  - Unbalanced Warning Bar: `bg-rose-50 border-rose-200 dark:bg-rose-950/40 dark:border-rose-800`
- **Typography**:
  - Monetary Cells & Totals: `font-mono text-sm tabular-nums text-right`
  - Debit Values: `text-slate-900 dark:text-slate-100`
  - Credit / Negative Values: `text-rose-700 dark:text-rose-400`
  - Document Numbers (`MC{Coy}{yy}{seq}`, `CLR`, `FEU`): `font-mono font-semibold text-blue-700 dark:text-blue-400`

### Interaction Patterns

- **Journal Grid Keyboard Entry**: Tab/Enter cell progression, debounced GL/CostCenter/IO/Vendor lookup comboboxes, auto-fill default Cost Center & Functional Area on GL selection, real-time `Decimal` balance check.
- **Simulate Before Post**: All batch finance processes (Unrealized FX `FEU`, Recurring `RCR`, TB rebuild, Clearing) offer explicit `Simulate` preview table before `Post` commits journals.
- **Reversal Guard**: Attempting to reverse a journal line that is already cleared in `Clearing` immediately blocks with links to the clearing document(s) that must be reversed first.

### Measurements and Spacing

- **Container**: `max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8`
- **Journal Line Grid**: Full-width horizontal container with sticky first (Line # / GL) and last (Debit / Credit / Action) columns, `h-10` row height.
- **Sticky Action Bar**: `sticky bottom-0 z-20 border-t px-6 py-3 backdrop-blur` displaying live totals, Simulate, Save Draft, and Post buttons.

### Responsive Behavior

- **Desktop (`lg: 1024px+`)**: Split-pane Approval Inbox (35%/65%), full multi-column Journal Grid and Clearing matcher.
- **Tablet (`md: 768px - 1023px`)**: Collapsible left pane on Approval Inbox, scrollable financial grids with pinned GL/Amount columns.
- **Mobile (`sm: < 768px`)**: Stacked card view optimized for executive Approve/Reject actions in Approval Inbox and read-only KPI/TB/BSPL review.

## Technical Requirements

### Table and Fields

All tables carry standard audit/soft-delete columns. Posted financial journals are immutable (reversals only).

**Release / Approval Tables**
- `ReleaseGroup` (`Release_Group*`): `id`, `companyCode`, `code`, `name`, `members` (userIds)
- `ReleaseMatrix` (`Release_Matrix*`): `id`, `companyCode`, `docType` (`CO | PO | POS | SPO | SO | SON | SSO | DO | STO | AFCE | PR | PRJ | RSV | SHP | AGENCY`), `purchasingOrg`, `materialGroup`, `arGroup`, `businessArea`, `costCategory`, `approvalType` (`HIERARCHY | AND | OR`), `levels` (`levelNo`, `releaseGroupId`, `minUsdAmount: Decimal(22,4)`, `approverUserIds`)
- `ReleaseDoc` (`Release_Doc*`): `id`, `companyCode`, `docType`, `docId`, `docNo`, `revision` (`Int`), `isActive` (`Boolean`), `status` (`HOLD | APPROVED | REJECTED`), `usdAmount` (`Decimal(22,4)`), `steps` (`levelNo`, `approverId`, `decision`, `comment`, `decidedAt`, `channel: WEB | EMAIL_JWT | LINE`)
- `ReleaseMailStatus` (`Release_Mail_Status`): `id`, `releaseDocId`, `recipientEmail`, `tokenJti`, `expiresAt`, `sentAt`, `resendCount`, `status`

**Existing SQL Server `Journal` Table Compatibility (No Breaking Split)**
- Keep flat legacy `Journal` table (`Uniq BIGINT IDENTITY`, `Coy`, `Doc`, `Doc_No`, `Create_By`/`Create_Date`, `Edit_By`/`Edit_Date`, `Deleted`, `Active`, `Reversed`) intact for Strangler-Fig coexistence with WebForms/Crystal Reports.
- Enforce Debit=Credit, multi-currency `decimal.js` rounding (`Global.DecimalPlace = 4`), `ClosingModul`, and explicit `USJ`/non-`USJ` dimension rules (`GL_Account_Vendor` / `Vendor_Type_Special_Accounts`) centrally in `JournalService` inside a SQL Server transaction (`mssql` / Prisma).
- Preserve all active `ACC/*` `TCodes` menus including `ACC/CustSupp*`, `ACC01`/`ACC9999`, `ACC1001`–`1006` backed by shared modular components.
- `JournalLine` (Detail — strictly balanced `SUM(debitLocal) === SUM(creditLocal)`): `id`, `journalEntryId`, `lineNo`, `glAccountCode`, `businessArea`, `plantCode`, `costCenterCode`, `functionalAreaCode`, `internalOrderCode`, `vendorCode`, `specialGlCode`, `assetId`, `materialCode`, `debitDoc` (`Decimal(22,4)`), `creditDoc` (`Decimal(22,4)`), `debitLocal` (`Decimal(22,4)`), `creditLocal` (`Decimal(22,4)`), `debitGroup` (`Decimal(22,4)`), `creditGroup` (`Decimal(22,4)`), `clearingId` (`String?`), `isCleared` (`Boolean`), `dueDate`, `lineText`
- `RecurringSchedule` (`Recurring_List`): `id`, `companyCode`, `templateName`, `startDate`, `endDate`, `frequency` (`MONTHLY`), `nextRunDate`, `linesJson` (validated schema), `isActive`
- `GlAccountBalance` (`GL_Account_Balance`): `companyCode`, `fiscalYear`, `fiscalPeriod`, `glAccountCode`, `businessArea`, `openingBalance`, `debitTotal`, `creditTotal`, `closingBalance` (all `Decimal(22,4)`)
- `Clearing` (`Clearing` + `Clearing_Detail`): `id`, `companyCode`, `docNo`, `clearingDate`, `currencyCode`, `journalEntryId`, `realizedFxGainLoss` (`Decimal(22,4)`), `writeOffAmount` (`Decimal(22,4)`), `writeOffGlCode`, `items` (`journalLineId`, `clearedAmountDoc`, `clearedAmountLocal`)
- `JournalOffset` (`Journal_Offset`): `id`, `companyCode`, `docNo`, `vendorCode`, `offsetDate`, `journalEntryId`
- `ForeignExchangeDeal` (`Foreign_Exchange`): `id`, `companyCode`, `docNo`, `bankCode`, `dealDate`, `valueDate`, `fromCurrency`, `toCurrency`, `amount` (`Decimal(22,4)`), `dealRate` (`Decimal(18,8)`), `journalEntryId`
- `UnrealizedFxRun` (`FEU`): `id`, `companyCode`, `fiscalYear`, `fiscalPeriod`, `closingRateDate`, `isReversedNextMonth`, `journalEntryId`, `reversalEntryId`
- `DunningLetter` (`Dunning_Letter*`): `id`, `companyCode`, `letterNo`, `vendorCode`, `language` (`EN | ID`), `dunningLevel`, `overdueTotal` (`Decimal(22,4)`), `signatureId`, `pdfArtifactKey`, `sentAt`

### Component Structure

```text
src/
├── app/(dashboard)/
│   ├── approvals/
│   │   ├── inbox/page.tsx                     # RLS Approval Inbox
│   │   ├── matrix/page.tsx                    # MD39 Release Matrix & Groups
│   │   └── action/page.tsx                    # Signed-JWT Email Approval confirmation
│   └── accounting/
│       ├── journals/page.tsx                  # ACC07 Manual Journal + Mass Reversal
│       ├── recurring/page.tsx                 # ACC08 Recurring Journals
│       ├── ledger/page.tsx                    # ACC13 Inquiry Ledger
│       ├── payment-receipt/page.tsx           # ACC11 Direct P/R Journals
│       ├── cash-bank/page.tsx                 # ACC981 Cash/Bank Daily Recon
│       ├── clearing/page.tsx                  # ACC18 Open-Item Clearing + Auto1
│       ├── offset/page.tsx                    # Vendor Offset (OFF)
│       ├── forex/page.tsx                     # ACC20 FX Deals & Unrealized FX (FEU)
│       ├── dunning/page.tsx                   # ACC22/MD73 Overdue AR Dunning
│       ├── tb/page.tsx                        # Unified Trial Balance (TB2/ACC01/ACC9999)
│       ├── bspl/page.tsx                      # Unified Management BS/PL & Vessel P&L
│       └── pnc/page.tsx                       # ACC14/ACC19 Period-End Batch Cockpit
├── features/
│   ├── approvals/
│   │   ├── ApprovalInbox.tsx
│   │   ├── ReleaseMatrixBuilder.tsx
│   │   ├── releaseEngineService.ts            # Matrix eval, USD FX conversion, post-approval hooks
│   │   ├── approvalTokenService.ts            # Short-lived signed JWT (replacing TripleDES/MD5)
│   │   └── notificationDispatcher.ts          # BullMQ -> MS Graph SDK, SMTP, LINE Bot
│   └── accounting/
│       ├── journalPostingService.ts           # Core Posting Engine (validation, multi-ccy, period lock, USJ explicit rules)
│       ├── JournalEditorGrid.tsx              # Editable balanced line grid
│       ├── ClearingMatcher.tsx                # Open-item partial/full match + FX gain/loss
│       ├── ForexRevaluationPanel.tsx          # FE deals + FEU simulator/poster
│       ├── trialBalanceService.ts             # TB rebuild + Period 13+ + Jan P&L -> RE rollover
│       ├── bsplFormulaEngine.ts               # Safe AST formula evaluator (replacing NCalc) + Vessel SPI/%800 splits
│       ├── DunningManager.tsx                 # EN/ID Dunning Excel import + PDF/email
│       └── useJournalBalance.ts               # Live Decimal debit/credit calculator hook
└── workers/
    ├── accountingWorker.ts                    # BullMQ: TB rebuild, Auto-Clearing, FEU, RCR
    └── notificationWorker.ts                  # BullMQ: MS Graph, SMTP, LINE Bot, Auto-Resend
```

### Required Components

- `releaseEngineService` & `approvalTokenService` (Signed JWT + USD FX threshold + post-approval hook registry) ⬜
- `ApprovalInbox` & `ReleaseMatrixBuilder` ⬜
- `notificationWorker` (`@microsoft/microsoft-graph-client`, Nodemailer, LINE Bot, Auto-Resend cron) ⬜
- `journalPostingService` (Normalized `JournalEntry`/`JournalLine`, Debit=Credit, Period 13+, explicit company rules) ⬜
- `JournalEditorGrid` & `RecurringJournalManager` ⬜
- `ClearingMatcher` & `VendorOffsetManager` ⬜
- `ForexRevaluationPanel` (`FE` deals + `FEU` month-end + Day-1 auto-reversal) ⬜
- `trialBalanceService` & `bsplFormulaEngine` (Safe AST evaluator replacing `NCalc`, Vessel `BA='SPI'` & `%800` splits) ⬜
- `DunningManager` (EN/ID FastReport/PDF + e-sign + email) ⬜
- `PncBatchCockpit` (Simulate vs Post launcher + SSE progress) ⬜

### State Management Requirements

```typescript
interface JournalFormState {
  // UI States
  isLoading: boolean;
  isSimulating: boolean;
  isPosting: boolean;

  // Header & Lines (all monetary inputs stored as decimal strings)
  header: {
    companyCode: string;
    docType: string;
    postingDate: string;
    fiscalPeriod: number;
    currencyCode: string;
    fxRateLocal: string;
    referenceNo: string;
    description: string;
  };
  lines: JournalLineDraft[];

  // Derived Totals (computed via Decimal.js)
  totalDebitDoc: string;
  totalCreditDoc: string;
  totalDebitLocal: string;
  totalCreditLocal: string;
  isBalanced: boolean;
  errors: Record<string, string[]>;
}
```

## Acceptance Criteria

### Layout & Content

1. Unified Financial Statements
   - Consolidates legacy `TB2`, `TrialBalance`, and `AdvancedTB` into a single `/accounting/tb` workspace.
   - Consolidates 8 legacy `BSPLReport` variants into `/accounting/bspl` with report template switcher (Standard BS/PL, Vessel P&L with `BA='SPI'` & `%800` splits).
2. Approval Inbox UX
   - Displays USD-converted threshold amount, current approval level, revision history, and full document preview without leaving the inbox.

### Functionality

1. Unified Release / Approval Engine
   - [ ] Evaluates `HIERARCHY` (sequential `Level_No` 1..N with daily FX USD threshold conversion) and `AND`/`OR` rules per `Coy`, `Doc`, `Purchasing_Org`, `Material_Group`, or `Project`.
   - [ ] Editing a document under approval deactivates prior `ReleaseDoc` (`isActive = false`), increments `revision`, and resets workflow to `HOLD`.
   - [ ] Supports post-final-approval domain hooks (Project budget copy + `Auto_Tolerance` + Reservation/Service PR creation, `Reservation_Detail` update, `SaveAgencyConfirm`).
   - [ ] Email approval uses short-lived single-use signed JWTs (`jti` replay protection); MS Graph mail uses `@microsoft/microsoft-graph-client` REST SDK (zero PowerShell `.ps1` spawning).
   - [ ] BullMQ Auto-Resend cron reminds pending approvers and sends LINE Bot notifications.

2. Core Posting Engine & Journals
   - [ ] Enforces strict `SUM(debit) === SUM(credit)` in Doc, Local, and Group currencies using `Decimal(22,4)`.
   - [ ] Validates BA/Plant/CostCenter/IO/GL account blocks, Period closing (`ClosingModul`/`ExcClosingModul`), and explicit company posting rules (e.g., `USJ` vs non-`USJ` dimension rules moved out of DAL into service).
   - [ ] Supports Period 13+ adjustments, Excel journal upload, `DebitNote` PDF, and Mass Reversal (`MC{Coy}{yy}{seq}`) blocked automatically if any line is cleared in `Clearing`.
   - [ ] Recurring journals (`ACC08`) execute via PNC (`Doc='RCR'`) with simulate preview.

3. Cash/Bank, Clearing, Offset, Forex & Dunning
   - [ ] Cash/Bank daily recon filters bank prefixes (`1000/1001/1003/2021/2037`) with exact opening/movement/closing reconciliation.
   - [ ] Open-item Clearing (`Doc='CLR'`) supports partial/full match, Charge-of-Difference write-off, automatic realized FX gain/loss (`GL_Forex_RGAIN`/`RLOSS`), rounding, and async BullMQ `Auto1`.
   - [ ] Vendor Offset (`Doc='OFF'`) matches AR/AP open balances cleanly.
   - [ ] Forex Deals (`Doc='FE'`) generate Fixture Note PDF; Unrealized FX (`Doc='FEU'`) revalues open foreign items at `RateType.Closing`, posts zero-doc-currency local adjustments to `GL_Forex_{Def}GAIN/LOSS`, and auto-reverses on Day 1 of next month when `IsReversedNextMonth=true`.
   - [ ] Dunning Letters support Excel import, digital signature overlay, and 4 consolidated EN/ID PDF layouts.

4. Trial Balance & BS/PL Formula Engine
   - [ ] `trialBalanceService` rebuilds `GlAccountBalance` with Period 13+ support and January P&L reset (`GL >= 40000000` & `Include_RE='Y'` rollover into `GLSettingCode.RE`).
   - [ ] `bsplFormulaEngine` safely evaluates arithmetic/range formulas using a custom parser (no `eval()`), replicating `BSPLSet` and `BSPLSet_Vessel` (`BA='SPI'`, voyage/time-charter `%800` splits) to zero-cent accuracy.

### Navigation Rules

- Approving/rejecting via signed email link displays confirmation status immediately without requiring full ERP navigation, while logging actor IP and `jti`.
- Clicking any GL balance in TB or BS/PL drills directly into `/accounting/ledger` pre-filtered by `companyCode`, `glAccountCode`, `businessArea`, and period range.

### Error Handling

- Expired or replayed email approval JWT returns clear status (`Token expired` or `Already processed`) with link to Web Inbox.
- Unbalanced journal, closed period, missing `GLSet` mapping, or missing `RateType.Closing` returns structured field/line-level error codes without partial DB writes.

## Modified Files

```text
application/
├── prisma/schema.prisma ⬜
├── src/app/(dashboard)/approvals/**/page.tsx ⬜
├── src/app/(dashboard)/accounting/**/page.tsx ⬜
├── src/app/api/v1/approvals/**/route.ts ⬜
├── src/app/api/v1/accounting/**/route.ts ⬜
├── src/app/api/webhooks/mail-approval/route.ts ⬜
├── src/features/approvals/* ⬜
├── src/features/accounting/* ⬜
├── src/lib/{mail-graph,line-bot}.ts ⬜
└── src/workers/{accountingWorker,notificationWorker}.ts ⬜
```

## Status

🟩 COMPLETED

1. Setup & Configuration
   - [x] Extend Prisma schema for Release Engine & normalized Accounting tables (`JournalEntry`, `JournalLine`, `GlAccountBalance`, `Clearing`, `Forex`, `Dunning`)
   - [x] Wire signed-JWT email approval webhook (`/api/webhooks/mail-approval`) and BullMQ worker scaffold

2. Layout Implementation
   - [x] Build Approval Inbox (`/approvals/inbox`) and Release Matrix (`/approvals/matrix`) UIs
   - [x] Build Accounting UIs (`/accounting/journals`, `/accounting/tb`, `/accounting/bspl`, `/accounting/pnc`)

3. Feature Implementation
   - [x] Implement `releaseEngineService` (Hierarchy/AND/OR, USD FX threshold, revision invalidation, signed-JWT replay protection, post-approval hooks)
   - [x] Implement `journalPostingService` (multi-currency Decimal balance, period locks, explicit USJ rules, clearing reversal guard)
   - [x] Implement `trialBalanceService` (Period 13+, Jan RE rollover) and safe AST `bsplFormulaEngine` (zero `eval()`)

4. Testing
   - [x] Unit tests for `Decimal` balance enforcement, USJ dimension rules, BS/PL AST parser injection block, and signed-JWT Release Matrix evaluation

## Dependencies

- `IDSYS-001` (Auth, 4-layer RBAC, `ClosingModul`, `GLSet`, `BSPLSet`, `RunningNumber`, CoA, Currency/Rates)
- `IDSYS-000` Golden Parity Fixtures for TB, BS/PL, and Unrealized FX

## Related Stories

- `IDSYS-001` (Platform Foundation & Master Data)
- `IDSYS-003` (Phase 3 — Tax/WHT posts to `journalPostingService` & reconciles against `JournalLine`)
- `IDSYS-004` (Phase 4 — Supply Chain documents trigger `releaseEngineService` & `journalPostingService`)
- `IDSYS-005` (Phase 5 — Costing & Asset Depreciation run inside `PNC` Cockpit & post via `journalPostingService`)

## Notes

### Technical Considerations

1. **Zero `eval()` in BS/PL Formulas:** Replace legacy `NCalc` with a deterministic recursive-descent math parser supporting only `+`, `-`, `*`, `/`, parentheses, and line references (`L001..L999`) operating on `Decimal` values.
2. **Idempotent Posting:** Require an `idempotencyKey` on journal posting and batch execution endpoints to prevent duplicate postings on network retries.
3. **Immutable Audit Trail:** Reversing a posted `JournalEntry` creates a linked offsetting `JournalEntry` (`reversalEntryId`) and sets `status = REVERSED`; original lines are never deleted or edited (except explicitly audited metadata updates gated by the `UPV` role).
4. **Notification Resilience:** All MS Graph, SMTP, and LINE Bot calls run asynchronously in `notificationWorker` with exponential backoff and dead-letter logging into `Email_Logs` so slow mail APIs never block approvals.
5. **Constrained Transaction Scope:** Keep `Clearing` and `JournalEntry` DB transactions focused strictly on DB reads/writes; generate PDFs and dispatch emails outside the SQL transaction.

### Business Requirements

- Retain exact January P&L rollover logic (`GL >= 40000000` & `Include_RE='Y'` -> `GLSettingCode.RE`) and Period 13+ audit adjustment reporting.
- Preserve `BSPLSet_Vessel` chartering/voyage splits (`BA='SPI'` and `%800` account handling).
- Enforce `IsReversedNextMonth` Day-1 reversal for month-end Unrealized FX (`FEU`) so next month's P&L is never overstated.

### API Integration

#### Type Definitions

```typescript
export interface CreateJournalEntryInput {
  idempotencyKey: string;
  companyCode: string;
  docType: string;
  postingDate: string;
  fiscalPeriod: number;
  currencyCode: string;
  fxRateLocal?: string;
  referenceNo?: string;
  description: string;
  lines: Array<{
    glAccountCode: string;
    businessArea?: string;
    plantCode?: string;
    costCenterCode?: string;
    functionalAreaCode?: string;
    internalOrderCode?: string;
    vendorCode?: string;
    specialGlCode?: string;
    debitDoc: string;
    creditDoc: string;
    dueDate?: string;
    lineText?: string;
  }>;
}

export interface ApprovalDecisionInput {
  releaseDocId: string;
  decision: 'APPROVED' | 'REJECTED';
  comment?: string; // Required when REJECTED
}

export interface ClearingSimulationResult {
  matchedCount: number;
  totalDebitLocal: string;
  totalCreditLocal: string;
  realizedFxGainLoss: string;
  roundingDiff: string;
  previewLines: Array<{ glAccountCode: string; debitLocal: string; creditLocal: string; label: string }>;
}
```

### Mock Implementation

#### Mock Server Configuration

```typescript
// filepath: mocks/stub.ts
export const phase2Mocks = [
  { endPoint: '/api/v1/approvals/inbox', method: 'GET', json: 'approvals-inbox.json' },
  { endPoint: '/api/v1/accounting/journals', method: 'POST', json: 'journal-post-success.json' },
  { endPoint: '/api/v1/accounting/clearing/simulate', method: 'POST', json: 'clearing-sim.json' },
];
```

#### Mock Response

```json
// filepath: mocks/responses/clearing-sim.json
{
  "status": "SUCCESS",
  "data": {
    "matchedCount": 2,
    "totalDebitLocal": "158500000.0000",
    "totalCreditLocal": "157000000.0000",
    "realizedFxGainLoss": "1500000.0000",
    "roundingDiff": "0.0000",
    "previewLines": [
      { "glAccountCode": "21100100", "debitLocal": "158500000.0000", "creditLocal": "0.0000", "label": "AP Clearing" },
      { "glAccountCode": "10010100", "debitLocal": "0.0000", "creditLocal": "157000000.0000", "label": "Bank Settlement" },
      { "glAccountCode": "71100200", "debitLocal": "0.0000", "creditLocal": "1500000.0000", "label": "Realized FX Gain" }
    ]
  }
}
```

### State Management Flow

```mermaid
sequenceDiagram
    participant U as Approver
    participant UI as Approval Inbox / Email Link
    participant API as Release API
    participant RE as releaseEngineService
    participant DB as Prisma DB
    participant MQ as notificationWorker

    U->>UI: Click Approve (Web or Signed JWT Email)
    UI->>API: POST /api/v1/approvals/decision
    API->>RE: Verify RBAC / JWT jti + active revision
    RE->>DB: Record step decision (transaction)
    alt Final Level Reached
        RE->>DB: Mark ReleaseDoc APPROVED + run post-approval hook
        RE->>MQ: Queue requester notification (MS Graph + LINE)
    else Next Hierarchy Level Exists
        RE->>MQ: Queue next-level approver email (signed JWT) + LINE
    end
    API-->>UI: 200 OK { status, nextLevel }
```

### Custom Hook Implementation

```typescript
import { useMemo } from 'react';
import Decimal from 'decimal.js';

export interface JournalLineAmount {
  debitDoc: string;
  creditDoc: string;
}

export function useJournalBalance(lines: JournalLineAmount[], fxRateLocal: string) {
  return useMemo(() => {
    const rate = new Decimal(fxRateLocal || '1');
    let debitDoc = new Decimal(0);
    let creditDoc = new Decimal(0);

    for (const line of lines) {
      debitDoc = debitDoc.plus(new Decimal(line.debitDoc || '0'));
      creditDoc = creditDoc.plus(new Decimal(line.creditDoc || '0'));
    }

    const diffDoc = debitDoc.minus(creditDoc);
    const debitLocal = debitDoc.times(rate).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    const creditLocal = creditDoc.times(rate).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);

    return {
      debitDoc: debitDoc.toFixed(4),
      creditDoc: creditDoc.toFixed(4),
      diffDoc: diffDoc.toFixed(4),
      debitLocal: debitLocal.toFixed(4),
      creditLocal: creditLocal.toFixed(4),
      isBalanced: diffDoc.isZero() && debitDoc.greaterThan(0),
    };
  }, [lines, fxRateLocal]);
}
```

## Testing Requirements

### Integration Tests (Target: 80% Coverage)

1. Core Functionality Tests

```typescript
describe('Core Accounting & Release Engine', () => {
  it('should reject unbalanced JournalEntry posting with 422', async () => {
    // Submit Debit != Credit and assert DB rollback
  });

  it('should block journal reversal when any line is already cleared in Clearing', async () => {
    // Expect 409 Conflict referencing active Clearing docNo
  });

  it('should compute Unrealized FX FEU at Closing rate and create Day-1 next-month reversal', async () => {
    // Assert zero doc-currency line and exact local FX adjustment + reversal entry
  });

  it('should invalidate prior ReleaseDoc and increment revision when source doc is edited', async () => {
    // Assert old JWT approval token rejected after revision increment
  });
});
```

2. Responsive Tests

```typescript
describe('Approval Inbox & Journal Grid Responsive', () => {
  it('should switch Approval Inbox to single-column cards on mobile viewports', async () => {
    // Verify mobile approve/reject workflow
  });
});
```

3. Edge Cases

```typescript
describe('TB Rollover & Formula Engine Edge Cases', () => {
  it('should roll prior-year P&L accounts (GL >= 40000000, Include_RE=Y) into Retained Earnings in Period 1', async () => {
    // Verify exact RE balance parity
  });

  it('should reject malicious non-math syntax in BSPLSet formulas', async () => {
    // Ensure custom AST parser blocks arbitrary expressions
  });
});
```

### Performance Tests

1. Event Performance

```typescript
describe('Journal Grid & TB Performance', () => {
  it('should recalculate Decimal totals for 200 journal lines in under 10ms', async () => {
    // Benchmark useJournalBalance hook
  });
});
```

2. Resource Management

```typescript
describe('Worker Memory & Lock Cleanup', () => {
  it('should release BullMQ company lock when TB rebuild job fails mid-run', async () => {
    // Verify subsequent retry succeeds cleanly
  });
});
```

### Test Environment Setup

```typescript
beforeEach(() => {
  // Seed CoA, GLSet, ClosingModul open window, CurrencyRate (Daily & Closing), ReleaseMatrix
});
```

### Accessibility Tests

```typescript
describe('Accounting Accessibility', () => {
  it('should announce Debit/Credit imbalance status via role="status" live region', async () => {
    // Verify keyboard navigation and ARIA announcements in JournalEditorGrid
  });
});
```
