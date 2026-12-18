# IDSYS-001 Platform Foundation, Auth, RBAC & Master Data - Implementation Planning

## User Story

As an IDSYS system administrator and multi-company ERP user, I want to authenticate securely via Active Directory/LDAP or local `bcrypt` credentials, land on a modern responsive Dashboard with SAP-style T-Code navigation, and manage multi-company RBAC, system controls, atomic running numbers, and core master data, so that every downstream financial and maritime module operates on trusted, audited, company-isolated data.

## Pre-conditions

- `IDSYS-000` Phase 0 locked: primary database is **existing Microsoft SQL Server (`10.200.200.135:1433`, QA `IDSYS_USJ_QA`)** via Prisma (`sqlserver`, database-first `prisma db pull`) + `mssql` (tedious). Zero destructive migrations on legacy tables.
- **100% Existing Menu Parity:** Sidebar and T-Code Quick-Jump read live `TCodes` (`Active='A'`, `IsWeb=1 OR NULL`, `Parent`, `Ordinal`) mapped through `src/lib/tcode-routes.ts`.
- Docker Compose infrastructure available (Next.js App, Worker, Redis, MinIO -> external SQL Server `10.200.200.135`).
- AD/LDAP (`wil.local`, `serojajayaagensi.local`) LDAPS endpoint or Microsoft Entra ID OIDC credentials provisioned in environment variables.
- Initial `TCodes`, `Roles` (21 built-in roles), `GLSet` keys, and `Lookup` seed datasets exported from legacy SQL Server.

## Design

### Visual Layout

