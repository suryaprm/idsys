# IDSYS (WSYS) Legacy Application Analysis & Next.js Revamp Blueprint

> **Purpose:** Complete technical, functional, data, security, and architectural analysis of the legacy ASP.NET WebForms **IDSYS (`WSYS`)** Accounting, Tax & Maritime ERP application to guide a clean revamp into a modern **Next.js (App Router, TypeScript)** application **running directly against the existing Microsoft SQL Server database with 100% existing menu parity**.

### Confirmed Revamp Decisions (Locked)
1. **Existing SQL Server Database (No DB Engine Migration):** Retained as-is due to large historical data volume. Next.js connects directly to the existing Microsoft SQL Server (`10.200.200.135`, QA catalog `IDSYS_USJ_QA`; pooling enabled) via **Prisma (`sqlserver` provider) + `mssql` (tedious)** — **PostgreSQL / MySQL migration is out of scope**. Credentials must be stored in `.env` / secret manager (never hardcoded in code or repo).
2. **100% Existing Menu Parity:** All active business menus registered in the existing `TCodes` table are **preserved** with the exact same parent/child hierarchy, ordering, T-Code shortcuts, and RBAC rules so users experience zero workflow disruption. Only non-menu security hazards (`Cmd.aspx`, `Desktop/UploadFiles.aspx`) and unused backup/test files (`*.Old.aspx`, `Test.rpt`) are excluded.
3. **Side-by-Side Coexistence (Strangler-Fig):** Because both legacy WebForms and the new Next.js app share the same SQL Server database and `TCodes` metadata, modules can be revamped and rolled out incrementally without data migration downtime.

---

## 1. Executive Summary & Application Profile

