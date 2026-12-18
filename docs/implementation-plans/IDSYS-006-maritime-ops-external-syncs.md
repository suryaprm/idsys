# IDSYS-006 Maritime Operations, External Syncs & Legacy Decommission - Implementation Planning

## User Story

As a maritime operations officer (Agency, Chartering, ShipRepair, Crew, Production) or IT integration operator, I want dedicated Next.js modules for Port Agency EDP & *Kwitansi*, Chartering (`SPAL`/Fixture Note/SI), ShipRepair 4-level WBS & Commercial billing, Crew & HRSystem REST sync, Fleet Catalogs, Own Production (`PrdOwn`), and scheduled BullMQ sync workers for BASSnet, SRS, and AutoBlockCustomer, so that all Wilmar shipping and agency operations cut over cleanly and legacy IIS can be safely decommissioned.

## Pre-conditions

- `IDSYS-000` business ADRs finalized: `Production/` (`T_PRD`) vs `PrdOwn/` (`ST_PRD_OWN*`) scope confirmed; ShipRepair SO billing hook clarified; exported production delete-protection trigger logic (`sp_set_session_context` on Agency Port Expenses) reviewed.
- `IDSYS-001` through `IDSYS-005` completed (RBAC roles `AGC-OPR`, `AGC-AR`, `BASS-MASTER`, `BASS-JOURNAL`, `RLS_Com`, `releaseEngineService`, `journalPostingService`, `TaxInvoice` `ACC15`, `ST_SSO`/`ST_SPO`/`ST_Invoice`, `Project_Master`/`Detail`, `Material_Doc`, FastReport/PDF service, MinIO).
- Environment credentials configured (zero hardcoding) for: HRSystem Crew API (`HRSYSTEM_API_URL`, `HRSYSTEM_CLIENT_ID`, `HRSYSTEM_CLIENT_SECRET`), BASSnet read-only DB (`BASSNET_DATABASE_URL`), SRS DB & REST API (`SRS_DATABASE_URL`, `SRS_API_URL`, `SRS_API_TOKEN`).

## Design

### Visual Layout

- **Agency Operations (`/operations/agency`)**:
  - Port-Call Disbursement Account (EDP) lifecycle pipeline stepper: `Quotation -> Waiting Approval -> Confirmed -> Billing -> Final Invoice -> Closed`.
  - Role-scoped tabs (`AGC-OPR` for port call & tariff auto-pricing by LOA/GRT, PNBP, stamp duty, charge VAT; `AGC-AR` for Debit Note vs Final Invoice split, DP voucher tracking, *Kwitansi* — relocating misplaced `Setting/SettlementRule` `AG05` cleanly here — and Faktur Pajak `ACC15` dispatch).
  - Consolidated FastReport/PDF drawer replacing 16 Agency `.rpt` files with subreport previews.
- **Chartering (`/operations/chartering`)**:
  - Tabbed Domestic (`SPAL`) & Export (`FixtureNote`, `Annex` — enforcing Export `PPN Tidak Dipungut` 0%) + Shipping Instructions (`SI` merged PDF generator via `pdf-lib`) + CSV/Excel batch import drawer (`Chartering_Files`) + linked auto-generated `ST_SSO` & `ST_SPO` badges.
- **ShipRepair & Fleet Catalogs (`/operations/ship-repair`, `/master-data/vessels`)**:
  - Modular multi-tab replacement for 4,441-line Repair Estimation form: (1) Vessel & Docking Header, (2) 4-level Work Group/Item/Detail Estimator (auto-generating 4-level WBS in `Project_Master`/`Detail`/`Material`), (3) Release (`APPROVED`), (4) Commercial (`Commersil` margin calculator), (5) PI Commercial (`PICommercial` + consolidated PDF replacing 10 cloned `.rpt` files).
  - Unified Fleet & Shipyard Catalog (`/master-data/vessels`): `Vessel` (`_VESSEL` + `_VESSEL_LOG`), `VesselClass`, `VesselType`, `VesselDockFloatingItem`, `VesselWorkGroup`, `VesselWorkItem`, `VesselWorkDetail`.
