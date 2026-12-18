# IDSYS-000 Next.js Revamp Master Blueprint & Phase 0 Pre-Migration - Implementation Planning

## User Story

As an enterprise engineering lead and ERP architect, I want a phased, security-hardened Next.js (App Router, TypeScript) revamp plan running directly against the **existing Microsoft SQL Server database (`10.200.200.135` / `IDSYS_USJ_QA`) with 100% existing `TCodes` menu parity** (Strangler-Fig coexistence), so that the team can migrate ~580 active pages, ~443 SQL Server tables, and mission-critical workflows incrementally with zero data migration downtime.

## Pre-conditions

- Legacy codebase analysis completed in `NEXTJS_REVAMP_ANALYSIS.md`.
- Engineering, design, and library standards defined in `.github/instructions/myinstructions.instructions.md`.
- Access to production/staging SQL Server instance for live DDL export (stored procedures, functions, triggers, indexes, constraints).
- Infrastructure approval for Docker Compose runtime (Next.js App, BullMQ Worker, Redis, MinIO/S3 Object Storage, FastReport service connecting to external **Microsoft SQL Server `10.200.200.135:1433` / `IDSYS_USJ_QA`** via `DATABASE_URL`).
- **Locked Decisions:** No DB engine migration (PostgreSQL/MySQL out of scope); database-first via `prisma db pull` + `mssql` (tedious); **100% existing `TCodes` menu parity** (exclude only non-menu security hazards `Cmd.aspx`/`Desktop/UploadFiles.aspx` and dead backup/test files `*.Old.aspx`, `Test.rpt`).

## Design

### Visual Layout

Global application shell shared across all 6 revamp phases (`IDSYS-001` through `IDSYS-006`):
- **Top Header Bar (Sticky, `h-14`)**: Brand/Company context indicator (left), Global SAP-style T-Code Command Palette trigger (`Ctrl+K`) (center), Active Job Progress indicator (SSE badge), Notification Bell, Language Switcher (`EN`/`ID`), Dark/Light Theme Toggle (default light), and User Profile Menu (right).
- **Collapsible Sidebar (`w-64` expanded / `w-16` collapsed)**: Permission-filtered hierarchical navigation derived from `TCodes` + `GroupTCodes`, grouped by domain (`Dashboard`, `Accounting`, `Tax & Coretax`, `Supply Chain`, `Operations`, `Approvals`, `Master Data`, `Reports`, `Settings`).
- **Main Content Canvas**: Breadcrumbs + active T-Code badge, Page Header with primary CTA and Excel Import/Export actions, unified Server-Side Data Table (TanStack Table) or Tabbed/Stepped Transaction Form, and slide-over Drawers for quick lookups/history.
- **Dashboard Entry Point (`/dashboard`)**: Mandatory post-login landing view featuring Pending Release Approvals widget, Live BullMQ Batch Job Progress (SSE), Tax Running Number ≥75% Exhaustion Alerts, and Recent Generated Report/Costing Artifacts.

### Color and Typography

- **Background Colors**:
  - Primary Surface: `bg-white dark:bg-slate-950`
  - Secondary / Shell Surface: `bg-slate-50 dark:bg-slate-900`
  - Elevated Card / Drawer: `bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800`
  - Brand Accent: `bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600`
  - Status Tokens: Success (`emerald-600`), Warning (`amber-600`), Danger/Blocked (`rose-600`), Info/Running (`sky-600`)
- **Typography**:
  - Font Family: `Inter` (UI) + `JetBrains Mono` (T-Codes, GL accounts, NPWP/NITKU, document numbers, aligned decimal amounts with `tabular-nums`)
  - Page Title: `text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50`
  - Section Heading: `text-lg font-semibold text-slate-800 dark:text-slate-100`
  - Body / Table Cell: `text-sm text-slate-700 dark:text-slate-300`
  - Numeric Financial Cell: `font-mono text-sm tabular-nums text-right`
- **Component-Specific**:
  - Cards: `rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm`
  - Primary Buttons: `bg-blue-600 text-white hover:bg-blue-700 active:scale-[0.98] transition-all duration-150`
  - Inputs: `border-slate-300 dark:border-slate-700 focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500`

