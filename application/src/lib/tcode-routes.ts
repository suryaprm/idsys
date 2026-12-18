/**
 * 100% Existing WSYS Module & Menu Parity Route Resolver
 * Covers all 184 active module folders scanned from D:\Project\GIT\IDSYS\WSYS.
 */

export interface ResolvedTCodeRoute {
  routePath: string;
  isMigrated: boolean;
  legacyUrl?: string;
}

const TCODE_TO_ROUTE: Record<string, string> = {
  DASH: '/dashboard',
  // Approvals / Release
  RLS: '/approvals/inbox',
  MD38: '/approvals/matrix',
  MD39: '/approvals/matrix',
  // Accounting
  ACC01: '/accounting/tb',
  ACC9999: '/accounting/tb',
  ACC02: '/accounting/cust-supp',
  ACC03: '/accounting/journals',
  ACC07: '/accounting/journals',
  ACC08: '/accounting/recurring',
  ACC11: '/accounting/journals',
  ACC13: '/accounting/ledger',
  ACC14: '/accounting/pnc',
  ACC19: '/accounting/pnc',
  ACC18: '/accounting/clearing',
  ACC20: '/accounting/forex',
  ACC22: '/accounting/dunning',
  ACC141: '/accounting/pnc',
  ACC142: '/accounting/pnc',
  ACC981: '/accounting/ledger',
  ACC99: '/reports',
  ACC880: '/operations/diagnostics',
  ACC1001: '/accounting/bspl',
  ACC1002: '/accounting/bspl',
  ACC1003: '/accounting/bspl',
  ACC1004: '/accounting/bspl',
  ACC1005: '/accounting/bspl',
  ACC1006: '/accounting/bspl',
  // Tax & Coretax
  ACC15: '/tax/vat',
  ACC16: '/tax/wht',
  MTPIV: '/tax/piv',
  MD43: '/tax/masters',
  MD45: '/tax/masters',
  // Supply Chain (MT)
  MT01: '/supply-chain/inventory',
  MT08: '/supply-chain/invoicing',
  MT13: '/supply-chain/procurement',
  MT23: '/supply-chain/procurement',
  MTPRJ: '/supply-chain/projects',
  MTPO: '/supply-chain/procurement',
  MTSO: '/supply-chain/sales',
  MTINV: '/supply-chain/inventory',
  MTLIV: '/supply-chain/invoicing',
  MTPAY: '/supply-chain/payments',
  MCM1: '/supply-chain/payments',
  MCM2: '/supply-chain/payments',
  MCM3: '/supply-chain/payments',
  // Operations (Assets, Loans, Agency, Chartering, ShipRepair, Crew, PrdOwn, Production, Diagnostics)
  AS01: '/operations/assets',
  FA01: '/operations/assets',
  LN01: '/operations/loans',
  AG01: '/operations/agency',
  AG05: '/operations/agency',
  CH01: '/operations/chartering',
  BR04: '/operations/chartering',
  SR01: '/operations/ship-repair',
  SHY01: '/operations/ship-repair',
  CR01: '/operations/crew',
  PD01: '/operations/production',
  PD02: '/operations/production',
  PD03: '/operations/production',
  PD04: '/operations/production',
  PD05: '/operations/production',
  PRD01: '/operations/production-legacy',
  ALC001: '/operations/production-legacy',
  DG01: '/operations/diagnostics',
  // Reports
  RPT01: '/reports',
  // Master Data
  MD01: '/master-data/organization',
  MLOC001: '/master-data/organization',
  MD02: '/master-data/coa',
  MD06: '/master-data/coa',
  MD03: '/master-data/vendors',
  MD07: '/master-data/vendors',
  MD04: '/master-data/materials',
  MD09: '/master-data/materials',
  MD12: '/master-data/materials',
  MD40: '/master-data/organization',
  MD47: '/master-data/materials',
  MD50: '/master-data/materials',
  MD05: '/master-data/currency',
  MD30: '/master-data/currency',
  MD31: '/master-data/currency',
  MD32: '/master-data/currency',
  MD69: '/accounting/pnc',
  MD70: '/accounting/pnc',
  MD73: '/accounting/dunning',
  MD74: '/accounting/pnc',
  // Settings & RBAC
  MD15: '/settings/rbac',
  SET00: '/settings/rbac',
  SET01: '/settings/closing-periods',
  SET04: '/settings/closing-periods',
  SET05: '/settings/closing-periods',
  SET06: '/settings/closing-periods',
  SETFS: '/settings/freeze-stock',
  SET02: '/settings/gl-set',
  SET03: '/settings/gl-set',
  SYNC1: '/settings/sync',
};