- **Crew Management (`/operations/crew`)**:
  - Crew profile workspace (Biodata, Family, Contracts, Manning Agencies, S3/MinIO Attachment viewer replacing `E:/Crew_Attachment/`), Contract Expiry Alert banner (`SendNotif`), and **HRSystem Sync Status** pipeline (`NEW -> HOLD -> SYNC/APPROVED`, `TERMIN`) with manual retry button and payload audit log.
- **Production (`PrdOwn` — `/operations/production`)**:
  - BOM master (`m_BOM*`), Production Order BOM explosion (`GIPRD`/`GRPRD` `Material_Doc`), and CC/Shutdown allocations (`CC_ADJ`). *(Include legacy `T_PRD` only if Phase 0 ADR mandates retaining both.)*
- **External Sync & Automation Hub (`/settings/sync`)**:
  - Unified dashboard for BullMQ scheduled & manual sync jobs: (1) **BASSnet** 7-domain sync (`_Vessel`, Materials, Invoices, Journals — `BASS-MASTER`/`BASS-JOURNAL`), (2) **SRS** FX/BSPL/Journal batch REST sync, (3) **AutoBlockCustomer** cron (`Range_Date_Block_Costumer` across `ST_Invoice/SO/DO/CO`), and (4) **AutoResendEmailRls** — each with SSE progress bar, `Sync_Log` history table, and dead-letter retry.

### Color and Typography

- **Background Colors**:
  - Primary: `bg-white dark:bg-slate-950`
  - Pipeline Completed Stage: `bg-emerald-600 text-white`
  - Pipeline Active Stage: `bg-blue-600 text-white`
  - Crew Contract Expiring (<30d) / Sync Warning: `bg-amber-50 border-amber-200 dark:bg-amber-950/40`
  - Sync Failure / Protected Expense Lock: `bg-rose-50 border-rose-200 dark:bg-rose-950/40`
- **Typography**:
  - Vessel IMO / Voyage No / EDP No / SPAL No / Crew ID: `font-mono text-xs font-semibold`
  - LOA, GRT, Freight Rate, Margin %, Disbursement Totals: `font-mono text-sm tabular-nums text-right`

### Interaction Patterns

- **Agency Delete Protection Guard**: Replaces SQL Server `sp_set_session_context` delete trigger with explicit transactional application + DB policy checks preventing deletion of billed/confirmed Agency Port Expenses while returning clear audit reasons.
- **ShipRepair Margin Live Calculator**: Updating cost estimate or commercial markup recalculates per-WBS-line and total gross margin % instantly using `Decimal` without page postbacks.
- **SI Merged PDF Preview**: Chartering Shipping Instructions merges multiple generated sections/attachments via `pdf-lib` into a single downloadable/viewable PDF stored in MinIO.

### Measurements and Spacing

- **Container**: `max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8`
- **Lifecycle Stepper**: Full-width horizontal step header (`py-3 px-4 rounded-xl border`) above Agency EDP and ShipRepair forms.
- **WBS / Port Expense Grid**: Dense `h-10` editable grid with sticky Group/Item name and Total columns.

### Responsive Behavior

- **Desktop (`lg: 1024px+`)**: Full horizontal lifecycle steppers, side-by-side Agency Quotation vs Billing split, 4-level ShipRepair WBS grid.
- **Tablet (`md: 768px - 1023px`)**: Compact step indicators, scrollable WBS/Expense grids, stacked Crew profile tabs.
- **Mobile (`sm: < 768px`)**: Read-only port-call status, Crew contract expiry list, and Sync Job health monitor.

## Technical Requirements

### Table and Fields

All models include standard audit/soft-delete columns and `Decimal(22,4)` / `Decimal(18,4)` precision.

- **100% Menu Parity & SQL Server Trigger Compliance:**
  - Preserve **both** `Production/` (`T_PRD`, `PRD01`/`MDPRD*`/`ALC001`) and `PrdOwn/` (`PD01`–`PD05`) menu trees per existing `TCodes`.
  - Keep `AG05` (*Kwitansi*) under its existing `TCodes` label mapped cleanly via `src/lib/tcode-routes.ts` to `features/agency/kwitansi`.
  - On `Agency_EDP_Port_Expenses` deletes, execute `EXEC sys.sp_set_session_context @key = N'delete_key', @value = @val` on the **exact same `mssql` connection/transaction** so the existing SQL Server delete-protection trigger succeeds cleanly for authorized deletes and blocks unauthorized deletes.