### Interaction Patterns

- **T-Code Quick Jump (`Ctrl+K`)**: Opens modal command palette; fuzzy-matches `TCodeName`, title, or module path; filters strictly by authenticated user's authorized T-Codes; `Enter` navigates immediately.
- **Button & Mutation Interaction**: Hover transition (`150ms ease`), active scale `98%`, optimistic/spinner loading state preventing double-submission on financial posting, keyboard focus ring (`focus-visible:ring-2`).
- **Form Field & Financial Input**: Inline Zod validation on blur/submit, strict decimal formatting (no JS float drift, string-backed `Decimal` payloads), ARIA live-region error announcements.
- **Async Batch Operations**: Dispatch returns `202 Accepted` with `jobId`; UI subscribes to `/api/jobs/[id]/stream` (SSE) and displays live progress percentage, stage label, and downloadable signed object-storage URL upon completion.

### Measurements and Spacing

- **Container**: `max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8`
- **Component Spacing**:
  - Vertical section rhythm: `space-y-6`
  - Dashboard/KPI grid gap: `gap-4 md:gap-6`
  - Page header padding: `py-4 md:py-6`
  - Card padding: `p-4 md:p-6`
  - Dense ERP table row height: `h-10` (compact) / `h-12` (comfortable)

### Responsive Behavior

- **Desktop (`lg: 1024px+`)**: Fixed collapsible sidebar (`w-64`/`w-16`), multi-column KPI/form grids (`grid-cols-3`/`grid-cols-4`), sticky table headers & pinned action/total columns.
- **Tablet (`md: 768px - 1023px`)**: Auto-collapsed icon rail sidebar (`w-16`) with hover/tap drawer, `grid-cols-2` layouts, horizontal-scroll tables with pinned identifier column.
- **Mobile (`sm: < 768px`)**: Slide-over hamburger sidebar, stacked `flex-col` forms, card-list fallback for Approval Inbox and Dashboard widgets, full-width primary CTAs.

## Technical Requirements

### Table and Fields

Legacy table compatibility & additive standards (existing SQL Server `IDSYS_USJ_QA`):
- **Existing Legacy Tables (Zero DB Schema/DDL Changes):** Keep exact SQL Server tables & columns as-is (`Users`, `TCodes`, `Journal`, `Background_Jobs`, `ST_PO`, `ST_Invoice`, `ST_Voucher`, etc.) via `@@map`/`@map`. Never run `prisma migrate`, `prisma db push`, `ALTER TABLE`, or `CREATE TABLE` against existing DB.
- **Net-New Next.js Tables Only:** Enforce full audit & soft-delete columns (`createdAt`, `createdBy`, `updatedAt`, `updatedBy`, `isDeleted`, `deletedAt`, `deletedBy`).
- **Legacy `FLOAT` Mitigation:** Perform all monetary, tax, costing, and FX math in TypeScript via `decimal.js` (4dp/8dp rounding matching `Global.DecimalPlace = 4`) before writing to SQL Server.
- **Hybrid Data Access:** Prisma (`sqlserver` provider) for CRUD + `mssql` (tedious) for Stored Procedures (`EXEC dbo.stp*`), TVFs, `request.bulk`, `sys.sp_set_session_context`, explicit `sql.VarChar` bindings (preventing implicit conversion index scans on `VARCHAR` columns), and atomic `SELECT ... WITH (UPDLOCK, ROWLOCK, HOLDLOCK)`.
- **`BigInt` JSON Serialization:** Shared DTO serializer for `Uniq BIGINT IDENTITY` PKs across all Route Handlers.

### Component Structure