**IDSYS (`WSYS`)** is a large-scale enterprise Accounting, Indonesian Tax, Supply Chain, and Maritime Operations ERP built on **ASP.NET WebForms (.NET Framework 4.8, C#)** and **Microsoft SQL Server**, deployed across Wilmar shipping, agency, and trading entities (e.g., `USDA`, `SJA`, `USJ`, `GNP`).

### Scale & Footprint (Scanned Codebase)
| Metric | Count / Size | Notes |
|---|---:|---|
| WebForms Pages (`.aspx`) | 1,705 total (~580+ in active app modules) | Remainder includes vendor/UI assets & legacy duplicates (`IndexOld`, `FormEntry.Old`, `Create/Edit/Details`) |
| C# Source Files (`.cs`) | 1,446 | Includes massive procedural helpers: `Models/SQL.cs` (2.7 MB), `Utility/UJP.cs` (853 KB), `Models/Costing.cs` (774 KB), `Utility/UUtils.cs` (681 KB), `Models/CostingNT.cs` (542 KB), `Utility/UList.cs` (507 KB), `MyHub.cs` (250 KB) |
| Crystal Reports (`.rpt`) | 97–101 | Across `MT/` (34), `ACC/` (32), `Agency/` (16), `ShipRepair/` (10), `Chartering/` (5) |
| Excel Templates (`.xlsx`) | 58+ active | 31 upload templates (`Templates/`), 20 bank giro/cheque templates (`MT/PPV/Templates/`), 7 WHT/Coretax templates (`ACC/WithholdingTax/`), plus AR & Vendor templates |
| Database Tables Referenced | ~443 unique tables | Primary SQL Server DB + cross-DB integrations (`BASSnet`, `SRS`, legacy `WilmarSys`) |
| External Integrations | 10+ | Active Directory (LDAP), MS Graph Mail (via PowerShell), SMTP, LINE Bot, HRSystem Crew API, BASSnet SQL, SRS DB/API, WBNET Weighbridge SOAP, MAP/Desktop Background APIs |

### Architectural Drivers for Next.js Revamp
1. **Severe Technical Debt & Maintainability Risk:** Monolithic 100 KB–753 KB code-behind pages (e.g., `MT/Invoice/Form.aspx.cs` is 753 KB), duplicated folders/reports, and ~4,869 raw `SQL.GetDataTable` calls with business rules buried inside DAL interceptors.
2. **Critical Security Vulnerabilities:** Pre-auth SQL injection, unauthenticated RCE (`Cmd.aspx`), PowerShell command injection (`UMail.cs`), hardcoded production DB/AD/Azure secrets in source control, reversible TripleDES password encryption, path traversal in file upload, and static mutable state leaking data across concurrent users.
3. **Windows/IIS Lock-in:** Reliance on Crystal Reports runtime, Windows-only `Microsoft.ACE.OLEDB`/`Jet.OLEDB` Excel drivers, `powershell.exe` for MS Graph mail, and local disk paths (`E:/Crew_Attachment/`, `D:/psi.ps1`, `~/Temp/`, `~/RCOSTING/`).
4. **Data Integrity Risks:** Financial amounts stored as SQL Server `FLOAT` (binary floating-point rounding drift), race-prone running-number generation without row locks, flat unnormalized `Journal` table, and fire-and-forget `Task.Run` batch jobs.

---

## 2. Legacy Stack vs. Target Next.js Stack

Aligned with workspace engineering guidelines (`.github/instructions/myinstructions.instructions.md`) and containerization goals:

| Layer | Legacy Stack (`WSYS`) | Target Next.js Stack | Migration Notes |
|---|---|---|---|
| **Framework / Runtime** | ASP.NET WebForms (.NET 4.8, IIS) | **Next.js (App Router, TypeScript)** + Node.js LTS | Feature-based folder structure (`src/features/<domain>`), functional components, RSC + Server Actions / Route Handlers. |
| **UI & Styling** | Bootstrap 3, jQuery 1.10, AjaxControlToolkit, Select2 3.5, `jquery.stickysort`, `jquery.number`, `jquery.mask` | **Tailwind CSS** + **Ant Design** or **MUI** (customized), **TanStack Table** | Minimalistic responsive UI, dark/light toggle (default light), post-login redirect to Dashboard, SAP-style T-Code quick-jump command palette (`Ctrl+K`). |
| **i18n** | Hardcoded mixed English/Indonesian labels, `en-GB` globalization | **`next-intl`** | Supports bilingual EN/ID UI and localized documents (e.g., Dunning Letters EN/ID, Indonesian *Terbilang*). |
| **Auth & Session** | Forms Auth cookie + custom `Users` table + AD/LDAP + TripleDES reversible passwords + `InProc` Session (`Timeout=360000`) | **JWT / HttpOnly Secure Cookies** (`jsonwebtoken` / Auth.js) + **`bcrypt`** (local) + **LDAP (`ldapts`) / Entra ID (OIDC)** | Remove unused ASP.NET Identity LocalDB (`DefaultConnection`). Stateless/Redis-backed sessions. |
| **ORM & Database** | Raw ADO.NET (`SQL.cs`, `WTable`), LINQ-to-SQL (`DataCrew.dbml`), EF6 (unused), SQL Server | **Prisma ORM (`sqlserver` provider)** + **`mssql` (tedious)** on **existing Microsoft SQL Server** (`IDSYS_USJ_QA`) | Database-first (`prisma db pull`); preserves all existing tables, SPs, functions & triggers. Use `decimal.js` in TS for financial math and `mssql` for SPs/bulk/session-context triggers (see §6). |
| **Real-Time & Batch Jobs** | SignalR 2.3 (`MyHub.cs`), `Task.Run`, HTTP-polled cron `.aspx` endpoints | **BullMQ (Redis)** worker service + **SSE / WebSockets** for progress | Replaces `Background_Jobs` table polling, `MyHub.cs` locks, and unauthenticated cron `.aspx` pages. |
| **Reports & PDFs** | 97 Crystal Reports (`.rpt`), `iTextSharp`, `PDFsharp`, `UExtractor`, `Ionic.Zip` | **FastReport** (per workspace guidelines, from Figma/image templates) and/or **Playwright/Puppeteer** HTML-to-PDF + **`pdf-lib`** + **`pdf-parse`** + **`archiver`** | Consolidate 97 `.rpt` files (many duplicates) into ~25–30 parameterized templates with dynamic logo/letterhead/signature overlays. |
| **Excel & XML (Coretax)** | `ACE.OLEDB` / `Jet.OLEDB` (Windows-only), `EPPlus`, `ClosedXML`, `OpenXml`, `XmlDocument` | **`ExcelJS`** (exports, styled bank/Coretax templates, protection) + **`SheetJS`/`ExcelJS`** (uploads) + **`xmlbuilder2`** (Coretax XSD XML) | Eliminates Windows OLEDB dependency for Linux Docker deployment. |
| **Email & Messaging** | `powershell.exe` + `Connect-MgGraph`, `SmtpClient`, custom HTTP LINE bot | **`@microsoft/microsoft-graph-client`** + **`@azure/identity`**, **Nodemailer** (SMTP fallback), **React Email**, typed LINE Bot client | Eliminates PowerShell spawning and temp `.ps1` files. |
| **File Storage** | Local `~/Attachment/`, `E:/Crew_Attachment/`, `~/Signatories/`, `~/Logo/`, `~/Temp/`, `~/RCOSTING/` | **S3-compatible Object Storage** (MinIO / Azure Blob / S3) | Authenticated pre-signed URLs; removes public `~/Temp/` exposure and `Desktop/UploadFiles.aspx`. |
| **Deployment** | Windows Server IIS + local scripts | **Docker & Docker Compose** (Next.js app + Worker + Redis + MinIO → external SQL Server) | 100% environment-variable driven configuration (`DATABASE_URL`, secrets vault); connects to existing SQL Server instance (`10.200.200.135`). |

---

## 3. System Architecture Overview

```mermaid
flowchart LR
    subgraph Clients
        Web["Next.js Web UI\n(Tailwind + AntD/MUI + T-Code Search)"]
        WB["Weighbridge Terminals\n(WBNET REST/SOAP Adapter)"]
        MailGW["Email Approval\n(Signed Web Link / Webhook)"]
    end

    subgraph NextJS["Next.js App & API Layer"]
        Auth["Auth & RBAC Middleware\n(AD/LDAP + bcrypt + T-Code/Company/Custom Role)"]
        CoreAPI["Domain Services\n(ACC, Tax/Coretax, MT, Ops, Release)"]
        DocAPI["Reporting & Export API\n(FastReport / PDF / ExcelJS / Coretax XML)"]
    end

    subgraph Workers["Background Workers (BullMQ + Redis)"]
        CalcW["Month-End & Costing Worker\n(Trade/NT Costing, TB, Forex, Asset Depr, Aging)"]
        SyncW["Integration Sync Worker\n(BASSnet, SRS, HRSystem, AutoBlock, Resend)"]
        MailW["Notification Worker\n(MS Graph SDK, SMTP, LINE Bot)"]
    end

    subgraph Storage["Data & Storage"]
        DB[("Existing SQL Server\n(IDSYS_USJ_QA @ 10.200.200.135)")]
        Obj[("Object Storage\n(Attachments, Logos, Signatories, Exports)")]
    end

    Web --> Auth --> CoreAPI
    Web --> Auth --> DocAPI
    WB --> CoreAPI
    MailGW --> CoreAPI
    CoreAPI --> DB
    CoreAPI --> Obj
    CoreAPI --> Workers
    Workers --> DB
    Workers --> Obj
```

---

## 4. Core Platform, Navigation, Auth & Authorization

### 4.1 Dynamic Menu & T-Code Navigation (100% Menu Parity)
- `Site.Master` dynamically builds the navbar from SQL table `TCodes` (`Active = 'A'`, `IsWeb = 1 OR NULL`, hierarchical via `Parent` + `Ordinal`), cached in `Session["SES_MENUS"]`.
- Includes an **SAP-style T-Code quick-jump box** (`TextBoxTCODE`) that resolves `TCodeName` → `Link`.
- **Next.js Equivalent (Strict Parity):**
  - Read the exact same `TCodes` table (`Active = 'A'`, `Parent`, `Ordinal`) filtered by `GroupAssignments` + `GroupTCodes` so **every existing menu and submenu remains intact**.
  - Maintain a typed **T-Code / Legacy-Link Route Resolver** (`src/lib/tcode-routes.ts`) that maps existing `TCodes.Link` values (e.g., `ACC/ManualJournal/Index` → `/acc/manual-journal`) without breaking legacy `TCodes.Link` rows while WebForms is still live.
  - Keep the **SAP-style T-Code Quick-Jump** prominently in the top header + `Ctrl+K` Command Palette.

### 4.2 Authentication Flow
- **Legacy (`Account/Login.aspx.cs`):** Checks `Setting['isEnableAD']` and `Users.Use_AD`.
  - **AD/LDAP path:** Binds `LDAP://{ADDomain}` (`wil.local` for USDA, `serojajayaagensi.local` for SJA), maps hex AD error codes (`525`/`52e` invalid, `532`/`773` expired → password portal links, `533` disabled, `775` locked).
  - **Local path:** Decrypts `Users.Password` (TripleDES-ECB, static key `"wilmarKey"`) and compares plaintext.
  - Logs `"LOGIN"`/`"LOGOUT"` and every page hit to `Login_logs`.
- **Multi-Company Scoping:** No global switcher at login. Authorized companies are derived per user + T-Code from `GroupAssignments` (`Coy`) joined to `GroupTCodes` (or all `_Company` rows for `IsAdmin`). Every list query filters by `Coy IN (...)`.
- **Next.js Equivalent:** Support AD/LDAP (or Azure Entra ID SSO) + local login against existing `Users` table. During parallel coexistence with WebForms, add a non-breaking nullable `PasswordHash` (`NVARCHAR`) column for `bcrypt` while retaining read compatibility with legacy `Users.Password` (auto-upgrading to `PasswordHash` on first Next.js login; drop legacy TripleDES column only after WebForms retirement). Redirect straight to `/dashboard` after login and enforce per-company authorization (`Coy IN (...)`) on every API call.

### 4.3 Multi-Layer RBAC Model
Authorization has **four layers** that must be modeled cleanly in the rewrite:
1. **Superuser / Supervisor Flags (`Users`):** `IsAdmin` (bypasses all checks), `IsSPV` (can manage non-admin users within shared companies).
2. **Group → Company → T-Code CRUD Matrix (`Groups`, `GroupAssignments`, `GroupTCodes`):**
   - Activity flags stored as characters in `GroupTCodes.Activity`: `V` (View), `A` (Add/Copy), `E` (Edit/Approve/Post/Termin/UpdateRate/Agency billing actions), `D` (Delete/Reverse/FlagDel), `P` (Print).
   - Enforced at page load (`BasePage.OnLoad`) and record level (`FormEntry` checks `row.Coy`).
3. **Named Feature Roles (`Roles`, `RolesSetting`):** Assigned to user (`RoleAs='U'`) or group (`RoleAs='G'`). ~21 built-in roles: `MCP` (Mark Complete), `EPPR` (Edit Price PR), `WHT` (Update WHT No), `UPV` (Update Posted Voucher), `BASS-MASTER`, `BASS-INVOICE`, `BASS-JOURNAL`, `RLS_Com`, `PAY-CREATOR`, `PAY-CHECKER`, `AGC-OPR`, `AGC-AR`, `Vendor-Tax`, `VENDOR_ALL_TAB`, `Tax-Lock`, `TAX-FLAG-DELETE`, `ASM` (Allow Stock Minus), `UPL-MDM`, `UPL-TAX`, `DELETE_UNIT_CONVERTION`, `COST-LOG`.
4. **Dimension / Object-Level Restrictions (`Custome_Role`, `Custome_Role_Type`):** Restricts specific users/groups by `COY` + `Tcode` across dimensions such as Plant (`C2`), Business Area (`C8`), Reports (`C3-ACC`, `C3-MT`, `C3-OTHERS`), Movement Types (`_MVT`), Purchasing Org, Location, Storage Location.

---

## 5. Complete Functional Module Breakdown

### 5.1 Accounting & Finance (`ACC/` — 123 Pages, 32 `.rpt`)
Core engine spans `Models/Journal.cs`, `Utility/UUtils.cs` (`CreateJournalData`), `Utility/UJP.cs` (852 KB: `SaveInvoiceV2/V3`, `SavePaymentReceipt`, `SaveRecurring`, `CalculateRecurring`, `GENJournalTransit`), `Models/TB.cs`, `Models/Forex.cs`, and `MyHub.cs`.

| Area | Legacy Pages & T-Codes | Core Business Logic & Rules | Complexity |
|---|---|---|---|
| **Core Journal Engine** | `Utility/UUtils.cs`, `UJP.cs`, `Models/Journal.cs` | Validates BA/Plant/CC/IO/GL blocks, enforces Debit=Credit, resolves default CC/FA, multi-currency conversion (Doc, Local, Group CCY), checks period closing (`ClosingModul`/`ExcClosingModul`). | **High** |
| **Manual & Recurring Journals + Inquiry** | `ACC/ManualJournal/*` (`ACC07`), `ACC/Recuring/*` (`ACC08`), `ACC/InquiryLedger/*` (`ACC13`) | Normal GL, Vendor special GL, Asset, Material/Purchase lines; Period 13+ adjustments; mass reversal (`MC{Coy}{yy}{seq}`) blocked if cleared in `Clearing`; Excel upload; `DebitNote.rpt` PDF; `Recurring_List` scheduled via PNC (`Doc='RCR'`). | **High** |
| **Trial Balance & Financial Statements** | `ACC/TB2`, `ACC/TrialBalance` (`ACC01`), `ACC/Reports/AdvancedTB` (`ACC9999`), `ACC/BS`, `ACC/PL`, `ACC/BSPLReport/*` (`ACC1001`–`1006`) | `TB.Calculate2` rebuilds `GL_Account_Balance` (Period 13+, Jan P&L reset for GL `>=40000000` & `Include_RE='Y'` rollover into Retained Earnings `GLSettingCode.RE`). `BSPLReport` evaluates formula-driven layouts (`BSPLSet`, `BSPLSet_Vessel` with `BA='SPI'` & voyage/time-charter `%800` splits, `NCalc`). Keep all active `TCodes` menu entries backed by shared reusable TB/BSPL components. | **High** |
| **Cash/Bank, Clearing, Offset & Dunning** | `ACC/PaymentReceipt/*` (`ACC11`), `ACC/Cashbank/Report` (`ACC981`), `ACC/Clearing/*` (`ACC18`), `ACC/Vendor/*` (`ACC02`), `ACC/Offset`, `ACC/DunningLetter/*` (`ACC22`/`MD73`) | Direct `P`/`R` journals; Cash/Bank daily recon (prefixes `1000/1001/1003/2021/2037`). Open-item matching (`Clearing` `Doc='CLR'`) with partial/full match, charge-of-difference write-off, **realized FX gain/loss** (`GL_Forex_RGAIN/RLOSS`) & rounding; async `Auto1`. Vendor offset (`Doc='OFF'`). Overdue AR Dunning Letters (Excel import, e-sign, 4 ID/EN `.rpt` PDFs). | **High** |
| **Forex Deals & Unrealized Revaluation** | `ACC/ForeignExchange/*` (`ACC20`), `Models/Forex.cs` | FX deals (`Doc='FE'`, `ForeignExchange.rpt` Fixture Note). Month-end unrealized FX (`Doc='FEU'`): revalues open foreign items at `RateType.Closing`, posts zero-doc-currency local adjustments to `GL_Forex_{Def}GAIN/LOSS`, auto-reverses on Day 1 of next month if `IsReversedNextMonth=true`. | **High** |
| **Period-End Batch Cockpit (`PNC`) & Auto-Costing** | `ACC/PNC/*` (`ACC14`/`ACC19`), `ACC/AutoCostingRules/*` (`MD74`/`ACC22`), `MyHub.cs` | Runs 8+ batch jobs (simulate vs post): `PFA`/`ARC` (Asset Depr), `PFEU` (Unrealized FX), `CC`/`CCNT` (Trade/Non-Trade Costing), `CCBG` (Biaya General split), `CCBAJ` (Inter-BA adjustment), `RCC` (DP/GR Auto-Reclass), `ALC`/`SHTC` (Production/Shutdown cost allocation), `RCR` (Recurring). | **High** |
| **Settlement Rules & Pricing** | `ACC/SettlementRule/*` (`ACC141`), `ACC/ChangePrice/*` (`ACC142`), `ACC/BorrowPrice` (`MD69`), `ACC/MarketPrice` (`MD70`), `ACC/Material` (`ACC03`) | Capitalizes Project WIP (`Project_Master/Detail`) to Fixed Assets or Cost Centers (`Doc='SR'/'TRF'`). `ChangePrice` (`Doc='CPR'`) posts inventory revaluation journals. Monthly borrow/market price tables used by costing fallback. | **High** |
| **Aging (PSAK), AR Flow, COGS, MAP & Mandiri MCM** | `ACC/Reports/*` (`ACC9992`–`9999`, `AR001`–`002`, `MT991`–`993`, `ACC1000`) | 3,385-line PSAK Aging (`m_psak*`, GI/IR vendor aging, FX valuation), AR Flow (`ARSet`), COGS vs Invoice, MAP/MCB analytics, Payment Status, and **Mandiri Cash Management (`MCM1`–`MCM3`)** vendor bank & payment batch exports (`.xlsx` / encrypted `.csv`, `MCM_Log`). | **High** |

### 5.2 Indonesian Tax & DJP Coretax Compliance (`ACC/Tax`, `ACC/WithholdingTax`, `MT/PIV`, Tax Masters)
Critical regulatory domain — must preserve exact Indonesian DJP rules during rewrite:

- **VAT / PPN & Faktur Pajak (`ACC/Tax/*`, `ACC15`, `Utility/Coretax.cs`):**
  - Supports VAT In (`PM`) and VAT Out (`PK`), transaction codes (`01`–`09`), doc codes (`NP`, `NPO`, `FR`, `PIB`), Revisions (*Pengganti* — validated via last 13 digits in `Coretax.cs`), Cancellations, Down Payment deductions (`Tax_Detail_DP`), Unimposed VAT, and BUMN-collected VAT.
  - **PMK 131/2024 DPP Nilai Lain (`VAT_Rate` + `UUtils.GetVATRateV2`):** Supports fractional `DPP` (`11/12`) and `Rate` (`12%`) — `OtherTaxBase = ROUND((11/12) * TaxBase, 0)`, `VAT = ROUND(11% * TaxBase, 0)`.
  - **NPWP / NITKU Validation:** Time-sliced via `NPWP_CUTOFF` (15-digit legacy / 16-digit NIK) and `NITKU_CUTOFF` (22-digit NPWP + branch ID), plus `KPP` + `KPP_Company` branch NITKU mapping.
  - **Exports & PDFs:**
    - **DJP Coretax XML (`TaxInvoice.xsd`):** `GenerateXML2` outputs `<TaxInvoiceBulk>` using `_Company.NPWP`/`NITKU`, `Vendor_NPWP.NITKU`, `Country.Country_Ref` (ISO-3), `Tax_KodeBarang_Master`, `Unit_Material.Unit_Ref`.
    - **Legacy e-Faktur CSV:** `FK`/`LT`/`OF`/`FM`/`RK`/`RM` formats.
    - **Nota Retur / Pembatalan PDFs:** `NP.rpt`, `NRNP.rpt`.
  - **Faktur Pajak Distribution (`MT/PIV/`):** Splits bulk uploaded e-Faktur PDFs and Crystal Invoice PDFs by parsing text (`UPDF`/`UExtractor`), bundles by customer into ZIP (`Ionic.Zip`), and bulk-emails customers (`ST_Faktur_Pajak`, `UMail.SendFakturEmail`).
- **Withholding Tax / PPh (`ACC/WithholdingTax/*`, `ACC16`):**
  - Pulls candidates from `ST_Payment`/`ST_Voucher` and `Loan_Transaction` (e.g., 15% interest `24-102-01`) using **KMK tax exchange rate** (`RateType.KMK`).
  - Handles NPWP vs Non-NPWP penalty rates, progressive/continuous PPh 21 (`Tax_Income_Continuous_Rate` + cumulative yearly payment), tax facilities (`Vendor_SKB`, `Vendor_SK`, `Vendor_DGT` treaty), and `RunningNumber_WHT*`.
  - **5 Export Modes:** Standard CSV, **Equalization V2** (reconciles WHT vs GL `Journal` via SignalR), **e-Bupot Unifikasi** (`TemplateUnifikasi.xlsx`), **e-Bupot PPh 21/26** (`TemplateUnifikasiUF2126.xlsx`), and **DJP Coretax** (`TemplateCoreTaxBPPU/P21/P26C/P26P.xlsx`).
  - **16 Crystal Reports:** Single + `_Bulk` *Bukti Potong* for `PPH15`, `PPH21F`, `PPH21TF`, `PPH23`, `PPH26`, `PPH4_2`, `PPH4_2DIVIDEN`, `PPH4_2SEWA`.
- **Tax Numbering (`RunningNumberTax`, `MD45`, `CheckTaxRN.aspx`):** Allocates 16-digit NSFP per `Coy + KPP + Valid_Date` (Coretax mode drops year lock); cron alerts `MD45` users when consumption ≥ 75% *(fix legacy `SELECT TOP 1` bug)*.

### 5.3 Material Trade / Non-Trade Supply Chain (`MT/` — 178 Pages, 34 `.rpt`, 20 Bank `.xlsx`)
`MT` ("Material(s) of Trade") handles both **Trade** and **Non-Trade** P2P, O2C, Inventory, Project Budgeting, Invoicing, and Payments:

| Sub-Module | Active Folders | Core Functionality & Accounting/Approval Hooks | Complexity |
|---|---|---|---|
| **Stock Masters** | `List`, `StockGroup`, `StockList`, `Uom`, `UomConversion`, `WareHouse` | Stock catalog, UoM conversions, warehouse locations, balance inquiry (`MT/List`). *(Drop `MT/TestMenu`.)* | **Low** |
| **Budget, CAPEX & Project WBS** | `CAPEX`, `AFCE`, `Project` | Annual CAPEX (`ST_CAPEX`), AFCE/AFRM/AFOC expenditure auth, multi-level WBS (`PROJECT_MASTER`/`DETAIL`/`Project_Material`), supplementary budget release, tolerance unlock, auto-creates `AssetRegister` (`AR_Type='A'`), one-click Reservation & Service PR, WIP tracking. Checked via `SQL.onBudget`. | **High** |
| **Procurement (P2P)** | `PR`, `PQ`/`PQ1`, `CO`, `PO`, `POS`, `SPO`, `SES` | Requisitions, Quotations (`PQ1` adds `Limit_Price` variance check), Contracts (`CO`), Trade/Non-Trade PO (`PO`/`PO2`), Subcontract PO (`POS` w/ BOM components), Service PO (`SPO`), Service Entry Sheet (`SES`). Pricing conditions (`ST_PO_DETAIL_CONDITION`), back-to-back SO linking, credit/budget checks, Release Matrix approval, 5 `.rpt` PDFs. `SES` posts expense/asset `Journal` + `Material_Doc`. | **High** |
| **Sales & Delivery (O2C)** | `SO`, `SON`, `SORetur`, `SSO`, `DO`, `DOMemo`, `DOP`, `DORetur` | Trade (`SO`), Non-Trade (`SON` + `SOComplete`), Return (`SO3`), Service/Chartering (`SSO`), Delivery Order (`DO` w/ batch & stock-minus override), Partial DO (`DOP` linked to `WB_TRANSACTION` weighbridge), DO Return, and **DO Memo** (late-lifting penalty `Total_Denda = (Outstanding_Qty * Hari_Denda * Nominal_Denda) + Surplus - Discount` → posts `Journal`). 7 `.rpt` PDFs. | **High** |
| **Inventory & Logistics** | `Real`, `Doc`, `STO`, `Reservation`, `SIV` | Physical GR/GI (`Real`, gain/loss tolerances), direct Material Docs (`Doc`) covering **50+ movement types (`_MVT`)** (`OB`, `GRPO`, `GISO`, `TP`, `MIX`, `GIC`, `GIA`, `GIP`, `ADJ_SO`, `PRDIN/OUT`, `/C` cancels), Stock Transfer Orders (`STO` w/ `SPK`/`BA`/`IPM`/`SPAL` PDFs), Project Reservations (`TP` or auto-`PR` at MAP price), Store Issue Vouchers (`SIV`). Posts provisional GL (GR/IR, SIT, Valuation Class GLs); finalized by monthly costing. | **High** |
| **AP/AR Invoicing & BASSnet** | `Invoice` (753 KB!), `InvoiceBass` (311 KB), `PIV` | Unified AP Logistics Invoice Verification (`PUR`) & AR Billing (`SAL`), Down Payment/Panjar (`DP`), Credit/Debit Memo (`INVME`), multi-currency FX, PPN/PPh/Faktur Pajak, KPP & period-close checks, reversal (`SQL.ReverseInvoice`). `InvoiceBass` integrates `BASS_Invoice*`. Posts `Journal` + `Tax`. 7 `.rpt` PDFs. | **High** |
| **Vouchers, Payments & Bank Print** | `Voucher`, `Payment`, `PPV` | Payment/Receipt Vouchers (`PV`/`RV` grouping AP/AR/DP/Agency/WHT/Giro), Cash/Bank execution (`ST_Payment`, settles `Clearing` & `Loan_Transaction`, realized FX `FER`/`FER_BANK`), and **`PPV`** BCA/Mandiri Giro/Cheque/RTGS/LOA printing via 20 `.xlsx` templates (`MT/PPV/Templates/`) with *Terbilang* and workbook password logging (`m_exportFile`). | **High** |
| **MT Reports** | `MT/Reports/*` (10 pages) | BS/PL, Contract vs Billing, Detail Costing, DP vs FP Panjar / Pelunasan (`DPReport`/`DPReport2`), GR vs LIV (`GRCompare`), Movement Valuation, Price Comparison (`PCLReport`), Sales Profitability. | **Medium–High** |

### 5.4 Heavy Calculation & Costing Engines (Backend Workers)
Must be ported to clean, unit-tested TypeScript services running in background workers (BullMQ) with deterministic `Decimal` arithmetic:
1. **Trade Monthly Costing (`Models/Costing.cs` — `CostingV5Trade`):** Periodic weighted-average costing per `(Coy, BA, Plant, Material_Code)`. Seeds `OB` from prior `CLOSING` → aggregates purchases/adjustments → runs an **iterative convergence loop** resolving multi-hop inter-plant transfers (`TRFIN`/`TRFOUT`) and commodity blending/mixing (`BMIXING` → `MIXIN` → `MIXOUT` → `AMIXING`), falling back to `Borrow_Price`/`Market_Price` on deficits → values outflows (Usage, Own Production BOM, Subcontracting, Sales, Returns, Revaluation) → saves `Material_Doc_Movement` and replaces monthly FI adjustment `Journal` entries.
2. **Non-Trade Costing & Fixed Asset Sync (`Models/CostingNT.cs` — `CostingV5NonTrade`):** Weighted-average costing with iterative transfer resolution (no mixing), 3rd-party & own-factory outputs, plus **Commercial & Fiscal Fixed Asset Depreciation** (straight-line / double-declining, transfers, disposals, write-offs) and `AssetDepr` ↔ `Journal` synchronization.
3. **MAP, MCB & Inventory Aging (`Calculate_MAP.cs`, `Calculate_MCB.cs`, `InventoryAging.cs`):**
   - `MAP`: Computes historical moving average price (`(JournalAmt + MaterialAmt + ChangePriceAmt) / TotalQty`) vs Closing, Avg Purchase, Last Purchase.
   - `MCB`: Reconciles Non-Trade batch stock vs GL journals, allocating `ADJVAL` and `ACCFRGHT` across active batches.
   - `InventoryAging`: Computes idle days from last movement, converts IDR to USD, flags `DS01` as `DEATH STOCK` else `SLOW MOVING` (`>=360d`), and buckets into 6 bands (`<360d`, `1–2Y`, `2–3Y`, `3–4Y`, `4–5Y`, `>5Y`).

### 5.5 Maritime & Specialized Operations Modules
| Module | Pages / `.rpt` | Purpose, Flows & Integrations | Complexity |
|---|---|---|---|
| **Agency (`Agency/`)** | 26 `.aspx`, 16 `.rpt` | Port-call Disbursement Account (EDP): LOA/GRT tariff auto-pricing, PNBP/stamp duty/charge VAT, status `Quotation → Waiting Approval → Confirmed → Billing → Final Invoice → Closed`, Debit Note vs Final Invoice split, DP voucher tracking, *Kwitansi*, Faktur Pajak (`ACC15`), posts `ST_SSO`/`ST_Invoice`/`Journal`. | **High** |
| **Chartering (`Chartering/`)** | 17 `.aspx`, 5 `.rpt` | Domestic (`SPAL`) & Export (`FixtureNote`, `Annex`) chartering + Shipping Instructions (`SI` merged PDF). Auto-generates `ST_SSO` & `ST_SPO` (export hardcodes `PPN Tidak Dipungut` 0%); CSV/Excel batch import (`Chartering_Files`). | **High** |
| **ShipRepair (`ShipRepair/`)** | 10 active `.aspx`, 10 `.rpt` | Docking/floating repair estimation (4,441-line form) auto-generating 4-level WBS in `Project_Master`/`Detail`/`Material`. Flow: Repair List → Release (`APPROVED`) → Commercial (`Commersil/`, margin calc) → PI Commercial (`PICommercial/`). *(Clarify commented SO billing link.)* | **High** |
| **Crew (`Crew/`, `DataCrew.dbml`)** | 11 `.aspx` | Crew biodata, family, contracts, manning agencies, contract-expiry alerts (`SendNotif`), `Drive_Attachment` (`E:/Crew_Attachment/`). Real-time **HRSystem REST API** sync (`https://hrsystem.wilmar.co.id:8889/api/crew`) on approval (`NEW → HOLD → SYNC/APPROVED`, `TERMIN`). | **High** |
| **Fleet & Shipyard Catalogs** | 14 `.aspx` (7 folders) | `Vessel` (`_VESSEL` + `_VESSEL_LOG`, synced from BASSnet), `VesselClass`, `VesselType`, `VesselDockFloatingItem`, `VesselWorkGroup`, `VesselWorkItem`, `VesselWorkDetail`. | **Low** |
| **Fixed Assets (`Asset/`)** | 19 `.aspx` | `AssetClass`, `AssetRegister` (linked to `Project_Detail`), monthly depreciation (via `MyHub`/`CostingNT`), `ChangeAcqLife`, `Transfer`, `Disposal` (11% VAT), `WriteOff` — all with journal simulation preview & Excel upload. | **High** |
| **Production (`PrdOwn/`, `Production/`)** | 19 + 10 `.aspx` | Two parallel subsystems: `PrdOwn` (BOM explosion → `GIPRD`/`GRPRD` `Material_Doc`, CC/shutdown allocations `CC_ADJ`) and `Production` (`T_PRD`, 6,148-line form). Preserve both menu trees per existing `TCodes` (`PD01`–`PD05` and `PRD01`/`MDPRD*`/`ALC001`). | **High** |
| **Loan (`Loan/`)** | 8 `.aspx` | Bank/intercompany loans, interest rate master, daily Actual/360 interest accrual (`amount * rate * days/360`) + 15% PPh 23 WHT posting (`Doc=AccrualLoan`) with auto-reversal & `ST_Payment` link. | **Medium** |
| **Shared Masters (`Material`, `Vendor`, `IO`, `Po_Customer`)** | 29 `.aspx` | Multi-company Material catalog (4-sheet upload, BASSnet sync), unified Vendor/Customer master (6 sub-tables: Location, Company, Bank, NPWP, DGT, Special GLs), Internal Orders, Customer POs. | **Medium** |
| **Sync & Weighbridge (`Schedule`, `SRS`, `SRSIO`, `WB`, `API/WBNET`)** | 8 `.aspx`, 1 `.asmx` | `Schedule` syncs 7 domains from BASSnet DB; `SRS` syncs FX/BSPL/Journals to SRS REST API; `API/WBNET.asmx` exposes 10 SOAP methods for weighbridge adoption, ticket upload (`WB_TRANSACTION`), and realization posting. | **Medium–High** |
| **Diagnostics (`Diagnostic/`)** | 5 `.aspx` | 5 reconciliation audits (GRPO vs Journal, Journal vs TB, Project budget vs actuals, Clearing vs GL Balance, Detail Costing). Ideal as async read-only Next.js audit reports. | **Medium** |

### 5.6 Release / Approval Engine, Running Numbers & System Settings
- **Release / Approval Engine (`Release/*`, `Models/ChangeReleaseStatus.cs`, `MailApproval.aspx`, `MRelease.aspx`):**
  - **Matrix (`MD39`):** Configurable per `Coy`, `Doc` (`CO`, `PO*`, `SO*`, `DO`, `STO`, `AFCE`, `PR`, `PRJ`, `RSV`, `SPO*`, `SSO`, `SHP`, Agency), `Purchasing_Org`, optional `Material_Group` or `Project` (`AR_Group`/`BA`/`Cost_Category`).
  - **Types:** `HIERARCHY` (sequential `Level_No` 1..N with `Release_Group` and **USD threshold** converted via daily FX rate) and `AND`/`OR` (flat user approvals).
  - **Lifecycle:** `HOLD` → `APPROVED` / `REJECTED`; editing doc deactivates prior `Release_Doc` (`Active='I'`) and increments `Revision`. Post-final-approval hooks automatically update `Reservation_Detail`, copy `Project_Master.Budget_Temp → Budget` + apply `_AR.Auto_Tolerance` + auto-create Reservation & Service PR, or trigger `SaveAgencyConfirm`.
  - **Channels:** Web Inbox (`RLS`), Email `mailto:` gateway (`MailApproval.aspx`), Legacy encrypted link (`MRelease.aspx`), LINE Bot alerts, plus Auto-Resend cron (`Setting/AutoResendEmailRls`).
  - **Revamp Improvement:** Replace `mailto:`/MD5 webhook and reversible-password `MRelease` with signed, short-lived JWT approval tokens + authenticated REST API + optional MS Graph inbox/adaptive-card integration.
- **Running Numbers (`RunningNumber/*`, `Utility/UGenerator.cs`):**
  - Supports alphanumeric prefix rollover (`"" → A → ... → Z → ZA`), template tokens (`@COY`, `@TC`, `@TT`, `@LP`, `@LN`, `@AT`, `@Y2`, `@Y4`, `@MONTH`, `@MMRoman`), global/yearly (`RunningNumber_Year`)/monthly (`RunningNumber_Month`) resets, KPP-scoped WHT numbering, and Voyage numbering.
  - **Critical Fix:** Replace non-locking `SELECT TOP 1` read-modify-write with atomic SQL Server row locking (`SELECT ... WITH (UPDLOCK, ROWLOCK, HOLDLOCK)` / `UPDATE ... OUTPUT INSERTED.*`).
- **System Controls (`Setting/*`):**
  - `Setting` (`MD77`): Runtime key-value config.
  - `ClosingModul` (`SET01`/`SET05`/`SET06`): Open posting ranges per `Coy+BA` across `INV`, `MNT`, `TRADE`, `NONTRADE`, `VATIN`, `VATOUT`, `TB` + GL/Location (`ExcClosingModul`), Plant (`ClosingPlantModul`), and global `Costing_Period` windows.
  - `ClosingTaxModul` (`SET04`): VAT `IN`/`OUT` open periods per company.
  - `FreezeStock` (`SETFS`): Versioned `FSSet`/`FSSet_Detail` snapshots blocking stock globally or by BA/Plant/SLoc/Material.
  - `GLSet` (`SET02`): 60+ system auto-posting GL mappings (`ACC`, `STOCK`, `SPAREPARTS`).
  - `BSPLSet` / `BSPLSet_Vessel` (`SET03`/`SET05`): Ordered BS/PL formula lines (`GL` ranges & `NCalc` formulas) + unmapped-GL diagnostics.
  - `AutoBlockCustomer`: Cron blocking inactive customers across `ST_Invoice/SO/DO/CO` after `Range_Date_Block_Costumer` days.
- **Master Data Entities (Low–Medium CRUD with `HasTransaction` delete guards):** `_Company`, `_BA`, `_Location` + `_NPWP` (keep `LocBillingAddress` `MLOC001` menu backed by shared Location component), `_Plant`, `_StorageLocation`, `GL_Account` (5-level CoA + bank fields for `1001/1003/2021/2037`) + `GL_Account_CC`, `Functional_Area`, `Cost_Center` (Excel upload), `BiayaGen` (100% overhead split), `Limit_Price` (time-sliced), `Country` (ISO-3 `Country_Ref`), `Currency` + `Currency_Rate` (`D/A/K/C` + log; keep `MD30`–`MD32` menus backed by a shared Rate component), `_Bank`, `Payment_Term`, `_PurchasingOrganization`, `_PurchasingGroup`, `_ShipTo`, `_Signatures`, `Unit` (`Unit_Ref`) + `Unit_Conversion`, `_Domisili`, `Denda`, `Lookup`.

### 5.7 Dynamic Report Engine (`Reports/*`) & Document Printing
- **Dynamic Report Engine:** Stores arbitrary SQL queries in `Reports` (`Query`, `Fields`, `Headers`, `Formats`, `Filters`, `Totals`, `AddColumn` merged-row keys), saved filter presets in `Filter_Template`, and group auth in `GroupReports` *(currently commented out in `ShowReport.aspx.cs`!)*. Routes `BASS` codes to `BassNetConnection` and `SRS` codes to `SRSConnection`.
  - **Revamp Design:** **Do not execute raw user-editable SQL strings with interpolated parameters.** Replace with a curated parameterized report registry (Prisma/`mssql` queries or read-only SQL Server views), strict Zod parameter validation, unified RBAC (`GroupReports` + Plant/BA row-level security), existing SQL Server `Filter_Template` table, and TanStack Table + streaming ExcelJS/CSV/PDF exports.
- **97 Crystal Reports Consolidation:** Many `.rpt` files are single/bulk pairs or exact clones (16 PPh reports, 10 ShipRepair clones, 4 duplicate Dunning reports in `AutoCostingRules`, 7 Invoice variants, 16 Agency variants). Consolidate into ~25–30 parameterized **FastReport** / HTML-to-PDF templates injecting company logos (`Logo/`), branch letterheads (`UUtils.GetKopSurat`), and digital signatures (`_Signatures`) from object storage.

### 5.8 Menu Parity Policy vs. Non-Menu Artifacts Excluded
**Policy:** Every active menu item in `TCodes` (`Active = 'A'`) is **kept and revamped** (including `ACC/CustSupp*`, both `Production/` and `PrdOwn/`, `Setting/SettlementRule` / `Kwitansi` `AG05`, and all active `MT/Reports` & `ACC/BSPLReport` entries) — underlying UI code can share modular React components while keeping every menu path and T-Code accessible.

Only **non-menu security risks, dead backup files, and runtime dumps** are excluded:
- **Security hazards (remove immediately):** `Cmd.aspx` (unauthenticated RCE shell), `Desktop/UploadFiles.aspx` (unauthenticated path-traversal uploader).
- **Superseded backup files (same T-Code already points to newer file):** `IndexOld.aspx`, `FormEntry.Old.aspx`, `FormEntryOld.aspx`, legacy `Create/Edit/Delete/Details.aspx` superseded by `Form.aspx`/`FormEntry.aspx`.
- **Copy-pasted unreferenced files:** `Setting/AutoBlockCustomer/FormEntry*.aspx`, `Setting/AutoResendEmailRls/FormEntry*.aspx`, `ACC/AutoCostingRules/{FormEntry,Upload,Report,Index2}.aspx` & duplicate `Reports/*.rpt`, `ACC/DunningLetter/Index2.aspx`, `MT/Reports/{Test,Test2}.rpt`, `MT/TestMenu/`.
- **Developer utilities & runtime dumps:** `Generator/*` (convert needed fix routines to CLI scripts), `RCOSTING/`, `Temp/`, `DunningLetter/*.doc`, unused ASP.NET Identity boilerplate (`Account/Register`, `TwoFactor*`, `App_Data/*.mdf`).
- **Route cleanup while keeping menu intact:** Keep `AG05` (*Kwitansi*) and `ACC141` (*Settlement Rule*) under their existing `TCodes` labels while placing Next.js code cleanly in `features/agency/kwitansi` and `features/accounting/settlement-rule`; similarly fix `Vendor/Upload/Index` (`ST_Faktur_Pajak`) mapping without removing any active menu entry.

---

## 6. Existing SQL Server Database Architecture & Prisma Integration Blueprint

### 6.1 Target Database & Connection Configuration (Existing SQL Server)
Next.js connects directly to the existing Microsoft SQL Server database — **no data migration to PostgreSQL or MySQL**.

- **QA / Development Target:** Host `10.200.200.135`, Database `IDSYS_USJ_QA` (equivalent to legacy `DefaultConnection` with pooling `Min Pool Size=5; Max Pool Size=2000; Pooling=true`).
- **Environment Variable Setup (`.env`, never committed to Git):**
  ```env
  # Prisma SQL Server connection (use least-privilege service login in PRD instead of sa)
  DATABASE_URL="sqlserver://10.200.200.135:1433;database=IDSYS_USJ_QA;user=<DB_USER>;password=<DB_PASSWORD>;encrypt=true;trustServerCertificate=true;connectionLimit=50;poolTimeout=30"

  # Separate read/sync pools for external SQL Server DBs
  BASSNET_DATABASE_URL="sqlserver://<BASSNET_HOST>:1433;database=BASSnet;user=<USER>;password=<PASS>;encrypt=true;trustServerCertificate=true"
  SRS_DATABASE_URL="sqlserver://<SRS_HOST>:1433;database=IDSYS_USJ;user=<USER>;password=<PASS>;encrypt=true;trustServerCertificate=true"
  ```
- **Security Note on Credentials:** Replace `sa` with a dedicated least-privilege SQL login (`db_datareader`, `db_datawriter`, `EXECUTE` on required SPs/functions) before production cutover, and rotate any credentials previously exposed in `Web.config` or `Models/Constanta.cs`.
- **Connection Pooling Note:** Legacy IIS configured `Max Pool Size=2000`. In Node.js/Next.js + BullMQ workers, size per-process pools carefully (e.g., `connectionLimit=30–50` per Next.js/worker container) so total connections across containers stay well below SQL Server limits.

### 6.2 Database-First Strategy & Compatibility Rules (No Breaking Schema Changes)
Because legacy tables hold huge production histories and may run side-by-side with WebForms/Crystal Reports during phased rollout:
1. **Introspect via `prisma db pull` (Read-Only Schema Sync):** Generate `prisma/schema.prisma` directly from `IDSYS_USJ_QA` using `@@map`/`@map` for clean TypeScript names while keeping exact SQL Server table/column names intact. **Do NOT run destructive `prisma migrate` commands** against legacy tables; manage any additive schema changes (indexes, optional nullable columns like `Users.PasswordHash`) via reviewed SQL migration scripts.
2. **Keep Flat `Journal` Table & Existing Key/Audit Conventions Compatible:**
   - Do **not** split `Journal` or rename `Uniq` (`BigInt IDENTITY`), `Coy`, `Create_By`/`Create_Date`, `Edit_By`/`Edit_Date`, `Deleted`, `Active`, or `Reversed`.
   - Enforce Debit=Credit validation, multi-currency calculation, and `Journal` posting rules inside a centralized TypeScript `JournalService` wrapped in an explicit SQL transaction.
   - Replicate the hidden legacy `SQL.SaveDataTable` `Journal` mutation rules explicitly in `JournalService` (stripping `Cost_Center`/`Internal_Order` for `USJ` vs `Vendor_Code` for non-`USJ` based on `GL_Account_Vendor` / `Vendor_Type_Special_Accounts`) so accounting output stays 100% identical.
   - For **net-new Next.js-only tables** (e.g., refresh tokens, job metadata), apply standard full audit + soft-delete columns (`createdAt`, `createdBy`, `updatedAt`, `updatedBy`, `isDeleted`, `deletedAt`, `deletedBy`).
3. **Mitigate Legacy `FLOAT` Columns Safely in Application Code:**
   - Do **not** blindly `ALTER COLUMN FLOAT → DECIMAL` on massive live tables without downtime planning and Crystal/SP regression checks.
   - Perform all monetary, tax, costing, and FX calculations in TypeScript using **`decimal.js`** (`Decimal` with 4dp/8dp explicit rounding matching `Global.DecimalPlace = 4`) before writing to SQL Server, eliminating intermediate JS `number` floating-point drift.
4. **Hybrid Prisma + `mssql` (tedious) Data Access Layer:**
   - **Prisma Client (`sqlserver` provider):** Primary ORM for standard CRUD, master data, transactional inserts/updates, and type-safe queries.
   - **`mssql` (`tedious`) Connection Pool:** Required alongside Prisma for:
     - Calling existing SQL Server **Stored Procedures** (`EXEC dbo.stp*`) and **TVFs** (`OUTER APPLY dbo.fn_GetLatestTGBOAT_Final`, `dbo.ExtractVCodeFast_Inline`, `dbo.SplitString`).
     - High-volume **bulk inserts** (`request.bulk(table)`) replacing `SqlBulkCopy` (`Costing`, `TB`, Excel uploads).
     - **Session-context triggers:** Setting `EXEC sys.sp_set_session_context @key=N'delete_key', @value=...` on the **exact same connection/transaction** before deleting `Agency_EDP_Port_Expenses` rows.
     - **Critical `VARCHAR` vs `NVARCHAR` Performance Pitfall:** Legacy `SQL.cs:233` explicitly binds strings as `SqlDbType.VarChar` to prevent implicit conversion index scans on existing `VARCHAR` columns (`Journal`, `Material_Doc`, `ST_Invoice`). In Prisma/SQL Server, verify execution plans on hot queries and use `mssql` with explicit `sql.VarChar` types where Prisma's default `NVARCHAR` parameter causes index scans.
     - **Atomic Running Numbers:** Use `SELECT ... WITH (UPDLOCK, ROWLOCK, HOLDLOCK)` inside a transaction when incrementing `RunningNumber*` / `RunningNumber_Tax` / `RunningNumber_WHT*` to eliminate legacy race conditions without altering table schema.
     - **`BigInt` Serialization:** Existing `Uniq` PKs are `BIGINT` (`bigint` in Prisma) — register a shared JSON serializer / DTO mapper (`string` or `number` where safe) across all Next.js API routes.

### 6.3 Core Database Domains (~443 Tables)
- **Org & Master:** `_Company`, `_BA`, `_Plant`, `_Location`, `_StorageLocation`, `_NPWP`, `KPP`, `KPP_Company`, `Currency`, `Currency_Rate`, `_Bank`, `Payment_Term`, `Unit`, `Unit_Conversion`, `_Signatures`, `Lookup`.
- **GL & Finance:** `Journal`, `GL_Account`, `GL_Account_Company`, `GL_Account_Balance`, `GL_Account_CC`, `GL_Account_Valuation`, `GL_Account_Vendor`, `Cost_Center`, `Functional_Area`, `Internal_Order`, `Clearing`, `Clearing_Detail`, `Journal_Offset`, `Recurring_List`, `BSPLSet`, `BSPLSet_Vessel`, `GLSet`, `Dunning_Letter*`, `Foreign_Exchange`.
- **Tax:** `Tax`, `Tax_Detail`, `Tax_Detail_DP`, `Tax_Archive`, `Tax_Withholding`, `Tax_Withholding_Detail`, `Tax_Income_Type`, `Tax_Income_Continuous_Rate`, `Tax_GL_Account`, `VAT_Rate`, `Tax_Terms`, `Tax_KodeBarang_Master`, `Unit_Material`, `RunningNumber_Tax`, `RunningNumber_WHT*`, `ST_Faktur_Pajak`, `NPWP_CutOff`, `NITKU_CutOff`.
- **Supply Chain (`ST_*`) & Inventory:** `Vendor_Code*`, `Vendor_Type*`, `Vendor_NPWP`, `Vendor_Bank`, `Vendor_SKB`/`SK`/`DGT`, `Material_Code*`, `Material_Valuation_Class`, `Material_Doc`, `Material_Doc_Movement`, `_MVT`, `ST_CAPEX`, `ST_AFCE`, `Project_Master/Detail/Material`, `ST_PR*`, `ST_PQ*`, `ST_CO*`, `ST_PO*`, `ST_POS*`, `ST_SPO*`, `ST_SES*`, `ST_SO*`, `ST_SSO*`, `ST_DO*`, `ST_STO*`, `ST_Realization`, `Reservation_*`, `SIV*`, `ST_Invoice*`, `ST_Voucher*`, `ST_Payment*`, `WB_TRANSACTION`.
- **Fixed Assets & Loans:** `AssetClass`, `AssetRegister`, `AssetDepr`, `AssetDepr_Log`, `AssetTransfer`, `AssetDisposal`, `AssetChangeLife`, `AssetWO`, `SettlementRule_*`, `Loan_Interest_Rate*`, `Loan_Transaction*`.
- **Maritime & Production:** `BASS_Invoice*`, `_Vessel`, `Agency_EDP*`, `Agency_Port*`, `Kwitansi*`, `Chartering*`, `SHY_Repair_*`, `SHY_Work_Group*`, `CREW*` (17 tables in `DataCrew.dbml`), `ST_PRD_OWN*`, `m_BOM*`, `T_PRD*`.
- **Workflow, Security & Ops:** `Users`, `Groups`, `GroupAssignments`, `GroupTCodes`, `TCodes`, `Roles`, `RolesSetting`, `Custome_Role*`, `Release_Group*`, `Release_Matrix*`, `Release_Doc*`, `Release_Mail_Status`, `RunningNumber*`, `Setting`, `ClosingModul`, `ExcClosingModul`, `ClosingPlantModul`, `ClosingTaxModul`, `FSSet*`, `Reports`, `GroupReports`, `Filter_Template`, `Background_Jobs`, `ST_Doc_Attachment`, `Login_logs`, `Email_Logs`.

### 6.4 Existing SQL Server Objects to Reuse & Audit (DDL Inspection)
Because we are **retaining the existing SQL Server database**, these DB-side objects continue to work immediately and can be invoked via `mssql` (export their DDL from `IDSYS_USJ_QA` to Git for documentation & version control):
- **5 Stored Procedures (Fixed Asset Recon):** `dbo.stpFixedAssetCommercial`, `dbo.stpSelisihAsset`, `dbo.stpSelisihAssetFiscal`, `dbo.stpInsertBalancedAsset`, `dbo.stpInsertSelisihdAsset` — call directly via `mssql` parameterized `request.execute(...)` initially; optionally refactor to TypeScript later if scratch-table locking (`AssetTemp`) becomes a bottleneck.
- **3 Table/Scalar Functions:** `dbo.SplitString`, `dbo.ExtractVCodeFast_Inline`, `dbo.fn_GetLatestTGBOAT_Final` — remain callable in SQL Server queries (`mssql` / `prisma.$queryRaw`).
- **Database Triggers:** Confirmed via `SqlBulkCopyOptions.FireTriggers` and `sys.sp_set_session_context` (`@key = N'delete_key'` delete-protection trigger on Agency Port Expenses in `Agency/Transaction/Quotation/Editor.aspx.cs`). Audit all triggers on `IDSYS_USJ_QA` so Next.js writes respect trigger expectations (e.g., `FIRE_TRIGGERS` on bulk loads and `sp_set_session_context` on Agency deletes).
- **Views & Indexes:** Export all views, indexes, and foreign keys from `IDSYS_USJ_QA` and check `TCodes` rows (`SELECT * FROM TCodes WHERE Active='A' ORDER BY Parent, Ordinal`) to generate the complete menu-parity checklist.

---

## 7. External Integrations & Background Jobs

| Integration | Legacy Mechanism | Target Next.js Design |
|---|---|---|
| **Active Directory (LDAP)** | `System.DirectoryServices` (`wil.local`, `serojajayaagensi.local`) | `ldapts` (LDAPS/TLS) or Microsoft Entra ID OIDC/SAML SSO. |
| **MS Graph Email** | Writes temp `.ps1` running `Connect-MgGraph` + `Send-MgUserMail` (`GNP`/`SJA`/`USJ`) | Direct REST via `@microsoft/microsoft-graph-client` + `@azure/identity` (Client Credentials flow) inside BullMQ notification worker. |
| **SMTP Email** | `SmtpClient` reading `Setting` table per company | `Nodemailer` with encrypted secrets in env/vault, React Email templates, `Email_Logs` persistence. |
| **LINE Bot API** | HTTP POST to `http://10.1.1.213:1212/Api/SendBotMessage` | Typed worker adapter with retry/circuit-breaker and env-configured URL/token. |
| **HRSystem Crew API** | RestSharp GET/POST to `https://hrsystem.wilmar.co.id:8889/api/crew` (hardcoded creds) | Typed server-side client in Crew service; move `client_id`/`client_secret` to env vars; queue sync on approval with idempotency keys. |
| **BASSnet SQL DB** | Direct SQL queries (`BassNetConnection`, `BASSMT.*`) + `MyHub.StartSyncBassnet` | Dedicated read-only sync adapter in BullMQ worker (scheduled + manual trigger UI with `Sync_Log` viewer). |
| **SRS Sync** | Direct `SRSConnection` SQL + batched JSON POST to `URL_API_SRS` | BullMQ worker job posting typed batches to SRS API with retry & progress SSE. |
| **WBNET Weighbridge** | `API/WBNET.asmx` (10 SOAP WebMethods, unauthenticated) | Versioned authenticated REST/JSON API (`/api/v1/wbnet/*`) with API-key/HMAC auth (add thin SOAP adapter only if legacy weighbridge clients cannot be updated). |
| **SignalR `MyHub.cs` & Cron `.aspx`** | In-process `Task.Run` + `Background_Jobs` table + unauthenticated URLs (`CheckTaxRN`, `AutoBlockCustomer`, `AutoResendEmailRls`, `ARAPI`, `MAPAPI`, `REPAPI`) | **BullMQ** queues (per-company job locking, retries, dead-letter queue, downloadable job artifacts in object storage) + **cron scheduler** + **SSE** live progress bar on Dashboard. |

---

## 8. Critical Security Findings & Mandatory Mitigations

Every issue below was verified in the legacy codebase and **must be remediated immediately** (and prevented by design in Next.js):

| Severity | Finding & Legacy File Reference | Mandatory Next.js Mitigation |
|---|---|---|
| **Critical** | **Unauthenticated RCE:** `Cmd.aspx.cs` executes arbitrary `cmd /c` with hardcoded creds (`APPDEV`). | **Delete immediately.** Never expose shell execution endpoints. |
| **Critical** | **PowerShell Command Injection:** `Utility/UMail.cs:980-1065` & `Models/CrewFunc.cs:1500-1560` interpolate unescaped email fields into `.ps1` scripts executed via `powershell.exe`. | Replace with `@microsoft/microsoft-graph-client` REST SDK. |
| **Critical** | **Pre-Auth & Pervasive SQL Injection:** Login bypass (`Account/Login.aspx.cs:63`), `MailApproval.aspx.cs:190`, `Reports/ShowReport.aspx.cs`, and ~3,348 concatenated SQL lines across `Index`/`FormEntry`/utilities. | Use Prisma parameterized queries exclusively; forbid string-interpolated raw SQL; validate all inputs with **Zod**. |
| **Critical** | **Hardcoded Secrets & Plaintext Secret Logs:** `Web.config` (SQL `sa`, AD, Azure `ClientSecret`), `Models/Constanta.cs` (60+ DB passwords), `CrewFunc.cs`, `MAPAnalysis.aspx.cs`; `MailApproval.aspx.cs` logs `client_secret` to web-accessible `~/Temp/`. | **Rotate all exposed credentials immediately.** Load all secrets from env/secret manager; never commit `.env` or log secrets. |
| **Critical** | **Unauthenticated Path Traversal Upload:** `Desktop/UploadFiles.aspx` appends raw QueryString values to filesystem write path. | Remove endpoint; enforce authenticated multipart uploads with UUID object keys in S3/MinIO + MIME/size validation. |
| **High** | **Weak Reversible Password & Token Encryption:** `Utility/UEncryption.cs` uses TripleDES-ECB with static key `"wilmarKey"` for both passwords and `?x=` URLs (`MRelease.aspx`). | Hash local passwords with **`bcrypt`** (cost ≥ 12); use signed **JWT / HMAC** with high-entropy secret for approval links; force password reset/re-hash on migration. |
| **High** | **Broken Access Control & Client-Trusted Auth:** Unauthenticated `Update.aspx`, `CheckTaxRN.aspx`, `API/WBNET.asmx`, `CallServer.asmx`, `AutoBlockCustomer`, `AutoResendEmailRls`; `Default.aspx` passes `IsAdmin`/`UserName` from client JS; `GroupReports` check commented out. | Derive identity & permissions strictly from server-verified session/JWT on every Route Handler & Server Action; secure webhooks with HMAC/Bearer tokens. |
| **High** | **Cross-User Data Corruption via `static` State:** `Users/FormEntry.aspx.cs`, `Group/FormEntry.aspx.cs`, `Site.Master.cs` (`UList.GlobalParameters.ImportantData`) store per-request user data in `static` C# fields. | Stateless request handlers; zero module-level mutable per-user state. |
| **Medium–High** | **Insecure Headers, Config & Public `Temp/`:** `CORS *` + `Allow-Credentials: true`, `customErrors="Off"`, `debug="true"`, `eval()` in `Default.aspx`, unauthenticated `~/Temp/` serving logs & Excel reports. | Strict origin allowlist CORS, CSP & security headers (`next.config.ts`), `HttpOnly`/`Secure`/`SameSite=Lax` cookies, authenticated signed download URLs. |

---

## 9. Target Next.js Project Structure & UI Standards

Following `.github/instructions/myinstructions.instructions.md`:

```text
application/
├── prisma/
│   ├── schema.prisma              # Introspected from existing SQL Server (IDSYS_USJ_QA) via `prisma db pull`
│   └── sql/                       # Additive non-breaking SQL patches (e.g., Users.PasswordHash, indexes)
├── src/
│   ├── app/
│   │   ├── (auth)/login/          # AD/LDAP + Local login (redirects to /dashboard)
│   │   ├── (dashboard)/
│   │   │   ├── layout.tsx         # Dynamic sidebar from existing `TCodes` tree + T-Code Quick-Jump (Ctrl+K) + Dark/Light toggle
│   │   │   ├── dashboard/         # Active jobs (SSE), recent costing downloads, pending approvals
│   │   │   ├── accounting/        # all existing ACC/* menus (journals, recurring, ledger, tb, bspl, clearing, forex, dunning, pnc, custsupp, reports)
│   │   │   ├── tax/               # vat (faktur pajak + coretax xml), wht (pph + unifikasi/coretax), piv, tax masters
│   │   │   ├── supply-chain/      # all existing MT/* menus (pr, pq, co, po, pos, spo, ses, so, do, real, doc, sto, rsv, siv, invoice, voucher, payment, ppv)
│   │   │   ├── operations/        # all existing maritime/ops menus (agency, chartering, ship-repair, crew, assets, prd-own, production, loans)
│   │   │   ├── approvals/         # release inbox, matrix, groups, audit
│   │   │   ├── master-data/       # all existing MD* menus (companies, org, coa, vendors, materials, vessels, currency, running-numbers)
│   │   │   ├── reports/           # dynamic report launcher (existing `Reports`/`GroupReports`/`Filter_Template`), exports
│   │   │   └── settings/          # closing-periods, tax-closing, freeze-stock, gl-set, bspl-set, sync, rbac
│   │   └── api/
│   │       ├── auth/              # login, logout, me, refresh
│   │       ├── v1/                # domain REST endpoints (replacing CallServer.asmx & WebMethods)
│   │       ├── webhooks/          # mail-approval, wbnet
│   │       └── jobs/[id]/stream/  # SSE progress stream
│   ├── features/                  # Feature-based co-located components, hooks, schemas, services, tests
│   │   ├── accounting/
│   │   ├── tax-coretax/
│   │   ├── supply-chain/
│   │   ├── costing/
│   │   ├── approvals/
│   │   ├── agency/
│   │   ├── chartering/
│   │   ├── ship-repair/
│   │   ├── crew/
│   │   └── master-data/
│   ├── lib/                       # prisma, mssql (SP/bulk/session-context), tcode-routes, auth, rbac, decimal, excel, pdf, coretax-xml, mail-graph, storage, queue
│   ├── workers/                   # BullMQ worker entrypoints (costing, tb, forex, asset-depr, aging, sync, mail)
│   └── messages/                  # next-intl dictionaries (en.json, id.json)
└── docker-compose.yml             # nextjs + worker + redis + minio + fastreport-service (connects to external SQL Server 10.200.200.135)
```

### Key UX Modernization Wins
- **Unified Single-Form Pattern:** Replace separate `Index`/`IndexOld`/`Form`/`FormEntry`/`Upload` pages with modern list views (server-side pagination, column filters, saved presets, bulk actions, Excel import drawer) and tabbed/stepped forms with instant Zod validation.
- **Dashboard Entry Point:** Consolidate pending Release Approvals, live BullMQ batch job progress (SSE), tax running-number exhaustion warnings (≥75%), and recent report artifacts.
- **Client Lookup Replacement:** Decompose `CustomPage/CallServer.asmx` (~80+ `[WebMethod]`s) into debounced, authenticated, paginated `/api/v1/lookups/*` endpoints consumed by virtualized AntD/MUI Select components.

---

## 10. Phased Migration Roadmap (Shared SQL Server Strangler-Fig)

Because Next.js shares the **existing SQL Server database (`IDSYS_USJ_QA` → PRD)** and retains **100% of existing `TCodes` menus**, rollout can proceed **module-by-module with zero data migration**: unmigrated menus in Next.js can temporarily proxy/link to legacy WebForms until each phase completes.

### Phase 0 — Pre-Migration Setup & QA Introspection (1–2 Weeks)
- [ ] **Immediate Security Hotfix on Legacy:** Remove `Cmd.aspx` & `Desktop/UploadFiles.aspx`; rotate exposed DB/AD/Azure/API credentials; lock down `Temp/`.
- [ ] **SQL Server `IDSYS_USJ_QA` Introspection:** Run `npx prisma db pull` against `10.200.200.135/IDSYS_USJ_QA`; export live `TCodes` menu tree (`Active = 'A'`), triggers (incl. `sp_set_session_context` delete guard), views, indexes, the 5 `stp*` FA procs, and 3 `dbo.*` functions into Git.
- [ ] **Menu-to-Route Mapping Table:** Generate exact 1-to-1 `TCodes.TCodeName` / `TCodes.Link` → Next.js App Router path manifest (`src/lib/tcode-routes.ts`) covering every active menu item.
- [ ] **Golden Test Fixtures:** Capture 1–2 closed months of QA/PRD Trial Balance, BS/PL, Trade/Non-Trade Costing, Unrealized FX, Asset Depreciation, Coretax XML, and WHT Unifikasi/Coretax outputs for automated parity testing.

### Phase 1 — Platform Foundation, Auth, Dynamic `TCodes` Menu & Master Data (4–6 Weeks)
- Next.js + Prisma (`sqlserver`) + `mssql` helper + Docker + Redis/BullMQ + MinIO + `next-intl` + Dark/Light Dashboard shell.
- Dynamic Sidebar + T-Code Quick-Jump reading existing `TCodes`, `GroupAssignments`, `GroupTCodes`, `RolesSetting`, `Custome_Role`.
- Auth (AD/LDAP + dual-compatible local `Users` login with additive `PasswordHash`), `BigInt` JSON serializer, `decimal.js` utilities.
- All existing `MD*` Master Data menus (`Companies`, `BA`, `Location`/`NPWP`/`LocBillingAddress`, `Plant`, `StorageLocation`, `GLAccount`, `CC`, `FA`, `IO`, `Currency`/`Rates`, `Vendor*`, `CustSupp*`, `Material*`, `Unit`, `Bank`, `PaymentTerm`, `Signatories`, `Lookup`).
- Atomic `RunningNumber` + `RunningNumber_Tax` service (`UPDLOCK, ROWLOCK, HOLDLOCK`) + `Setting/*` (`ClosingModul`, `ClosingTax`, `FreezeStock`, `GLSet`, `BSPLSet`).

### Phase 2 — Release/Approval Engine & Core Accounting (6–8 Weeks)
- Unified Release Matrix (`MD38`, `MD39`), Web Inbox (`RLS`), signed-JWT Email Approval + MS Graph SDK + LINE Bot + Auto-Resend worker.
- Core `JournalService` (writing existing `Journal` table cleanly with Debit=Credit, multi-currency, period locks, and explicit `USJ`/non-`USJ` dimension rules).
- All `ACC*` core menus: Manual Journals, Recurring Journals, GL Inquiry, Payment/Receipt Journals, Open-Item Clearing & Auto-Clearing, Vendor Offset, Cash/Bank Book, Foreign Exchange Deals & Unrealized FX Revaluation (`FEU`), Dunning Letters, Trial Balance (`ACC01`/`ACC9999`), Management BS/PL & Vessel P&L (`ACC1001`–`1006`).

### Phase 3 — Indonesian Tax & DJP Coretax Suite (4–6 Weeks)
- `VAT_Rate` (PMK 131/2024 DPP Nilai Lain `11/12 × 12%`), `KPP`, `NPWP`/`NITKU` cutoffs, Tax Masters (`KodeBarang`, `UnitRef`, `TaxIncomeType`, `TaxIncomeContinuousRate`, `TaxGLAccount`).
- VAT In/Out (`ACC/Tax`), Revision/Cancellation, **Coretax XML (`TaxInvoice.xsd`)** & legacy e-Faktur CSV, Nota Retur PDFs.
- Withholding Tax (`ACC/WithholdingTax`): KMK conversion, progressive PPh 21, SKB/DGT facilities, Equalization V2, **Unifikasi & Coretax (`BPPU`/`P21`/`P26`) Excel exports**, consolidated *Bukti Potong* PDF templates.
- Faktur Pajak PDF splitter/zipper/emailer (`MT/PIV`).

### Phase 4 — Supply Chain (`MT`), Project Budgeting & Invoicing (8–12 Weeks)
- CAPEX, AFCE/AFRM/AFOC, Project WBS & WIP.
- P2P (`PR`, `PQ`, `CO`, unified `PO`/`POS`/`SPO`, `SES`) & O2C (`SO`/`SON`/`SORetur`/`SSO`, `DO`/`DOP`/`DORetur`/`DOMemo`).
- Inventory & Logistics (`Realization`, 50+ `_MVT` Material Docs, `STO`, `Reservation`, `SIV`, `WBNET` API).
- AP/AR Invoicing (`Invoice`, `InvoiceBass`), Vouchers, Payments, Bank Giro/Cheque `PPV` Excel/PDF merge, Mandiri `MCM1`–`MCM3`.

### Phase 5 — Heavy Batch Engines, Fixed Assets & Dynamic Reports (6–8 Weeks)
- BullMQ workers for **Trade Costing V5**, **Non-Trade Costing V5**, **Commercial & Fiscal Asset Depreciation** + Fixed Asset transactions (`Asset/`), **MAP**, **MCB**, **PSAK Aging**, **Inventory Aging**, and **Settlement Rules**.
- Curated Parameterized Report Registry replacing `Reports/*` + FastReport/PDF template suite + `Diagnostic/` audit views + `Loan/`.
- Parallel-run parity verification against Phase 0 Golden Test Fixtures (zero-cent tolerance on TB, Costing, Tax).

### Phase 6 — Maritime Operations, External Syncs & Decommission (6–8 Weeks)
- **Agency** (EDP tariffs, quotations, proforma, billing, *Kwitansi*, subreport PDFs).
- **Chartering** (Domestic SPAL, Export Fixture Note/Annex, SI merged PDFs, CSV import).
- **ShipRepair** (4-level WBS estimation, Commercial & PI Commercial, `Vessel*` catalogs).
- **Crew** (HRSystem API sync, contracts, expiry alerts, S3/MinIO attachments) + **PrdOwn/Production**.
- **BASSnet** & **SRS** scheduled sync workers → cutover & legacy IIS retirement.