- **Chartering**: `CharteringContract` (`Chartering*` — `mode: DOMESTIC_SPAL | EXPORT_FIXTURE`, `vatRule: NORMAL | PPN_TIDAK_DIPUNGUT_0`, `linkedSsoId`, `linkedSpoId`), `CharteringShippingInstruction` (`SI`, `mergedPdfKey`), `CharteringImportFile` (`Chartering_Files`).
- **ShipRepair & Fleet**: `Vessel` (`_Vessel` + `_Vessel_Log`), `VesselClass`, `VesselType`, `VesselDockFloatingItem`, `VesselWorkGroup`, `VesselWorkItem`, `VesselWorkDetail`, `ShipRepairProject` (`SHY_Repair_*` — `linkedProjectMasterId`, `status: ESTIMATION | RELEASED | COMMERCIAL | PI_COMMERCIAL`, `marginPercent`, `lines` mapped to 4-level WBS).
- **Crew**: `CrewProfile` (`CREW*` — normalized from 17 `DataCrew.dbml` tables: biodata, family, certificates, contracts, manning agencies), `CrewAttachment` (`Drive_Attachment` -> S3/MinIO `objectKey`), `CrewHrSyncLog` (`status: NEW | HOLD | SYNCED | APPROVED | TERMIN | FAILED`, `idempotencyKey`, `responsePayload`).
- **Production (`PrdOwn`)**: `BillOfMaterial` (`m_BOM*`), `OwnProductionOrder` (`ST_PRD_OWN*`, `giprdDocId`, `grprdDocId`), `ProductionCostAllocation` (`CC_ADJ`).
- **External Syncs**: `SyncLog` (`Sync_Log` — `connector: BASSNET | SRS | HRSYSTEM | AUTO_BLOCK`, `domain`, `recordsProcessed`, `recordsFailed`, `status`, `errorSummary`), `CustomerBlockAudit` (`AutoBlockCustomer` execution log).

### Component Structure

```text
src/
├── app/(dashboard)/
│   ├── operations/
│   │   ├── agency/
│   │   │   ├── edp/page.tsx                   # Port-call EDP lifecycle + Tariffs
│   │   │   └── kwitansi/page.tsx              # AG05 Kwitansi (relocated from Setting/SettlementRule)
│   │   ├── chartering/page.tsx                # Domestic SPAL, Export Fixture/Annex, SI PDF, CSV import
│   │   ├── ship-repair/page.tsx               # Estimation -> Release -> Commercial -> PI Commercial
│   │   ├── crew/page.tsx                      # Crew biodata, contracts, MinIO attachments, HRSystem sync
│   │   └── production/page.tsx                # PrdOwn BOM explosion & CC/Shutdown allocations
│   ├── master-data/vessels/page.tsx           # 7 Fleet & Shipyard catalog tabs
│   └── settings/sync/page.tsx                 # BASSnet, SRS, AutoBlockCustomer, Sync_Log console
├── features/
│   ├── agency/
│   │   ├── agencyEdpService.ts                # LOA/GRT tariff pricing, delete guard, SaveAgencyConfirm, SSO/Invoice/Tax
│   │   ├── AgencyEdpWorkspace.tsx
│   │   └── KwitansiManager.tsx
│   ├── chartering/
│   │   ├── charteringService.ts               # SPAL/Fixture, Export 0% PPN, auto ST_SSO/ST_SPO, SI pdf-lib merge
│   │   └── CharteringWorkspace.tsx
│   ├── ship-repair/
│   │   ├── shipRepairService.ts               # 4-level WBS generator -> Project_Master/Detail/Material + Commercial margin
│   │   └── ShipRepairEstimator.tsx
│   ├── crew/
│   │   ├── hrSystemClient.ts                  # Typed REST client (env creds, idempotency, retry)
│   │   ├── crewService.ts                     # Approval -> HRSystem sync, expiry alerts, MinIO attachments
│   │   └── CrewWorkspace.tsx
│   ├── production/
│   │   ├── prdOwnService.ts                   # BOM explosion -> GIPRD/GRPRD Material_Doc + CC_ADJ
│   │   └── ProductionWorkspace.tsx
│   └── sync/
│       ├── bassnetSyncService.ts              # 7-domain read-only BASSnet DB -> Prisma upsert
│       ├── srsSyncService.ts                  # SRS FX/BSPL/Journal batched REST push
│       ├── autoBlockCustomerService.ts        # Inactive customer check across ST_Invoice/SO/DO/CO
│       └── SyncConsole.tsx
└── workers/
    └── syncWorker.ts                          # BullMQ: BASSnet, SRS, HRSystem Crew, Crew Expiry Notif, AutoBlockCustomer
```