```text
application/
├── prisma/
│   ├── schema.prisma                         # Multi-company normalized schema + audit/soft-delete
│   ├── seed.ts                               # TCodes, Roles, GLSet keys, Lookup defaults
│   └── migrations/                           # Versioned Prisma migrations
├── src/
│   ├── app/
│   │   ├── (auth)/login/page.tsx             # AD/LDAP + Local login -> /dashboard
│   │   ├── (dashboard)/
│   │   │   ├── layout.tsx                    # Responsive shell, Sidebar, Ctrl+K, Theme, i18n
│   │   │   ├── dashboard/page.tsx            # Entry point: approvals, SSE jobs, tax alerts
│   │   │   ├── accounting/                   # Phase 2 (IDSYS-002)
│   │   │   ├── tax/                          # Phase 3 (IDSYS-003)
│   │   │   ├── supply-chain/                 # Phase 4 (IDSYS-004)
│   │   │   ├── operations/                   # Phase 5 & 6 (IDSYS-005, IDSYS-006)
│   │   │   ├── approvals/                    # Phase 2 (IDSYS-002)
│   │   │   ├── master-data/                  # Phase 1 (IDSYS-001)
│   │   │   ├── reports/                      # Phase 5 (IDSYS-005)
│   │   │   └── settings/                     # Phase 1 & 6 (IDSYS-001, IDSYS-006)
│   │   └── api/
│   │       ├── auth/                         # Login, logout, refresh, me
│   │       ├── v1/                           # Domain REST APIs & paginated lookups
│   │       ├── webhooks/                     # Signed mail-approval & authenticated wbnet
│   │       └── jobs/[id]/stream/route.ts     # SSE progress stream
│   ├── features/                             # Feature-based co-located UI, hooks, schemas, services, tests
│   ├── lib/                                  # prisma, auth, rbac, decimal, excel, pdf, coretax-xml, mail-graph, storage, queue
│   ├── workers/                              # BullMQ worker processes
│   └── messages/                             # next-intl dictionaries (en.json, id.json)
├── docs/
│   └── implementation-plans/                 # IDSYS-000 .. IDSYS-006
└── docker-compose.yml                        # nextjs + worker + rdbms + redis + minio + fastreport
```

### Required Components

- `Phase0SecurityHotfixChecklist` (Legacy IIS immediate remediation) ⬜
- `LegacyDDLExportPackage` (Tables, indexes, views, triggers, 5 FA procs, 3 functions) ⬜
- `GoldenParityFixtureSuite` (1–2 closed months snapshots: TB, BS/PL, Costing, FX, FA Depr, Coretax XML, WHT) ⬜
- `ArchitectureDecisionRecords` (DB Engine ADR, `Production` vs `PrdOwn` ADR, `CustSupp` vs `Vendor` ADR, `.rpt` Consolidation ADR) ⬜
- `DockerComposeBaseline` (Next.js + Worker + DB + Redis + MinIO + FastReport) ⬜
- `PrismaSoftDeleteAuditExtension` (Global `isDeleted` guard + audit injector) ⬜

### State Management Requirements

```typescript
interface GlobalPlatformState {
  // UI States
  theme: 'light' | 'dark';
  locale: 'en' | 'id';
  sidebarCollapsed: boolean;
  isCommandPaletteOpen: boolean;

  // Session & Scope States
  user: AuthenticatedUser | null;
  authorizedCompanies: CompanySummary[];
  activeCompanyCode: string | null; // Optional filter; server still enforces full company list
  authorizedMenus: MenuNode[];

  // Live Background Jobs (SSE)
  activeJobs: Record<string, BackgroundJobStatus>;
}

interface GlobalPlatformActions {
  setTheme: (theme: 'light' | 'dark') => void;
  setLocale: (locale: 'en' | 'id') => void;
  toggleSidebar: () => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setActiveCompany: (companyCode: string | null) => void;
  upsertJobStatus: (job: BackgroundJobStatus) => void;
  clearCompletedJobs: () => void;
}
```

## Acceptance Criteria

### Layout & Content

1. Master Roadmap Coverage
   - All 6 implementation phases (`IDSYS-001` through `IDSYS-006`) documented with complete design, technical, API, mock, state, and testing blueprints.
   - All 9 critical/high legacy security findings mapped to explicit remediation tasks before go-live.