- **Login Page (`(auth)/login`)**: Centered minimalistic card (`max-w-md`), Wilmar/IDSYS branding, Username + Password inputs, optional Domain/AD indicator (auto-resolved from user profile), inline AD error guidance links (e.g., expired password portal on AD `532`/`773`), language switcher (`EN`/`ID`), and dark/light toggle. Always redirects to `/dashboard` on success.
- **Dashboard Shell (`(dashboard)/layout.tsx`)**:
  - Sticky topbar with Company Context Filter (scoped to user's authorized companies), `Ctrl+K` T-Code Quick-Jump Command Palette, SSE Active Jobs dropdown, `EN`/`ID` toggle, Dark/Light toggle (default light), and Profile/Logout menu.
  - Permission-filtered hierarchical sidebar from `TCodes` (`Active='A'`, `Parent`, `Ordinal`).
- **Dashboard Page (`/dashboard`)**: 4 KPI summary cards (Pending Approvals, Running Batch Jobs, Tax Running Number Alerts ≥75%, Open Posting Periods) + 2-column grid for Recent Approval Queue and Live/Recent Batch Job Artifacts.
- **Master Data & Settings Workspace**: Standardized list-detail pattern: Filter toolbar (Company, Active Status, Search) + Server-Side TanStack Data Table + Slide-over/Tabbed Form Drawer + Bulk Excel Import Drawer (`ExcelJS`) + `HasTransaction` delete-guard confirmation modal.
- **4-Layer RBAC Matrix Screen (`/settings/rbac`)**: Tabbed interface covering (1) Users (`IsAdmin`, `IsSPV`, `Use_AD`), (2) Groups & Company Assignments (`GroupAssignments`) + T-Code CRUD Matrix (`V/A/E/D/P` checkboxes per T-Code), (3) Named Feature Roles (`RolesSetting` for User/Group across 21 built-in roles), and (4) Dimension/Object Restrictions (`Custome_Role` per `COY + TCode` for Plant `C2`, BA `C8`, Reports `C3-*`, `_MVT`, Purchasing Org, Location, SLoc).

### Color and Typography

- **Background Colors**:
  - Primary Canvas: `bg-white dark:bg-slate-950`
  - Shell & Sidebar: `bg-slate-50 dark:bg-slate-900`
  - Active Nav Item: `bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300`
  - Accent Button: `bg-blue-600 hover:bg-blue-700 text-white`
- **Typography**:
  - Headings: `font-inter text-2xl font-semibold text-slate-900 dark:text-white`
  - Body / Form Labels: `font-inter text-sm font-medium text-slate-700 dark:text-slate-300`
  - T-Code Badges & Account Codes: `font-mono text-xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800`
- **Component-Specific**:
  - Permission Chips (`V/A/E/D/P`): Compact toggle pills with high-contrast checked state (`bg-emerald-600 text-white` vs `bg-slate-100 dark:bg-slate-800`).
  - Destructive Action / Soft-Delete Modal: `border-rose-200 bg-rose-50 dark:bg-rose-950/40`.

### Interaction Patterns

- **T-Code Command Palette (`Ctrl+K`)**: Instant keyboard search by `TCodeName` (e.g., `MD39`, `SET01`, `ACC07`) or label; arrow navigation + `Enter` routes directly to mapped Next.js path; unauthorized T-Codes never appear.
- **Multi-Tab Master Forms (Vendor & Material)**: Unified tabbed form replacing legacy fragmented pages:
  - Vendor/Customer (`Vendor_Code*`): General, Companies, Locations, Banks, NPWP/NITKU, DGT/SKB/SK Tax Facilities, Special GLs.
  - Material (`Material_Code*`): General, Company/Valuation Class, Plants/SLoc, UoM Conversions, 4-sheet Excel upload drawer.
- **Delete Guard (`HasTransaction`)**: Attempting soft-delete checks server-side referential usage; if referenced in transactions, disables delete and explains blocking modules (prompting `Active = Inactive` instead).
- **Bulk Excel Import**: Drag-and-drop `.xlsx` -> server-side preview & row-level Zod validation table -> commit valid batch with downloadable error report.

### Measurements and Spacing

- **Container**: `max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8`
- **Component Spacing**:
  - Vertical rhythm: `space-y-6`
  - Filter bar & KPI grid gap: `gap-4 md:gap-6`
  - Form grid: `grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4`
  - Drawer width: `max-w-2xl` (standard master) / `max-w-5xl` (Vendor/Material/RBAC matrix)

### Responsive Behavior

- **Desktop (`lg: 1024px+`)**: Persistent collapsible sidebar (`w-64`), 4-column Dashboard KPI row, inline filter bar, horizontal CRUD matrix table with sticky T-Code column.
- **Tablet (`md: 768px - 1023px`)**: Collapsed sidebar rail (`w-16`), 2-column KPI grid, 2-column form layout.
- **Mobile (`sm: < 768px`)**: Slide-over navigation drawer, single-column stacked forms, bottom-sheet style filter controls.

## Technical Requirements

### Table and Fields

All models include standard audit/soft-delete columns (`createdAt`, `createdBy`, `updatedAt`, `updatedBy`, `isDeleted`, `deletedAt`, `deletedBy`).

**Security & Navigation Tables**
- `User` (`Users`): `id`, `username` (`String`, Required: Yes, Unique), `passwordHash` (`String?`, `bcrypt` cost ≥ 12), `fullName` (`String`, Required: Yes), `email` (`String?`, Valid email), `useAd` (`Boolean`, Default: `false`), `adDomain` (`String?`), `isAdmin` (`Boolean`, Default: `false`), `isSpv` (`Boolean`, Default: `false`), `isActive` (`Boolean`, Default: `true`)
- `Group` (`Groups`): `id`, `code` (`String`, Unique), `name` (`String`, Required: Yes)
- `GroupAssignment` (`GroupAssignments`): `userId`, `groupId`, `companyCode` (`String`, FK `_Company`)
- `TCode` (`TCodes`): `id`, `tcodeName` (`String`, Unique), `titleEn` (`String`), `titleId` (`String`), `routePath` (`String`), `parentId` (`String?`), `ordinal` (`Int`), `isWeb` (`Boolean`), `isActive` (`Boolean`)
- `GroupTCode` (`GroupTCodes`): `groupId`, `tcodeId`, `canView` (`Boolean`), `canAdd` (`Boolean`), `canEdit` (`Boolean`), `canDelete` (`Boolean`), `canPrint` (`Boolean`)
- `Role` (`Roles`): `id`, `code` (`String`, Unique — 21 seeded codes: `MCP`, `EPPR`, `WHT`, `UPV`, `BASS-MASTER`, `BASS-INVOICE`, `BASS-JOURNAL`, `RLS_Com`, `PAY-CREATOR`, `PAY-CHECKER`, `AGC-OPR`, `AGC-AR`, `Vendor-Tax`, `VENDOR_ALL_TAB`, `Tax-Lock`, `TAX-FLAG-DELETE`, `ASM`, `UPL-MDM`, `UPL-TAX`, `DELETE_UNIT_CONVERTION`, `COST-LOG`), `name` (`String`)
- `RoleSetting` (`RolesSetting`): `roleId`, `targetType` (`USER | GROUP`), `targetId` (`String`)
- `CustomRole` (`Custome_Role`): `companyCode`, `tcodeId`, `targetType` (`USER | GROUP`), `targetId`, `dimensionType` (`PLANT | BA | REPORT_ACC | REPORT_MT | REPORT_OTHER | MVT | PURCH_ORG | LOCATION | SLOC`), `dimensionValue` (`String`)
- `LoginLog` (`Login_logs`): `id`, `userId`, `eventType` (`LOGIN | LOGOUT | PAGE_HIT | FAILED_LOGIN`), `tcodeName`, `ipAddress`, `userAgent`, `createdAt`

**System Controls & Atomic Numbering Tables**
- `SystemSetting` (`Setting`): `key` (`String`, Unique), `companyCode` (`String?`), `value` (`String`), `isSecret` (`Boolean`), `description` (`String?`)
- `RunningNumber` (`RunningNumber` + `RunningNumber_Year` + `RunningNumber_Month`): `id`, `companyCode`, `docType`, `resetScope` (`GLOBAL | YEARLY | MONTHLY`), `periodKey` (`String`), `prefixTemplate` (`String` — supports `@COY`, `@TC`, `@TT`, `@LP`, `@LN`, `@AT`, `@Y2`, `@Y4`, `@MONTH`, `@MMRoman`), `alphaPrefix` (`String` — `"" -> A..Z -> ZA`), `lastSequence` (`Int`, locked via `SELECT ... FOR UPDATE`), `digits` (`Int`)
- `ClosingModule` (`ClosingModul`): `companyCode`, `businessArea`, `moduleType` (`INV | MNT | TRADE | NONTRADE | VATIN | VATOUT | TB`), `openFrom` (`DateTime`), `openTo` (`DateTime`)
- `ClosingException` (`ExcClosingModul` / `ClosingPlantModul`): `companyCode`, `scopeType` (`GL | LOCATION | PLANT`), `scopeCode`, `openFrom`, `openTo`
- `ClosingTaxModule` (`ClosingTaxModul`): `companyCode`, `taxDirection` (`IN | OUT`), `openFrom`, `openTo`
- `FreezeStockSet` (`FSSet` + `FSSet_Detail`): `id`, `companyCode`, `versionNo`, `effectiveFrom`, `effectiveTo`, `isGlobal`, `businessArea`, `plantCode`, `slocCode`, `materialCode`
- `GlSetting` (`GLSet`): `companyCode`, `category` (`ACC | STOCK | SPAREPARTS`), `settingKey` (`String` — 60+ system keys e.g. `RE`, `GL_Forex_RGAIN`), `glAccountCode` (`String`)
- `BsplSet` (`BSPLSet` / `BSPLSet_Vessel`): `id`, `companyCode`, `reportType` (`BS | PL | VESSEL_PL`), `lineNo`, `label`, `lineType` (`HEADER | GL_RANGE | FORMULA | SUBTOTAL`), `glFrom`, `glTo`, `formulaExpr`, `businessAreaFilter`

**Core Org & Master Data Tables**
- `Company` (`_Company`), `BusinessArea` (`_BA`), `Location` (`_Location` + `_NPWP` merged with billing address), `Plant` (`_Plant`), `StorageLocation` (`_StorageLocation`), `GlAccount` (`GL_Account` 5-level CoA + bank metadata for `1001/1003/2021/2037`) + `GlAccountCostCenter` (`GL_Account_CC`), `FunctionalArea`, `CostCenter`, `InternalOrder`, `OverheadSplit` (`BiayaGen` — validates sum = 100%), `LimitPrice` (time-sliced `Decimal(22,4)`), `Country` (`countryRef` ISO-3), `Currency` + `CurrencyRate` (`rateType`: `D | A | K | C`, `rate`: `Decimal(18,8)` + rate log), `Bank`, `PaymentTerm`, `PurchasingOrg`, `PurchasingGroup`, `ShipTo`, `Signature` (object storage key), `Unit` (`unitRef`) + `UnitConversion` (`Decimal(18,6)`), `Domisili`, `PenaltyRule` (`Denda`), `Lookup`, `Vendor` (`Vendor_Code*` + 6 sub-tables: Location, Company, Bank, NPWP, DGT/SKB/SK, SpecialGL), `Material` (`Material_Code*` + ValuationClass + Plant/SLoc + UoM).

### Component Structure

```text
src/
├── app/
│   ├── (auth)/login/page.tsx
│   ├── (dashboard)/
│   │   ├── layout.tsx
│   │   ├── dashboard/page.tsx
│   │   ├── master-data/
│   │   │   ├── companies/page.tsx
│   │   │   ├── organization/page.tsx          # BA, Location/NPWP, Plant, SLoc
│   │   │   ├── coa/page.tsx                   # GL_Account, CC, FA, IO, BiayaGen
│   │   │   ├── currency/page.tsx              # Consolidated Currency & 4 Rate types (D/A/K/C)
│   │   │   ├── vendors/page.tsx               # Unified Vendor/Customer 7-tab CRUD
│   │   │   ├── materials/page.tsx             # Material catalog + 4-sheet Excel upload
│   │   │   ├── running-numbers/page.tsx       # Sequence templates + preview
│   │   │   └── references/page.tsx            # Bank, Country, Unit/Conv, PaymentTerm, Signatures, Lookup
│   │   └── settings/
│   │       ├── rbac/page.tsx                  # 4-layer Users/Groups/Roles/CustomRoles
│   │       ├── closing-periods/page.tsx       # SET01/04/05/06
│   │       ├── freeze-stock/page.tsx          # SETFS
│   │       ├── gl-set/page.tsx                # SET02
│   │       ├── bspl-set/page.tsx              # SET03/SET05 + unmapped GL diagnostics
│   │       └── system-config/page.tsx         # MD77 Setting
├── features/
│   ├── auth/
│   │   ├── LoginForm.tsx                      # AD/LDAP + local auth form
│   │   ├── authService.ts                     # ldapts + bcrypt + JWT HttpOnly cookies
│   │   └── rbacMiddleware.ts                  # 4-layer RBAC guard (Company + TCode + Role + Dimension)
│   ├── shell/
│   │   ├── AppShell.tsx                       # Responsive Sidebar + Topbar + Theme/i18n
│   │   ├── TCodeCommandPalette.tsx            # Ctrl+K quick jump
│   │   ├── CompanyContextSwitcher.tsx         # Multi-company filter
│   │   └── useTCodeNavigation.ts              # Keyboard shortcuts & menu lookup
│   ├── dashboard/
│   │   ├── DashboardOverview.tsx              # Post-login main entry point
│   │   ├── ActiveJobsWidget.tsx               # SSE live BullMQ job monitor
│   │   └── TaxAlertWidget.tsx                 # RunningNumberTax >=75% banner
│   ├── master-data/
│   │   ├── MasterDataTable.tsx                # Generic server-side TanStack Table + Excel import/export
│   │   ├── VendorFormDrawer.tsx               # 7-tab Vendor/Customer editor
│   │   ├── MaterialFormDrawer.tsx             # Material + Valuation + 4-sheet Excel import
│   │   ├── CurrencyRateManager.tsx            # Consolidated D/A/K/C rate entry + audit log
│   │   └── useMasterCrud.ts                   # Shared list/create/update/soft-delete hook
│   └── settings/
│       ├── RbacMatrixEditor.tsx               # 4-layer RBAC manager
│       ├── ClosingPeriodGrid.tsx              # Period open/close & exception manager
│       ├── BsplFormulaEditor.tsx              # BS/PL line editor + unmapped GL detector
│       └── runningNumberService.ts            # Atomic SELECT ... FOR UPDATE generator
```

### Required Components

- `LoginForm` & `authService` (AD/LDAP via `ldapts`, `bcrypt`, HttpOnly JWT) ⬜
- `rbacMiddleware` (4-layer enforcement: Admin/SPV, Group-Company-TCode CRUD, 21 Named Roles, Dimension Custom Roles) ⬜
- `AppShell`, `TCodeCommandPalette`, `CompanyContextSwitcher` ⬜
- `DashboardOverview`, `ActiveJobsWidget`, `TaxAlertWidget` ⬜
- `runningNumberService` (Atomic DB-locked sequence + alphanumeric rollover + template tokens) ⬜
- `RbacMatrixEditor` (`/settings/rbac`) ⬜
- `ClosingPeriodGrid`, `FreezeStockManager`, `GlSetEditor`, `BsplFormulaEditor` ⬜
- `VendorFormDrawer`, `MaterialFormDrawer`, `CurrencyRateManager`, `MasterDataTable` ⬜
- Paginated `/api/v1/lookups/*` endpoints (replacing `CallServer.asmx`) ⬜

### State Management Requirements

```typescript
interface MasterDataTableState<T> {
  // UI States
  isLoading: boolean;
  isDrawerOpen: boolean;
  isImportModalOpen: boolean;
  drawerMode: 'create' | 'edit' | 'view';

  // Data States
  rows: T[];
  totalCount: number;
  selectedRow: T | null;
  filters: {
    companyCode?: string;
    search: string;
    status: 'ALL' | 'ACTIVE' | 'INACTIVE';
    page: number;
    pageSize: number;
    sortBy?: string;
    sortDir?: 'asc' | 'desc';
  };

  // Form States
  isSubmitting: boolean;
  validationErrors: Record<string, string[]>;
  isDirty: boolean;
}

interface RbacSessionContext {
  userId: string;
  username: string;
  isAdmin: boolean;
  isSpv: boolean;
  permissionsByTCode: Record<
    string,
    { companies: string[]; v: boolean; a: boolean; e: boolean; d: boolean; p: boolean }
  >;
  namedRoles: string[];
  dimensionFilters: Record<string, Record<string, string[]>>; // tcode -> dimensionType -> values
}
```

## Acceptance Criteria

### Layout & Content

1. Login & Post-Login Flow
   - Unauthenticated visits to `/` or any dashboard page redirect to `/login`.
   - Successful authentication ALWAYS redirects to `/dashboard`.
   - Default theme is Light Mode; toggle switches smoothly to Dark Mode with persisted preference.
2. Navigation & T-Code Shell
   - Sidebar renders only authorized `TCodes` in exact `Parent`/`Ordinal` hierarchy.
   - `Ctrl+K` opens T-Code Command Palette from any screen and resolves T-Code directly to target route.
3. Master Data Standardization
   - Consolidates legacy 4 Currency Rate subfolders into one tabbed Currency Rate screen.
   - Merges `_Location` + `LocBillingAddress` + `_NPWP` into one unified Location master.

### Functionality

1. Authentication & Security (Dual-Compatible Coexistence)
   - [ ] AD/LDAP login binds via LDAPS (`wil.local`, `serojajayaagensi.local`) and maps AD error codes (`525`/`52e` invalid, `532`/`773` expired with portal link, `533` disabled, `775` locked).
   - [ ] Local auth queries existing `Users` table with additive nullable `PasswordHash` (`bcrypt` cost ≥ 12) + transparent upgrade from legacy `Users.Password` during WebForms coexistence; logs to `Login_logs`.
   - [ ] JWT stored in `HttpOnly`, `Secure`, `SameSite=Lax` cookies; zero user/admin trust from client payloads.

2. 4-Layer RBAC Enforcement & 100% `TCodes` Menu Parity
   - [ ] Reads exact SQL Server `TCodes` (`Active='A'`, `IsWeb=1 OR NULL`, `Parent`, `Ordinal`), `GroupAssignments` (`Coy`), `GroupTCodes` (`Activity` string `V/A/E/D/P`), `RolesSetting` (`RoleAs='U'|'G'`), and `Custome_Role`.
   - [ ] `src/lib/tcode-routes.ts` maps all legacy `TCodes.TCodeName` / `TCodes.Link` values to Next.js App Router paths (preserving `MLOC001`, `MD30`–`MD32`, `ACC/CustSupp*`, `Production/` & `PrdOwn/`, `AG05`) with Strangler-Fig fallback for unmigrated pages.
   - [ ] `IsAdmin` bypasses all T-Code, company, named-role, and `Custome_Role` checks; `IsSPV` manages non-admin users within shared companies.

3. Atomic SQL Server Running Numbers & System Controls
   - [ ] `runningNumberService.nextNumber()` uses SQL Server `SELECT ... WITH (UPDLOCK, ROWLOCK, HOLDLOCK)` / `UPDATE ... OUTPUT INSERTED.*` inside a transaction for zero race conditions without altering legacy table schema.
   - [ ] Supports alphanumeric prefix rollover (`"" -> A -> ... -> Z -> ZA`), all template tokens (`@COY`, `@TC`, `@TT`, `@LP`, `@LN`, `@AT`, `@Y2`, `@Y4`, `@MONTH`, `@MMRoman`), and Global/Yearly/Monthly reset scopes.
   - [ ] `ClosingModul`, `ExcClosingModul`, `ClosingPlantModul`, `ClosingTaxModul`, and `FreezeStock` (`FSSet`) expose shared server guard functions consumed by Phases 2–6.
   - [ ] `BiayaGen` enforces exact 100.0000% overhead split validation; `BSPLSet` includes unmapped-GL diagnostics.

4. Core Master Data & Lookups
   - [ ] CRUD + soft-delete + `HasTransaction` delete guard implemented for all Org, CoA, Vendor (7 tabs), Material (4-sheet Excel upload), Currency, Bank, Unit/Conversion, Signature (MinIO upload), and Lookup entities.
   - [ ] Debounced, paginated `/api/v1/lookups/*` endpoints replace `CallServer.asmx` WebMethods.

### Navigation Rules

- Direct URL access to a T-Code route without `V` permission renders HTTP `403 Forbidden` page with back-to-dashboard action.
- Navigating away from a dirty master form prompts unsaved-changes confirmation.
- Logging out clears HttpOnly cookies, revokes refresh token in Redis, logs `LOGOUT`, and redirects to `/login`.

### Error Handling

- AD/LDAP unreachable falls back cleanly with clear network/timeout error without leaking LDAP bind credentials.
- Duplicate business key (e.g., Company/GL/Vendor/Material code) returns `409 Conflict` mapped directly to the offending form field.
- Excel import row failures never partially corrupt valid rows (transactional all-or-nothing or explicit row-error download).

## Modified Files

```text
application/
├── prisma/
│   ├── schema.prisma ⬜
│   └── seed.ts ⬜
├── src/
│   ├── app/(auth)/login/page.tsx ⬜
│   ├── app/(dashboard)/layout.tsx ⬜
│   ├── app/(dashboard)/dashboard/page.tsx ⬜
│   ├── app/(dashboard)/master-data/**/page.tsx ⬜
│   ├── app/(dashboard)/settings/**/page.tsx ⬜
│   ├── app/api/auth/**/route.ts ⬜
│   ├── app/api/v1/master-data/**/route.ts ⬜
│   ├── app/api/v1/settings/**/route.ts ⬜
│   ├── app/api/v1/lookups/**/route.ts ⬜
│   ├── features/auth/* ⬜
│   ├── features/shell/* ⬜
│   ├── features/dashboard/* ⬜
│   ├── features/master-data/* ⬜
│   ├── features/settings/* ⬜
│   └── lib/{prisma,auth,rbac,decimal,excel,storage,queue}.ts ⬜
└── docker-compose.yml ⬜
```

## Status

🟩 COMPLETED

1. Setup & Configuration
   - [x] Initialize Next.js (App Router, TypeScript), Tailwind CSS, AntD, `next-intl`, Prisma (`provider = "postgresql"` targeting `IDSYS_REV` via `.env` `DATABASE_URL`), Redis/BullMQ, MinIO
   - [x] Author Phase 1 Prisma schema (Auth, RBAC, Settings, RunningNumber, Org & Core Masters) with audit + soft-delete extension and push schema to `IDSYS_REV`
   - [x] Build & execute idempotent `prisma/seed.ts` creating superuser `admin` (`isAdmin: true`, full access to all modules/TCodes/companies/roles, `bcrypt` password from `SEED_ADMIN_PASSWORD`), plus 42 `TCodes`, 21 `Roles`, `GLSet` keys, and 4 companies

2. Layout Implementation
   - [x] Build Login page (`(auth)/login`) with AD/local handling and `/dashboard` redirect
   - [x] Build responsive `AppShell` (Sidebar, Topbar, Dark/Light toggle defaulting light, `EN`/`ID` switcher)
   - [x] Build `TCodeCommandPalette` (`Ctrl+K`) and `DashboardOverview`

3. Feature Implementation
   - [x] Implement `authService` (`bcryptjs` + JWT HttpOnly cookies + AD error mapper + `LoginLog`)
   - [x] Implement 4-layer `rbacMiddleware` and `/settings/rbac` management UI
   - [x] Implement atomic `runningNumberService` (`SELECT ... FOR UPDATE` + alpha rollover) and `/master-data/running-numbers`
   - [x] Implement System Controls (`ClosingModul`, `ClosingTax`, `FreezeStock`, `GLSet`, `BSPLSet`)
   - [x] Implement Core Masters (`_Company`, Org hierarchy, CoA, Currency/Rates, Vendors, Materials, Vessels)

4. Testing
   - [x] Unit tests for `runningNumberService` rollover/formatting, AD error mapping, and `terbilang`
   - [x] TypeScript strict check (`tsc --noEmit`) & Next.js production build verified

## Dependencies

- `IDSYS-000` (Phase 0 DDL export, PostgreSQL `IDSYS_REV` connectivity, Docker stack)
- LDAPS connectivity / Entra ID credentials for `wil.local` and `serojajayaagensi.local`
- MinIO/S3 bucket setup for `_Signatures` and company `Logo/`

## Related Stories

- `IDSYS-000` (Master Blueprint & Phase 0 Prerequisites)
- `IDSYS-002` (Phase 2 — consumes RBAC, `ClosingModul`, `GLSet`, `BSPLSet`, `RunningNumber`, CoA, Currency)
- `IDSYS-003` (Phase 3 — consumes `ClosingTaxModul`, `Location`/`NPWP`, `Vendor_NPWP`, `Country`/`Unit`)
- `IDSYS-004` (Phase 4 — consumes `FreezeStock`, `Vendor`, `Material`, `Plant`/`SLoc`, `LimitPrice`)

## Notes

### Technical Considerations

1. **Zero Static Mutable State:** Replace legacy `static` fields in `Users/FormEntry`, `Group/FormEntry`, and `Site.Master` with pure server functions and request-scoped JWT claims.
2. **Atomic SQL Server Sequence Generation:** Execute `SELECT ... WITH (UPDLOCK, ROWLOCK, HOLDLOCK)` inside a short `mssql` transaction so `RunningNumber*` / `RunningNumber_Tax` / `RunningNumber_WHT*` never collide under concurrency without breaking legacy schema.
3. **`VARCHAR` vs `NVARCHAR` Plan Safety:** Legacy SQL Server tables (`Journal`, `Material_Doc`, `ST_Invoice`) use `VARCHAR`. Use `mssql` with explicit `sql.VarChar` bindings on hot queries where Prisma's default `NVARCHAR` parameters cause index scans.
4. **Zero-DDL Local Auth Compatibility:** Use existing `Users.Password` column as-is without adding new columns or altering DB tables; verify `bcrypt` hashes (`$2*`) or legacy encrypted values via `LEGACY_TRIPLE_DES_KEY` env var during WebForms coexistence.
5. **BigInt JSON Serialization:** Existing SQL Server PKs (`Uniq BIGINT IDENTITY`) serialize safely via `src/lib/bigintJson.ts` across all Next.js API routes.
6. **SQL Server Secret Hygiene:** Store `DATABASE_URL` (`sqlserver://10.200.200.135:1433;database=IDSYS_USJ_QA;...`) strictly in untracked `.env` / secret vault. Never commit credentials or run destructive `prisma migrate` against `IDSYS_USJ_QA`.

### Business Requirements

- Preserve exact SAP-style T-Code familiarity (`MD39`, `MD45`, `SET01`, `ACC07`, etc.) so finance and operations users require minimal retraining.
- Enforce supervisor boundary: `IsSPV` can only create/edit non-admin users belonging to companies the supervisor is authorized to access.
- Maintain `HasTransaction` protection so master records with historical postings can only be deactivated, never deleted.

### API Integration

#### Type Definitions

```typescript
export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  user: {
    id: string;
    username: string;
    fullName: string;
    isAdmin: boolean;
    isSpv: boolean;
    locale: 'en' | 'id';
  };
  authorizedCompanies: Array<{ code: string; name: string; currency: string }>;
  redirectTo: '/dashboard';
}

export interface RunningNumberRequest {
  companyCode: string;
  docType: string;
  transactionDate: string; // ISO date
  tokens?: Record<string, string>; // @TC, @TT, @LP, @LN, @AT
}

export interface RunningNumberResult {
  documentNumber: string;
  alphaPrefix: string;
  sequence: number;
  periodKey: string;
}

export interface ClosingCheckRequest {
  companyCode: string;
  businessArea?: string;
  plantCode?: string;
  glAccountCode?: string;
  locationCode?: string;
  moduleType: 'INV' | 'MNT' | 'TRADE' | 'NONTRADE' | 'VATIN' | 'VATOUT' | 'TB';
  postingDate: string;
}
```

### Mock Implementation

#### Mock Server Configuration

```typescript
// filepath: mocks/stub.ts
export const phase1Mocks = [
  { endPoint: '/api/auth/login', method: 'POST', json: 'auth-login-success.json' },
  { endPoint: '/api/auth/me', method: 'GET', json: 'auth-me-rbac.json' },
  { endPoint: '/api/v1/master-data/vendors', method: 'GET', json: 'vendors-list.json' },
  { endPoint: '/api/v1/settings/closing-periods', method: 'GET', json: 'closing-periods.json' },
];
```

#### Mock Response

```json
// filepath: mocks/responses/auth-me-rbac.json
{
  "status": "SUCCESS",
  "data": {
    "userId": "usr_01",
    "username": "finance.mgr",
    "fullName": "Budi Santoso",
    "isAdmin": false,
    "isSpv": true,
    "authorizedCompanies": [
      { "code": "USDA", "name": "PT Usaha Semesta Duta Abadi", "currency": "IDR" },
      { "code": "SJA", "name": "PT Seroja Jaya Agensi", "currency": "IDR" }
    ],
    "namedRoles": ["WHT", "PAY-CHECKER", "VENDOR_ALL_TAB"],
    "menus": [
      { "tcodeName": "ACC07", "titleEn": "Manual Journal", "titleId": "Jurnal Manual", "routePath": "/accounting/journals" },
      { "tcodeName": "SET01", "titleEn": "Closing Period", "titleId": "Tutup Periode", "routePath": "/settings/closing-periods" }
    ]
  }
}
```

### State Management Flow

```mermaid
sequenceDiagram
    participant U as User
    participant UI as Login / Shell
    participant Auth as Auth API
    participant AD as AD LDAP / Bcrypt
    participant Redis as Redis RBAC Cache
    participant DB as Prisma DB

    U->>UI: Submit credentials
    UI->>Auth: POST /api/auth/login
    Auth->>DB: Load User (useAd, adDomain, isActive)
    alt useAd = true
        Auth->>AD: LDAPS Bind (wil.local / serojajayaagensi.local)
    else Local account
        Auth->>AD: bcrypt.compare(password, passwordHash)
    end
    Auth->>DB: Compile 4-layer RBAC + write LoginLog
    Auth->>Redis: Cache RBAC profile
    Auth-->>UI: Set HttpOnly JWT cookies + 200 { redirectTo: '/dashboard' }
    UI->>U: Redirect to /dashboard + load T-Code menu
```

### Custom Hook Implementation

```typescript
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { MenuNode } from '@/features/shell/types';

export function useTCodeNavigation(menus: MenuNode[]) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const filteredMenus = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return menus.slice(0, 20);
    return menus.filter(
      (m) =>
        m.tcodeName.toLowerCase().includes(q) ||
        m.titleEn.toLowerCase().includes(q) ||
        m.titleId.toLowerCase().includes(q)
    );
  }, [menus, query]);

  const navigateToTCode = (routePath: string) => {
    setIsOpen(false);
    setQuery('');
    router.push(routePath);
  };

  return { isOpen, setIsOpen, query, setQuery, filteredMenus, navigateToTCode };
}
```

## Testing Requirements

### Integration Tests (Target: 80% Coverage)

1. Core Functionality Tests

```typescript
describe('Auth, RBAC & RunningNumber Core', () => {
  it('should authenticate AD user and map expired password code 532/773 to portal guidance', async () => {
    // Mock ldapts error 532 and verify user-friendly response
  });

  it('should enforce company + TCode CRUD + CustomRole Plant/BA filtering on API queries', async () => {
    // Verify non-admin user cannot view or mutate records outside assigned Coy/Plant/BA
  });

  it('should generate 100 unique sequential running numbers concurrently with alpha rollover Z -> ZA', async () => {
    // Promise.all 100 nextNumber calls and assert zero duplicates and exact rollover
  });
});
```

2. Responsive Tests

```typescript
describe('Master Data & Shell Responsiveness', () => {
  it('should render Vendor 7-tab drawer smoothly across desktop, tablet, and mobile viewports', async () => {
    // Verify tab overflow scrolling and form stacking
  });
});
```

3. Edge Cases

```typescript
describe('Master Data Guard Edge Cases', () => {
  it('should block soft-delete when HasTransaction returns true', async () => {
    // Expect 409 Conflict with referencing modules list
  });

  it('should reject BiayaGen overhead split when total percentage != 100.0000', async () => {
    // Expect 422 Unprocessable Entity
  });
});
```

### Performance Tests

1. Event Performance

```typescript
describe('Lookup & RBAC Performance', () => {
  it('should resolve cached 4-layer RBAC check in under 5ms p95', async () => {
    // Benchmark Redis-backed RBAC middleware
  });
});
```

2. Resource Management

```typescript
describe('Keyboard Listener Cleanup', () => {
  it('should unregister global Ctrl+K listener on unmount', async () => {
    // Verify removeEventListener called on unmount
  });
});
```

### Test Environment Setup

```typescript
beforeEach(() => {
  // Seed test companies (USDA, SJA), users (admin, spv, standard), TCodes, and reset Redis RBAC cache
});
```

### Accessibility Tests

```typescript
describe('Login & RBAC Matrix Accessibility', () => {
  it('should announce validation errors with aria-live and label all CRUD matrix checkboxes', async () => {
    // Verify screen reader labels for V/A/E/D/P checkboxes per TCode row
  });
});
```