### Required Components

- `agencyEdpService` & `AgencyEdpWorkspace` (LOA/GRT tariff pricing, PNBP/stamp duty/VAT, `AGC-OPR`/`AGC-AR`, delete guard, *Kwitansi* `AG05`, consolidated PDFs) ⬜
- `charteringService` & `CharteringWorkspace` (Domestic `SPAL`, Export `FixtureNote`/`Annex` 0% `PPN Tidak Dipungut`, `SI` `pdf-lib` merge, auto `ST_SSO`/`ST_SPO`, CSV/Excel import) ⬜
- `shipRepairService` & `ShipRepairEstimator` (4-level WBS auto-gen in `Project_Master`/`Detail`/`Material`, Commercial & PI Commercial, Fleet catalogs) ⬜
- `crewService`, `hrSystemClient` (env secrets + idempotency), MinIO attachment viewer, & expiry alert cron ⬜
- `prdOwnService` (BOM explosion -> `GIPRD`/`GRPRD` `Material_Doc` + `CC_ADJ`) ⬜
- `bassnetSyncService` (7 domains), `srsSyncService`, `autoBlockCustomerService`, & `SyncConsole` ⬜

### State Management Requirements

```typescript
interface AgencyEdpState {
  edpId: string | null;
  status: 'QUOTATION' | 'WAITING_APPROVAL' | 'CONFIRMED' | 'BILLING' | 'FINAL_INVOICE' | 'CLOSED';
  companyCode: string;
  vesselId: string;
  loa: string;
  grt: string;
  portCode: string;
  expenses: AgencyExpenseLine[];
  dpAmountIdr: string;
  debitNoteTotalIdr: string;
  finalInvoiceTotalIdr: string;
  isCalculatingTariff: boolean;
  isSubmitting: boolean;
}
```

## Acceptance Criteria

### Layout & Content

1. Untangled Legacy Misplacements
   - Relocates `Kwitansi` (`AG05`) from legacy `Setting/SettlementRule` to `/operations/agency/kwitansi`.
   - Consolidates 16 Agency `.rpt`, 5 Chartering `.rpt`, and 10 cloned ShipRepair `.rpt` files into parameterized FastReport/PDF templates.

### Functionality

1. Agency & Chartering
   - [ ] Agency EDP auto-prices port tariffs by vessel LOA/GRT, computes PNBP/stamp duty/VAT, enforces `AGC-OPR`/`AGC-AR` permissions and port-expense delete protection, triggers `SaveAgencyConfirm` on final Release approval, splits Debit Note vs Final Invoice, tracks DP vouchers, issues *Kwitansi* (`AG05`), and posts `ST_SSO`/`ST_Invoice`/`JournalEntry`/`TaxInvoice` (`ACC15`).
   - [ ] Chartering manages Domestic `SPAL` and Export `FixtureNote`/`Annex` (hardcoding `PPN Tidak Dipungut` 0% for export), generates merged `SI` PDFs (`pdf-lib`), imports CSV/Excel batches (`Chartering_Files`), and auto-generates `ST_SSO` & `ST_SPO`.

2. ShipRepair, Crew & Production
   - [ ] ShipRepair replaces the 4,441-line monolithic form cleanly, auto-generates 4-level WBS in `Project_Master`/`Detail`/`Material`, flows through Release (`APPROVED`) -> Commercial (margin calc) -> PI Commercial, and manages all 7 `Vessel*` catalogs.
   - [ ] Crew manages biodata/family/contracts/manning agencies, stores attachments in MinIO (zero `E:/Crew_Attachment/` disk paths), sends contract-expiry alerts via `notificationWorker`, and syncs to HRSystem REST API on approval (`NEW -> HOLD -> SYNC/APPROVED`, `TERMIN`) using env-configured credentials and idempotency keys.
   - [ ] `PrdOwn` executes BOM explosion posting `GIPRD`/`GRPRD` `Material_Doc` and `CC_ADJ` allocations.