2. Architectural Consistency
   - Every module adheres to feature-based structure (`src/features/<domain>`), PascalCase components, functional React hooks, Tailwind CSS + customized AntD/MUI, `next-intl`, Prisma ORM, and Docker deployment.
   - Post-login redirect targets `/dashboard` with dark/light toggle (default light).

### Functionality

1. Phase 0 — Immediate Legacy Security Remediation
   - [ ] Delete `Cmd.aspx` / `Cmd.aspx.cs` and `Desktop/UploadFiles.aspx` from legacy IIS deployment.
   - [ ] Rotate all credentials exposed in `Web.config`, `Models/Constanta.cs`, `CrewFunc.cs`, `MAPAnalysis.aspx.cs`, and `~/Temp/` logs.
   - [ ] Restrict public HTTP access to legacy `~/Temp/` and `~/RCOSTING/` directories.
   - [ ] Disable `debug="true"` and `customErrors="Off"` in production legacy `Web.config` during parallel run.

2. Phase 0 — Live SQL Server DDL & Business Discovery
   - [ ] Export complete production DDL: all ~443 tables, indexes, constraints, views, and database triggers (including `sp_set_session_context` delete-guard trigger on Agency Port Expenses).
   - [ ] Export source SQL of 5 Fixed Asset stored procedures (`stpFixedAssetCommercial`, `stpSelisihAsset`, `stpSelisihAssetFiscal`, `stpInsertBalancedAsset`, `stpInsertSelisihdAsset`) and 3 functions (`SplitString`, `ExtractVCodeFast_Inline`, `fn_GetLatestTGBOAT_Final`).
   - [x] Primary DB engine confirmed: **Existing Microsoft SQL Server** (`provider = "sqlserver"`, `10.200.200.135:1433`, QA DB `IDSYS_USJ_QA`) via Prisma (`db pull`) + `mssql` (tedious). PostgreSQL/MySQL out of scope.
- [x] **100% Menu Parity Locked:** Keep all active `TCodes` (`Active = 'A'`), including `ACC/CustSupp*`, both `Production/` (`T_PRD`) & `PrdOwn/`, `LocBillingAddress` (`MLOC001`), `Currency_Rate` (`MD30`–`MD32`), `AG05` (*Kwitansi*), `ACC141`, and `Vendor/Upload/Index`. Map every `TCodes.Link` in `src/lib/tcode-routes.ts` with Strangler-Fig fallback for unmigrated pages.
   - [ ] Audit active subset of 97 Crystal `.rpt` files and `Reports` DB rows for consolidation into ~25–30 FastReport/PDF templates.

3. Phase 0 — Golden Parity Test Fixtures
   - [ ] Capture 1–2 closed production periods of Trial Balance (`GL_Account_Balance`), Management BS/PL & Vessel P&L, Trade & Non-Trade Costing (`Material_Doc_Movement`), Unrealized FX (`FEU`), Asset Depreciation (`AssetDepr`), Coretax XML (`TaxInvoiceBulk`), and WHT Unifikasi/Coretax Excel outputs.
   - [ ] Anonymize sensitive PII while preserving exact monetary totals for zero-cent automated parity regression tests in Phase 5.

### Navigation Rules

- Every revamp phase links sequentially via `Related Stories` (`IDSYS-001` through `IDSYS-006`).
- Retired legacy URLs return HTTP `410 Gone` or redirect to consolidated Next.js routes where functionally superseded.
- Unauthenticated access to any `(dashboard)` route or `/api/v1/*` endpoint redirects to `/login` or returns `401 Unauthorized`.

### Error Handling

- Standardized RFC 7807 JSON error envelope (`{ code, message, details, traceId }`) across all Route Handlers and Server Actions.
- Zero stack traces, SQL strings, or secret values in client responses or logs.
- All financial calculations fail fast on missing FX rate, closed period, unbalanced journal (`debit !== credit`), or unmapped `GLSet` key.

## Modified Files