const LEGACY_LINK_PATTERNS: Array<[RegExp, string]> = [
  // Organization & Core Masters (all WSYS root master folders)
  [/^(Companies|BA|Plant|StorageLocation|Location|LocBillingAddress|NPWP|Bank|Country|Domisili|ShipTo|Signatories|PaymentTerm|PurchasingGroup|PurchasingOrganization|Lookup|Denda)\b/i, '/master-data/organization'],
  [/^(GLAccount|CC|FA|IO|BiayaGen|Limit)\b/i, '/master-data/coa'],
  [/^Vendor\/Upload\/Index/i, '/tax/piv'],
  [/^(Vendor|Po_Customer)\b/i, '/master-data/vendors'],
  [/^(Material|Unit|Vessel|VesselClass|VesselType|VesselDockFloatingItem|VesselWork)/i, '/master-data/materials'],
  [/^(Currency|ACC\/Ccy)/i, '/master-data/currency'],
  [/^RunningNumber(\/|$)/i, '/master-data/running-numbers'],
  [/^(RunningNumberTax|KPP|VAT_Rate)/i, '/tax/masters'],
  // RBAC & Settings
  [/^(Users|Group|Roles)\b/i, '/settings/rbac'],
  [/^Setting\/ClosingModul/i, '/settings/closing-periods'],
  [/^Setting\/FreezeStock/i, '/settings/freeze-stock'],
  [/^Setting\/(GLSet|BSPLset|BSPLSetVessel)/i, '/settings/gl-set'],
  [/^Setting\/SettlementRule/i, '/operations/agency'],
  [/^(Setting\/AutoBlockCustomer|Setting\/AutoResendEmailRls|Schedule|SRS|SRSIO)\b/i, '/settings/sync'],
  [/^Setting(\/|$)/i, '/settings/closing-periods'],
  // Release / Approvals
  [/^Release\/List/i, '/approvals/inbox'],
  [/^Release\//i, '/approvals/matrix'],
  // Accounting
  [/^(ACC\/ManualJournal|ACC\/PaymentReceipt|Tool\/Journal)/i, '/accounting/journals'],
  [/^ACC\/Recuring/i, '/accounting/recurring'],
  [/^(ACC\/InquiryLedger|ACC\/Cashbank)/i, '/accounting/ledger'],
  [/^ACC\/(TB2|TrialBalance|Reports\/AdvancedTB)/i, '/accounting/tb'],
  [/^ACC\/(BS|PL|BSPLReport)/i, '/accounting/bspl'],
  [/^ACC\/(Clearing|Offset)/i, '/accounting/clearing'],
  [/^ACC\/ForeignExchange/i, '/accounting/forex'],
  [/^(ACC\/DunningLetter|DunningLetter)/i, '/accounting/dunning'],
  [/^ACC\/(PNC|AutoCostingRules|BorrowPrice|MarketPrice|ChangePrice|SettlementRule|Material|MaterialMove)/i, '/accounting/pnc'],
  [/^ACC\/CustSupp/i, '/accounting/cust-supp'],
  [/^ACC\/Reports\/MCM/i, '/supply-chain/payments'],
  [/^ACC\/Reports\//i, '/reports'],
  // Tax & Coretax
  [/^ACC\/Tax\/MasterData/i, '/tax/masters'],
  [/^ACC\/Tax/i, '/tax/vat'],
  [/^ACC\/WithholdingTax/i, '/tax/wht'],
  [/^MT\/PIV/i, '/tax/piv'],
  // Supply Chain (MT & WB)
  [/^MT\/(CAPEX|AFCE|Project)/i, '/supply-chain/projects'],
  [/^MT\/(PR|PQ|PQ1|CO|PO|POS|SPO|SES)/i, '/supply-chain/procurement'],
  [/^MT\/(SO|SON|SORetur|SSO|DO|DOMemo|DOP|DORetur)/i, '/supply-chain/sales'],
  [/^(MT\/(Real|Doc|STO|Reservation|SIV|List|StockGroup|StockList|Uom|UomConversion|WareHouse)|WB\/)/i, '/supply-chain/inventory'],
  [/^MT\/(Invoice|InvoiceBass)/i, '/supply-chain/invoicing'],
  [/^MT\/(Voucher|Payment|PPV)/i, '/supply-chain/payments'],
  [/^MT\/Reports/i, '/reports'],
  // Maritime & Operations
  [/^Agency\//i, '/operations/agency'],
  [/^Chartering/i, '/operations/chartering'],
  [/^ShipRepair/i, '/operations/ship-repair'],
  [/^Crew/i, '/operations/crew'],
  [/^Asset\//i, '/operations/assets'],
  [/^Loan\//i, '/operations/loans'],
  [/^PrdOwn\//i, '/operations/production'],
  [/^Production\//i, '/operations/production-legacy'],
  [/^Diagnostic/i, '/operations/diagnostics'],
  [/^Reports/i, '/reports'],
];

const BLOCKED_LEGACY_LINKS = [/^Cmd\.aspx/i, /^Desktop\/UploadFiles\.aspx/i, /^MT\/TestMenu/i];

export function resolveTCodeRoute(
  tcodeName: string,
  legacyLink?: string | null
): ResolvedTCodeRoute {
  const cleanLink = (legacyLink ?? '').replace(/^~?\//, '').trim();

  if (cleanLink && BLOCKED_LEGACY_LINKS.some((rx) => rx.test(cleanLink))) {
    return { routePath: '/dashboard', isMigrated: false };
  }

  const normalizedCode = tcodeName.trim().toUpperCase();
  if (TCODE_TO_ROUTE[normalizedCode]) {
    return { routePath: TCODE_TO_ROUTE[normalizedCode], isMigrated: true };
  }

  if (cleanLink) {
    for (const [pattern, target] of LEGACY_LINK_PATTERNS) {
      if (pattern.test(cleanLink)) {
        return { routePath: target, isMigrated: true };
      }
    }
    const slug = cleanLink.replace(/\.aspx$/i, '').split('?')[0];
    const base = process.env.LEGACY_WEBFORMS_BASE_URL || '';
    return {
      routePath: `/legacy/${slug}`,
      isMigrated: false,
      legacyUrl: base ? `${base.replace(/\/$/, '')}/${cleanLink}` : undefined,
    };
  }

  return { routePath: `/legacy/${normalizedCode.toLowerCase()}`, isMigrated: false };
}