3. External Sync Workers & Legacy Decommission
   - [ ] `bassnetSyncService` syncs all 7 BASSnet domains cleanly on schedule and on-demand with full `Sync_Log` visibility.
   - [ ] `srsSyncService` batches FX, BS/PL, and Journal payloads to SRS REST API with retries and SSE progress.
   - [ ] `autoBlockCustomerService` evaluates inactivity across `ST_Invoice`/`SO`/`DO`/`CO` against `Range_Date_Block_Costumer` via authenticated BullMQ cron (no public `.aspx` trigger URL).
   - [ ] Cutover runbook verified per company (`USDA`, `SJA`, `USJ`, `GNP`) and legacy IIS transitioned to read-only archive before shutdown.

### Navigation Rules

- `AGC-OPR` users cannot access Final Invoice/AR posting tabs (`AGC-AR` gated); `AGC-AR` users see read-only operational tariff inputs once confirmed.
- Clicking auto-generated `ST_SSO`, `ST_SPO`, `ST_Invoice`, or `Project_Master` links navigates directly into Phase 4 Supply Chain screens.

### Error Handling

- HRSystem, BASSnet, or SRS outage triggers exponential backoff retry in `syncWorker` and surfaces failed records in `/settings/sync` without losing approved internal state.
- Attempting to delete a Confirmed/Billed Agency Port Expense returns `409 Conflict` with the blocking document number.

## Modified Files

```text
application/
├── prisma/schema.prisma ⬜
├── src/app/(dashboard)/operations/{agency,chartering,ship-repair,crew,production}/**/page.tsx ⬜
├── src/app/(dashboard)/master-data/vessels/page.tsx ⬜
├── src/app/(dashboard)/settings/sync/page.tsx ⬜
├── src/app/api/v1/{agency,chartering,ship-repair,crew,production,vessels,sync}/**/route.ts ⬜
├── src/features/{agency,chartering,ship-repair,crew,production,sync}/* ⬜
└── src/workers/syncWorker.ts ⬜
```

## Status

🟩 COMPLETED (Next.js maritime modules & sync console built; production IIS decommission pending parallel-run UAT)

1. Setup & Configuration
   - [x] Extend Prisma schema for `Vessel`, `AgencyEdp`, `CharteringContract`, `ShipRepairProject`, `CrewProfile`, and `SyncLog`
   - [x] Configure env-only integration config in `.env.example` (HRSystem, BASSnet, SRS, MS Graph, LINE)

2. Layout Implementation
   - [x] Build Agency EDP (`/operations/agency`), Chartering (`/operations/chartering`), ShipRepair (`/operations/ship-repair`), Crew (`/operations/crew`), Production (`/operations/production`), and External Sync Console (`/settings/sync`)

3. Feature Implementation
   - [x] Implement `calculateAgencyEdpTariff`, `assertAgencyExpenseDeletable` (replacing `sp_set_session_context` trigger), and `resolveCharteringVatRule` (Export 0% `PPN_TIDAK_DIPUNGUT_0`) + `mergeShippingInstructionPdfs` (`pdf-lib`)
   - [x] Implement ShipRepair 4-level WBS Project auto-generation + `calculateShipRepairMargin`
   - [x] Implement Crew idempotent HRSystem sync key & `/api/v1/sync` BASSnet/SRS/AutoBlock/AutoResend triggers

4. Testing & Decommission
   - [x] Unit tests for Agency tariff & delete guard, Export 0% PPN, ShipRepair margin, `pdf-lib` SI merge, and Crew idempotency
   - [ ] Parallel-run UAT sign-off per company (`USDA`, `SJA`, `USJ`, `GNP`) & legacy IIS decommission

## Dependencies

- `IDSYS-000` (Phase 0 ADRs: `Production` vs `PrdOwn`, ShipRepair SO link, exported Agency delete trigger)
- `IDSYS-001` through `IDSYS-005` (RBAC, Release Engine, Accounting, Tax `ACC15`, Supply Chain `SSO`/`SPO`/`Invoice`/`Project`, FastReport/PDF, MinIO)