```text
docs/implementation-plans/
├── IDSYS-000-nextjs-revamp-master-plan.md ⬜
├── IDSYS-001-platform-auth-rbac-master-data.md ⬜
├── IDSYS-002-release-approval-core-accounting.md ⬜
├── IDSYS-003-indonesian-tax-coretax-suite.md ⬜
├── IDSYS-004-supply-chain-project-invoicing.md ⬜
├── IDSYS-005-batch-costing-assets-reports.md ⬜
└── IDSYS-006-maritime-ops-external-syncs.md ⬜
```

## Status

🟨 IN PROGRESS (Next.js application Phases 1–6 implemented & verified; external legacy IIS hotfix, SQL Server DDL export & Golden Fixtures pending DBA/Ops)

1. Setup & Configuration (Phase 0 Security & Infra)
   - [ ] Execute legacy IIS critical security hotfixes (`Cmd.aspx`, `UploadFiles.aspx`, credential rotation, `Temp/` lockdown)
   - [x] Provision Docker Compose dev/staging stack (`application/Dockerfile`, `application/docker-compose.yml`, PostgreSQL `IDSYS_REV` connected)
   - [x] Configure TypeScript strict check & Vitest test suite

2. Discovery & Schema Lock
   - [ ] Export live SQL Server DDL (tables, triggers, 5 FA procs, 3 functions)
   - [x] Finalize PostgreSQL (`IDSYS_REV`) primary DB & core schema (remaining legacy ADRs pending business sign-off)
   - [ ] Capture & verify Golden Parity Fixtures for 2 closed accounting months

3. Phased Execution Tracking
   - [x] Complete `IDSYS-001` (Phase 1: Platform, Auth, RBAC & Master Data)
   - [x] Complete `IDSYS-002` (Phase 2: Release/Approval & Core Accounting)
   - [x] Complete `IDSYS-003` (Phase 3: Indonesian Tax & DJP Coretax Suite)
   - [x] Complete `IDSYS-004` (Phase 4: Supply Chain, Project Budgeting & Invoicing)
   - [x] Complete `IDSYS-005` (Phase 5: Batch Costing, Fixed Assets & Dynamic Reports)
   - [x] Complete `IDSYS-006` (Phase 6: Maritime Operations, External Syncs & Decommission)

4. Testing & Cutover Verification
   - [ ] Automated zero-cent parity verification against Golden Fixtures
   - [ ] OWASP Top 10 penetration & RBAC isolation audit
   - [ ] Parallel-run sign-off per company (`USDA`, `SJA`, `USJ`, `GNP`)
   - [ ] Legacy IIS read-only archive and decommission

## Dependencies

- `NEXTJS_REVAMP_ANALYSIS.md` (source blueprint)
- `.github/instructions/myinstructions.instructions.md` (engineering & UI standards)
- Live SQL Server DBA access for undocumented DDL objects
- IT Infra / Security team for AD/LDAPS/Entra ID app registration, MS Graph credentials, and MinIO/S3 bucket provisioning

## Related Stories

- `IDSYS-001` (Phase 1 — Platform Foundation, Auth, RBAC & Master Data)
- `IDSYS-002` (Phase 2 — Release/Approval Engine & Core Accounting)
- `IDSYS-003` (Phase 3 — Indonesian Tax & DJP Coretax Suite)
- `IDSYS-004` (Phase 4 — Supply Chain, Project Budgeting & Invoicing)
- `IDSYS-005` (Phase 5 — Heavy Batch Engines, Fixed Assets & Dynamic Reports)
- `IDSYS-006` (Phase 6 — Maritime Operations, External Syncs & Decommission)

## Notes

### Technical Considerations