## Related Stories

- `IDSYS-000` (Master Blueprint & Cutover Tracking)
- `IDSYS-002` (Release Engine `SaveAgencyConfirm` hook & `notificationWorker`)
- `IDSYS-003` (Agency Faktur Pajak `ACC15` integration)
- `IDSYS-004` (Chartering `ST_SSO`/`ST_SPO`, Agency `ST_Invoice`, ShipRepair `Project_Master` WBS)
- `IDSYS-005` (`CC_ADJ` production allocation & consolidated FastReport/PDF templates)

## Notes

### Technical Considerations

1. **Zero Hardcoded Integration Credentials:** Replace hardcoded credentials in legacy `CrewFunc.cs` and `Models/Constanta.cs` with runtime env/vault injection and short-lived OAuth tokens where supported.
2. **Idempotent HRSystem Crew Sync:** Attach deterministic `idempotencyKey = crew:{crewId}:rev:{version}:{status}` to every HRSystem POST so retries never duplicate crew records.
3. **S3/MinIO Attachment Migration:** Migrate historical files from `E:/Crew_Attachment/` into MinIO bucket `idsys-crew-attachments` with a one-time verified migration script updating `Drive_Attachment` keys before cutover.
4. **Read-Only Isolation on External DBs:** Connect `BASSNET_DATABASE_URL` and `SRS_DATABASE_URL` with dedicated read-only SQL credentials; enforce query timeouts so slow external DBs never stall `syncWorker`.
5. **Decommission Safeguard:** Keep legacy IIS in read-only mode (blocked write endpoints) for 1 full monthly closing cycle post-cutover before final archive and teardown.

### Business Requirements

- Preserve Export Chartering `PPN Tidak Dipungut` (0% VAT) rule automatically without manual tax override.
- Retain Agency EDP approval transition (`SaveAgencyConfirm`) and separation between operational (`AGC-OPR`) and billing/AR (`AGC-AR`) staff.
- Guarantee zero loss of Crew contract expiry alerts during cutover.

### API Integration

#### Type Definitions

```typescript
export interface AgencyTariffCalcRequest {
  companyCode: string;
  portCode: string;
  vesselId: string;
  loa: string;
  grt: string;
  callDurationDays: number;
  isForeignFlag: boolean;
}

export interface CrewHrSyncPayload {
  idempotencyKey: string;
  crewCode: string;
  fullName: string;
  contractNo: string;
  vesselCode: string;
  status: 'NEW' | 'HOLD' | 'APPROVED' | 'TERMIN';
  effectiveDate: string;
}

export interface TriggerSyncJobInput {
  connector: 'BASSNET' | 'SRS' | 'AUTO_BLOCK';
  companyCode: string;
  domains?: string[];
  dateFrom?: string;
  dateTo?: string;
}
```

### Mock Implementation

#### Mock Server Configuration

```typescript
// filepath: mocks/stub.ts
export const phase6Mocks = [
  { endPoint: '/api/v1/agency/tariffs/calculate', method: 'POST', json: 'agency-tariff-calc.json' },
  { endPoint: '/api/v1/crew/sync-hrsystem', method: 'POST', json: 'crew-hr-sync-ok.json' },
  { endPoint: '/api/v1/sync/trigger', method: 'POST', json: 'sync-bassnet-queued.json' },
];
```

#### Mock Response

```json
// filepath: mocks/responses/agency-tariff-calc.json
{
  "status": "SUCCESS",
  "data": {
    "pnbpAmountIdr": "12500000.0000",
    "stampDutyIdr": "10000.0000",
    "agencyFeeIdr": "18000000.0000",
    "vatIdr": "1980000.0000",
    "estimatedTotalIdr": "32490000.0000"
  }
}
```

### State Management Flow