1. **Eliminate Hidden DAL Interceptors:** Legacy `SQL.SaveDataTable` silently nulls `Cost_Center`/`Internal_Order` (for `USJ`) or `Vendor_Code` (non-`USJ`) on `Journal` writes. Move all company-specific posting mutations into explicit, tested domain services.
2. **Zero Static Mutable User State:** Legacy `Users/FormEntry`, `Group/FormEntry`, and `UList.GlobalParameters` leaked data across concurrent users via `static` fields. Enforce stateless server handlers with request-scoped context only.
3. **Decimal Precision End-to-End:** Use `decimal.js` / `Prisma.Decimal` on server and string-serialized decimals over JSON APIs; never perform monetary arithmetic with native JS `number`.
4. **Linux Container Portability:** Eliminate all Windows dependencies (`Microsoft.ACE.OLEDB`, `Jet.OLEDB`, `powershell.exe`, Crystal Reports runtime, `E:/` local disk paths) using `ExcelJS`, `@microsoft/microsoft-graph-client`, FastReport/Playwright PDF, and S3/MinIO.
5. **Security-by-Default Headers & Secret Hygiene:** Enforce strict CORS origin allowlist, CSP, `HttpOnly`/`Secure`/`SameSite=Lax` cookies, Zod validation on all inputs, parameterized Prisma/`mssql` queries (`sql.VarChar` for `VARCHAR` columns), and keep `DATABASE_URL` (`sqlserver://10.200.200.135:1433;database=IDSYS_USJ_QA;user=<DB_USER>;password=<DB_PASSWORD>;...`) strictly in untracked `.env` / secret vault. Replace `sa` with least-privilege SQL login before production.

### Business Requirements

- Preserve exact multi-company isolation (`USDA`, `SJA`, `USJ`, `GNP`) where every list and mutation is scoped by user's authorized companies.
- Maintain statutory Indonesian DJP compliance (PMK 131/2024 DPP Nilai Lain `11/12 × 12%`, Coretax XML `TaxInvoice.xsd`, e-Bupot Unifikasi & Coretax BPPU/P21/P26).
- Support bilingual English/Indonesian UI (`next-intl`) and Indonesian *Terbilang* on vouchers, giro/cheques, and invoices.
- Provide zero-disruption phased rollout (strangler-fig or company-by-company cutover) with parallel-run reconciliation before retiring legacy IIS.

### API Integration

#### Type Definitions

```typescript
export interface ApiResponse<T> {
  status: 'SUCCESS' | 'ERROR';
  data?: T;
  meta?: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  error?: {
    code: string;
    message: string;
    details?: Record<string, string[]>;
    traceId: string;
  };
}

export interface AuditMetadata {
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  isDeleted: boolean;
  deletedAt: string | null;
  deletedBy: string | null;
}

export interface BackgroundJobStatus {
  jobId: string;
  queue: 'costing' | 'accounting' | 'tax' | 'sync' | 'mail' | 'report';
  companyCode: string;
  label: string;
  state: 'queued' | 'active' | 'completed' | 'failed';
  progress: number; // 0..100
  stage?: string;
  artifactUrl?: string;
  errorMessage?: string;
  updatedAt: string;
}

export interface PlatformHealthSummary {
  database: 'up' | 'down';
  redis: 'up' | 'down';
  objectStorage: 'up' | 'down';
  fastReport: 'up' | 'down';
  version: string;
}
```

### Mock Implementation

#### Mock Server Configuration

```typescript
// filepath: mocks/stub.ts
export const platformMocks = [
  {
    endPoint: '/api/v1/health',
    method: 'GET',
    json: 'platform-health.json',
  },
  {
    endPoint: '/api/jobs/:id/stream',
    method: 'GET',
    json: 'job-progress-stream.json',
  },
];
```

#### Mock Response

```json
// filepath: mocks/responses/platform-health.json
{
  "status": "SUCCESS",
  "data": {
    "database": "up",
    "redis": "up",
    "objectStorage": "up",
    "fastReport": "up",
    "version": "1.0.0-alpha"
  }
}
```

### State Management Flow

```mermaid
sequenceDiagram
    participant U as User
    participant UI as Next.js App Shell
    participant API as Next.js Route Handler
    participant Q as BullMQ / Redis
    participant W as Worker Service
    participant DB as Prisma / RDBMS
    participant S3 as MinIO / Object Storage

    Note over U,S3: Long-Running Batch Operation Pattern
    U->>UI: Trigger batch job (Costing / TB / Sync / Export)
    UI->>API: POST /api/v1/{domain}/jobs (Zod validated + RBAC)
    API->>Q: Enqueue job with company lock key
    API-->>UI: 202 Accepted { jobId }
    UI->>API: GET /api/jobs/{jobId}/stream (SSE)
    Q->>W: Consume job
    W->>DB: Execute transactional Decimal calculation
    W-->>Q: Publish progress (0..100%)
    Q-->>API: Forward progress event
    API-->>UI: SSE progress update
    W->>S3: Upload generated PDF/Excel/XML artifact
    W-->>Q: Mark completed { artifactKey }
    API-->>UI: SSE completed { signedDownloadUrl }
```

### Custom Hook Implementation

```typescript
import { useEffect, useState } from 'react';
import type { BackgroundJobStatus } from '@/types/platform';

export function useJobProgressStream(jobId: string | null) {
  const [status, setStatus] = useState<BackgroundJobStatus | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  useEffect(() => {
    if (!jobId) return;

    const source = new EventSource(`/api/jobs/${encodeURIComponent(jobId)}/stream`);

    source.onmessage = (event) => {
      try {
        const parsed: BackgroundJobStatus = JSON.parse(event.data);
        setStatus(parsed);
        if (parsed.state === 'completed' || parsed.state === 'failed') {
          source.close();
        }
      } catch {
        setConnectionError('Malformed job progress payload');
      }
    };

    source.onerror = () => {
      setConnectionError('Lost connection to job stream');
      source.close();
    };

    return () => source.close();
  }, [jobId]);

  return { status, connectionError };
}
```

## Testing Requirements

### Integration Tests (Target: 80% Coverage)

1. Core Functionality Tests

```typescript
describe('Platform Cross-Cutting Guards', () => {
  it('should inject audit fields and enforce soft delete on all Prisma mutations', async () => {
    // Verify delete() converts to update({ isDeleted: true, deletedAt, deletedBy })
  });

  it('should reject requests missing valid HttpOnly session cookie with 401', async () => {
    // Verify protected /api/v1/* endpoints reject unauthenticated calls
  });

  it('should preserve Decimal(22,4) precision across JSON serialization', async () => {
    // Verify large IDR amounts (e.g., 99999999999999.9999) suffer zero float drift
  });
});
```

2. Responsive Tests

```typescript
describe('Global Shell Responsive Behavior', () => {
  it('should collapse sidebar into drawer below 768px viewport', async () => {
    // Verify mobile drawer toggle and accessible focus trap
  });

  it('should toggle dark/light theme and persist user preference defaulting to light', async () => {
    // Verify default light theme and toggle persistence
  });
});
```

3. Edge Cases

```typescript
describe('Golden Parity & Failure Edge Cases', () => {
  it('should prevent duplicate concurrent batch jobs for the same company and period', async () => {
    // Verify BullMQ company+period lock returns 409 Conflict
  });

  it('should never expose internal stack traces or credentials in error responses', async () => {
    // Verify RFC 7807 sanitized error payload
  });
});
```

### Performance Tests

1. Event Performance

```typescript
describe('SSE & Command Palette Performance', () => {
  it('should filter 500+ T-Codes in under 16ms per keystroke', async () => {
    // Benchmark Ctrl+K T-Code search latency
  });

  it('should stream SSE job updates without memory growth over 1,000 events', async () => {
    // Verify constant heap footprint during long batch runs
  });
});
```

2. Resource Management

```typescript
describe('Stream & Connection Cleanup', () => {
  it('should close EventSource cleanly on component unmount', async () => {
    // Verify EventSource.close() invoked during unmount
  });
});
```

### Test Environment Setup

```typescript
// Test helper setup (Vitest + MSW + Playwright)
export const setupPlatformTestContext = () => {
  // Mock EventSource, Redis/BullMQ queue, and authenticated session cookie
};
```

### Accessibility Tests

```typescript
describe('Global Shell Accessibility', () => {
  it('should support full keyboard navigation for Ctrl+K T-Code palette and sidebar', async () => {
    // Verify Escape, ArrowUp/Down, Enter, and focus restoration
  });

  it('should pass WCAG AA contrast in both light and dark modes', async () => {
    // Run axe-core contrast checks across shell and status tokens
  });
});
```