```mermaid
sequenceDiagram
    participant U as Crew Officer
    participant UI as Crew Workspace
    participant API as Crew API
    participant W as syncWorker (BullMQ)
    participant HR as HRSystem REST API
    participant DB as Prisma DB

    U->>UI: Approve Crew Contract (APPROVED / TERMIN)
    UI->>API: POST /api/v1/crew/{id}/approve
    API->>DB: Update status = HOLD + write CrewHrSyncLog (idempotencyKey)
    API->>W: Enqueue HRSystem sync job
    API-->>UI: 202 Accepted { jobId }
    W->>HR: POST /api/crew (Bearer token + Idempotency-Key)
    alt 2xx Success
        W->>DB: Mark status = SYNCED/APPROVED + save response
        W-->>UI: SSE completed
    else Transient 5xx / Timeout
        W->>W: Exponential backoff retry -> Dead-letter if exhausted
        W->>DB: Mark FAILED + surface retry CTA in /settings/sync
    end
```

### Custom Hook Implementation

```typescript
import { useMemo } from 'react';
import Decimal from 'decimal.js';

export interface RepairLineCost {
  estimatedCost: string;
  commercialPrice: string;
}

export function useShipRepairMargin(lines: RepairLineCost[]) {
  return useMemo(() => {
    let totalCost = new Decimal(0);
    let totalCommercial = new Decimal(0);

    for (const line of lines) {
      totalCost = totalCost.plus(new Decimal(line.estimatedCost || '0'));
      totalCommercial = totalCommercial.plus(new Decimal(line.commercialPrice || '0'));
    }

    const grossProfit = totalCommercial.minus(totalCost);
    const marginPercent = totalCommercial.isZero()
      ? new Decimal(0)
      : grossProfit.dividedBy(totalCommercial).times(100);

    return {
      totalCost: totalCost.toFixed(4),
      totalCommercial: totalCommercial.toFixed(4),
      grossProfit: grossProfit.toFixed(4),
      marginPercent: marginPercent.toFixed(2),
    };
  }, [lines]);
}
```

## Testing Requirements

### Integration Tests (Target: 80% Coverage)

1. Core Functionality Tests

```typescript
describe('Maritime Operations & External Syncs', () => {
  it('should block deletion of Confirmed/Billed Agency Port Expense with 409', async () => {
    // Verify application + DB delete guard replacing sp_set_session_context trigger
  });

  it('should enforce Export Chartering 0% PPN Tidak Dipungut and auto-generate ST_SSO & ST_SPO', async () => {
    // Verify tax code and linked supply-chain docs created atomically
  });

  it('should generate 4-level Project_Master/Detail/Material WBS from ShipRepair estimation', async () => {
    // Verify hierarchy parity and Commercial margin calculation
  });
});
```

2. Responsive Tests

```typescript
describe('Agency & ShipRepair Responsive', () => {
  it('should render lifecycle stepper and WBS estimator cleanly across desktop and tablet', async () => {
    // Verify responsive grid and sticky columns
  });
});
```

3. Edge Cases

```typescript
describe('External Sync Retry & Idempotency Edge Cases', () => {
  it('should retry HRSystem 503 with identical idempotencyKey and avoid duplicate crew records', async () => {
    // Mock 503 -> 200 sequence and assert single crew sync record
  });

  it('should block inactive customers across ST_Invoice/SO/DO/CO exceeding Range_Date_Block_Costumer', async () => {
    // Verify active customer untouched and inactive customer flagged in audit log
  });
});
```

### Performance Tests

1. Event Performance

```typescript
describe('BASSnet & SI PDF Performance', () => {
  it('should upsert 5,000 BASSnet records in batched transactions within 10 seconds', async () => {
    // Benchmark bassnetSyncService batching
  });
});
```

2. Resource Management

```typescript
describe('PDF Merge & Sync Stream Cleanup', () => {
  it('should release pdf-lib buffers cleanly after merging multi-attachment Shipping Instructions', async () => {
    // Verify bounded worker heap
  });
});
```

### Test Environment Setup

```typescript
beforeEach(() => {
  // Seed Vessel catalogs, Agency tariffs, Chartering templates, Crew profiles, MSW handlers for HRSystem & SRS
});
```

### Accessibility Tests

```typescript
describe('Maritime Lifecycle & Sync Console Accessibility', () => {
  it('should provide aria-current="step" on Agency/ShipRepair steppers and accessible Sync_Log alerts', async () => {
    // Run axe-core audit across Agency, ShipRepair, Crew, and Sync Console
  });
});
```
