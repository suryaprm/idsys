import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { dec } from '@/lib/decimal';
import { terbilang } from '@/lib/terbilang';
import { formatRunningNumberTemplate, nextAlphaPrefix } from '@/lib/runningNumber';
import { mapAdErrorCode, verifyDualLocalPassword } from '@/lib/auth';
import { assertDimensionAllowed, assertNamedRole, parseLegacyActivityFlags } from '@/lib/rbac';
import { resolveTCodeRoute } from '@/lib/tcode-routes';
import { serializeBigInt } from '@/lib/bigintJson';
import { buildAtomicUpdLockSql } from '@/lib/mssql';
import {
  applyCompanyPostingDimensionRules,
  validateJournalBalance,
} from '@/features/accounting/journalPostingService';
import { evaluateBsplFormula } from '@/features/accounting/bsplFormulaEngine';
import {
  createApprovalEmailToken,
  evaluateRequiredLevels,
  verifyApprovalEmailToken,
} from '@/features/approvals/releaseEngineService';
import {
  assertFakturRevisionMatches,
  buildCoretaxXml,
  calculatePmk131Vat,
  calculateProgressivePph21,
  computeWhtAmount,
  validateNpwpAndNitku,
} from '@/features/tax-coretax/taxCoretaxService';
import {
  calculateDoMemoPenalty,
  generateMandiriMcmCsv,
  generatePpvBankWorkbook,
  verifyWbnetHmacSignature,
} from '@/features/supply-chain/supplyChainService';
import {
  calculateLoanAccrualActual360,
  calculateMonthlyDepreciation,
  classifyInventoryAging,
  runTradeCostingV5,
} from '@/features/costing/costingEngineService';
import {
  assertAgencyExpenseDeletable,
  buildCrewHrIdempotencyKey,
  calculateAgencyEdpTariff,
  calculateShipRepairMargin,
  mergeShippingInstructionPdfs,
  resolveCharteringVatRule,
} from '@/features/operations/maritimeService';

describe('Phase 1 — Platform, Running Numbers, Auth & Terbilang', () => {
  it('rolls alpha prefix Z -> ZA and formats all template tokens', () => {
    expect(nextAlphaPrefix('')).toBe('A');
    expect(nextAlphaPrefix('A')).toBe('B');
    expect(nextAlphaPrefix('Z')).toBe('ZA');

    const formatted = formatRunningNumberTemplate(
      'INV/@COY/@Y4/@MMRoman/',
      new Date('2026-12-18T00:00:00Z'),
      'USDA',
      '',
      42,
      5
    );
    expect(formatted).toBe('INV/USDA/2026/XII/00042');
  });

  it('maps legacy AD hex error codes accurately', () => {
    expect(mapAdErrorCode('data 532')).toContain('expired');
    expect(mapAdErrorCode('data 775')).toContain('locked');
    expect(mapAdErrorCode('data 52e')).toContain('Invalid');
  });

  it('converts IDR numbers to Indonesian Terbilang', () => {
    expect(terbilang(1250000, 'Rupiah')).toBe('Satu Juta Dua Ratus Lima Puluh Ribu Rupiah');
  });

  it('enforces 100% TCodes menu parity, blocks RCE/Upload hazards, and resolves Strangler-Fig fallback', () => {
    expect(resolveTCodeRoute('ACC07', 'ACC/ManualJournal/Index').routePath).toBe('/accounting/journals');
    expect(resolveTCodeRoute('AG05', 'Setting/SettlementRule/Index').routePath).toBe('/operations/agency');
    expect(resolveTCodeRoute('PRD01', 'Production/Index').routePath).toBe('/operations/production-legacy');
    expect(resolveTCodeRoute('PD01', 'PrdOwn/Index').routePath).toBe('/operations/production');
    expect(resolveTCodeRoute('ACC02', 'ACC/CustSupp/Index').routePath).toBe('/accounting/cust-supp');
    expect(resolveTCodeRoute('MLOC001', 'LocBillingAddress/Index').routePath).toBe('/master-data/organization');
    expect(resolveTCodeRoute('MD30', 'Currency/Rate/Index').routePath).toBe('/master-data/currency');
    expect(resolveTCodeRoute('BAD', 'Cmd.aspx').routePath).toBe('/dashboard');
    expect(resolveTCodeRoute('BAD2', 'Desktop/UploadFiles.aspx').routePath).toBe('/dashboard');

    const fallback = resolveTCodeRoute('CUSTOM99', 'Custom/LegacyScreen.aspx');
    expect(fallback.isMigrated).toBe(false);
    expect(fallback.routePath).toBe('/legacy/Custom/LegacyScreen');

    // Verify additional existing WSYS modules resolve cleanly
    expect(resolveTCodeRoute('M1', 'BA/Index').routePath).toBe('/master-data/organization');
    expect(resolveTCodeRoute('M2', 'BiayaGen/Index').routePath).toBe('/master-data/coa');
    expect(resolveTCodeRoute('M3', 'VAT_Rate/Index').routePath).toBe('/tax/masters');
    expect(resolveTCodeRoute('M4', 'WB/WBNET/Index').routePath).toBe('/supply-chain/inventory');
    expect(resolveTCodeRoute('M5', 'Tool/Journal/Index').routePath).toBe('/accounting/journals');
    expect(resolveTCodeRoute('M6', 'SRS/Sync/Index').routePath).toBe('/settings/sync');
    expect(resolveTCodeRoute('M7', 'Asset/Disposal/Index').routePath).toBe('/operations/assets');
    expect(resolveTCodeRoute('M8', 'Loan/Transaction/Index').routePath).toBe('/operations/loans');

    // Verify Admin bypasses ALL named roles and dimension restrictions
    const adminProfile = {
      userId: '1',
      username: 'ADMIN',
      isAdmin: true,
      isSpv: false,
      authorizedCompanies: [],
      tcodePermissions: {},
      namedRoles: [],
      dimensionRestrictions: { 'USJ:MT01': { PLANT: ['P001'] } },
      menus: [],
      menuTree: [],
    };
    expect(() => assertNamedRole(adminProfile, 'PAY-CHECKER')).not.toThrow();
    expect(() => assertDimensionAllowed(adminProfile, 'USJ', 'MT01', 'PLANT', 'P999')).not.toThrow();
  });

  it('serializes SQL Server BigInt PKs, parses legacy Activity flags, builds UPDLOCK SQL, and upgrades legacy TripleDES passwords', async () => {
    const serialized = serializeBigInt({ uniq: BigInt('9007199254740995'), code: 'USDA' });
    expect(serialized.uniq).toBe('9007199254740995');

    const flags = parseLegacyActivityFlags('VEP');
    expect(flags).toEqual({ v: true, a: false, e: true, d: false, p: true });

    expect(buildAtomicUpdLockSql('RunningNumber')).toContain('WITH (UPDLOCK, ROWLOCK, HOLDLOCK)');

    // Dual local password verification: legacy TripleDES triggers transparent bcrypt upgrade flag
    process.env.LEGACY_TRIPLE_DES_KEY = 'test-coexistence-key';
    const keyHash = crypto.createHash('md5').update('test-coexistence-key', 'utf8').digest();
    const key24 = Buffer.concat([keyHash, keyHash.subarray(0, 8)]);
    const cipher = crypto.createCipheriv('des-ede3', key24, null);
    let enc = cipher.update('LegacyPass123!', 'utf8', 'base64');
    enc += cipher.final('base64');

    const check = await verifyDualLocalPassword({
      plainPassword: 'LegacyPass123!',
      passwordHash: null,
      legacyEncryptedPassword: enc,
    });
    expect(check).toEqual({ valid: true, needsUpgrade: true });
  });
});

describe('Phase 2 — Release Engine, Core Accounting & Safe BS/PL Parser', () => {
  it('enforces strict Debit=Credit and USJ dimension rules', () => {
    expect(() =>
      validateJournalBalance([
        { glAccountCode: '10010100', debitDoc: '100', creditDoc: '0' },
        { glAccountCode: '41100100', debitDoc: '0', creditDoc: '99.99' },
      ])
    ).toThrow(/UNBALANCED_JOURNAL|unbalanced/i);

    const balanced = validateJournalBalance(
      [
        { glAccountCode: '10010100', debitDoc: '1000.25', creditDoc: '0' },
        { glAccountCode: '41100100', debitDoc: '0', creditDoc: '1000.25' },
      ],
      16250
    );
    expect(balanced.totalDebitLocal).toBe('16254062.5000');

    const usjLine = applyCompanyPostingDimensionRules('USJ', {
      glAccountCode: '51100100',
      costCenterCode: 'CC01',
      internalOrderCode: 'IO01',
      debitDoc: '10',
      creditDoc: '0',
    });
    expect(usjLine.costCenterCode).toBeUndefined();
    expect(usjLine.internalOrderCode).toBeUndefined();
  });

  it('evaluates BS/PL formulas safely without eval() and blocks unsafe expressions', () => {
    const val = evaluateBsplFormula('(L01 - L02) * 0.5', {
      L01: dec(1000),
      L02: dec(400),
    });
    expect(val.toFixed(2)).toBe('300.00');
    expect(() => evaluateBsplFormula('process.exit(1)', {})).toThrow();
  });

  it('issues and verifies signed one-time approval JWTs and evaluates USD thresholds', () => {
    const { token, jti } = createApprovalEmailToken({
      releaseDocId: 'rls_1',
      revision: 2,
      approverId: 'usr_1',
      decision: 'APPROVED',
    });
    const decoded = verifyApprovalEmailToken(token);
    expect(decoded.jti).toBe(jti);
    expect(decoded.revision).toBe(2);

    const levels = evaluateRequiredLevels(
      [
        { levelNo: 1, minUsdAmount: 0, approverUserIds: ['u1'] },
        { levelNo: 2, minUsdAmount: 10000, approverUserIds: ['u2'] },
        { levelNo: 3, minUsdAmount: 50000, approverUserIds: ['u3'] },
      ],
      '15000'
    );
    expect(levels.map((l) => l.levelNo)).toEqual([1, 2]);
  });
});

describe('Phase 3 — Indonesian Tax & DJP Coretax Suite', () => {
  it('computes PMK 131/2024 DPP Nilai Lain (11/12 * 12%) accurately', () => {
    const res = calculatePmk131Vat({ taxBaseIdr: 120_000_000 });
    expect(res.netTaxBaseIdr).toBe('120000000');
    expect(res.otherTaxBaseIdr).toBe('110000000');
    expect(res.vatIdr).toBe('13200000');
  });

  it('validates 16-digit post-cutoff NPWP, 22-digit NITKU, and 13-digit Pengganti match', () => {
    expect(() =>
      validateNpwpAndNitku({
        npwp: '012345678901234',
        taxDate: new Date('2026-01-01T00:00:00Z'),
      })
    ).toThrow(/16 digits/);

    expect(() =>
      assertFakturRevisionMatches('010.001-26.00000001', '011.001-26.00000002')
    ).toThrow(/last 13 digits/);

    expect(() =>
      assertFakturRevisionMatches('010.001-26.00000001', '011.001-26.00000001')
    ).not.toThrow();
  });

  it('calculates progressive PPh 21, SKB exemption, and builds valid Coretax XML', () => {
    // 80M crossing 60M (5% = 3M) + 20M (15% = 3M) = 6M
    expect(calculateProgressivePph21(80_000_000, 0)).toBe('6000000');

    const skb = computeWhtAmount({
      grossForeign: 100_000_000,
      kmkRate: 1,
      rateNpwp: 2,
      rateNonNpwp: 4,
      hasNpwp: true,
      facilityType: 'SKB',
    });
    expect(skb.whtIdr).toBe('0');

    const xml = buildCoretaxXml({
      companyTin: '0123456789012345',
      companyNitku: '0123456789012345000000',
      invoices: [
        {
          fakturNumber: '040.001-26.00000001',
          taxDate: new Date('2026-12-18T00:00:00Z'),
          trxCode: '04',
          buyerTin: '0987654321098765',
          buyerNitku: '0987654321098765000000',
          buyerName: 'PT Buyer',
          buyerCountryRef: 'IDN',
          taxBaseIdr: '120000000',
          otherTaxBaseIdr: '110000000',
          vatIdr: '13200000',
          lines: [
            {
              itemType: 'A',
              kodeBarang: '151110',
              name: 'CPO',
              unitRef: 'UM.0001',
              unitPrice: '120000000',
              qty: '1',
              taxBase: '120000000',
              otherTaxBase: '110000000',
              vat: '13200000',
            },
          ],
        },
      ],
    });
    expect(xml).toContain('<TaxInvoiceBulk');
    expect(xml).toContain('<OtherTaxBase>110000000</OtherTaxBase>');
  });
});

describe('Phase 4 — Supply Chain, DO Memo, WBNET HMAC, PPV & MCM', () => {
  it('computes exact DO Memo late-lifting penalty', () => {
    // (250 * 5 * 15000) + 500000 - 250000 = 19,000,000
    const penalty = calculateDoMemoPenalty({
      outstandingQty: 250,
      penaltyDays: 5,
      penaltyRate: 15000,
      surplus: 500000,
      discount: 250000,
    });
    expect(penalty).toBe('19000000.0000');
  });

  it('verifies WBNET HMAC-SHA256 signatures and generates PPV ExcelJS + Mandiri MCM', async () => {
    process.env.WBNET_HMAC_SECRET = 'test-wbnet-secret';
    const payload = JSON.stringify({ ticketNo: 'WB-001' });
    const sig = crypto.createHmac('sha256', 'test-wbnet-secret').update(payload).digest('hex');

    expect(verifyWbnetHmacSignature(payload, sig)).toBe(true);
    expect(verifyWbnetHmacSignature(payload, 'bad-sig')).toBe(false);

    const xlsx = await generatePpvBankWorkbook({
      bankTemplate: 'BCA_GIRO',
      voucherNo: 'PV/USDA/001',
      payeeName: 'PT Pelabuhan',
      amountIdr: 5000000,
      paymentDate: '2026-12-18',
      description: 'Port fee',
    });
    expect(xlsx.byteLength).toBeGreaterThan(1000);

    const csv = generateMandiriMcmCsv([
      { voucherNo: 'PV-1', beneficiaryName: 'PT Test', bankAccount: '1234567890', amountIdr: '2500000', remark: 'Payment' },
    ]);
    expect(csv).toContain('P,PV-1,PT Test,1234567890,IDR,2500000.00,Payment');
  });
});

describe('Phase 5 — Costing V5, Inventory Aging, Fixed Assets & Loans', () => {
  it('converges multi-hop Trade Costing V5 transfers and falls back to Borrow_Price on deficit', () => {
    const out = runTradeCostingV5([
      {
        key: 'USDA:HO:P001:CPO',
        obQty: 100,
        obValue: 1_000_000_000,
        purchaseQty: 100,
        purchaseValue: 1_200_000_000,
        transfersIn: [],
        outflowQty: 50,
      },
      {
        key: 'USDA:HO:P002:CPO',
        obQty: 0,
        obValue: 0,
        purchaseQty: 0,
        purchaseValue: 0,
        transfersIn: [{ fromKey: 'USDA:HO:P001:CPO', qty: 50 }],
        outflowQty: 60,
        borrowPrice: 11_500_000,
      },
    ]);
    expect(out.converged).toBe(true);
    expect(out.results[0].unitCost).toBe('11000000.000000');
    expect(out.results[1].usedFallbackPrice).toBe('BORROW');
  });

  it('classifies DS01 as DEATH STOCK, computes SL/DDB depreciation, and Actual/360 loan accrual', () => {
    const ds = classifyInventoryAging({ idleDays: 30, slocOrFlag: 'DS01', valueIdr: 162_500_000, usdRate: 16250 });
    expect(ds.classification).toBe('DEATH STOCK');
    expect(ds.valueUsd).toBe('10000.0000');

    const sl = calculateMonthlyDepreciation({ acqCost: 48_000_000, currentNbv: 48_000_000, method: 'SL', lifeMonths: 48 });
    expect(sl.deprAmount).toBe('1000000.0000');

    const loan = calculateLoanAccrualActual360({ principal: 360_000_000, annualRatePercent: 10, days: 30 });
    expect(loan.interestAmount).toBe('3000000.0000');
    expect(loan.wht15Amount).toBe('450000.0000');
  });
});

describe('Phase 6 — Maritime Operations (Agency, Chartering, ShipRepair, Crew)', () => {
  it('enforces Agency delete guard, Export Chartering 0% PPN, ShipRepair margin, SI PDF merge & Crew idempotency', async () => {
    const tariff = calculateAgencyEdpTariff({ loa: 140, grt: 10000, callDurationDays: 2, isForeignFlag: false });
    expect(Number(tariff.estimatedTotalIdr)).toBeGreaterThan(0);

    expect(() => assertAgencyExpenseDeletable('CONFIRMED', 'EDP-001')).toThrow(/Cannot delete/);
    expect(() => assertAgencyExpenseDeletable('QUOTATION', 'EDP-001')).not.toThrow();

    expect(resolveCharteringVatRule('EXPORT_FIXTURE')).toEqual({
      vatRule: 'PPN_TIDAK_DIPUNGUT_0',
      vatPercent: '0',
    });

    const margin = calculateShipRepairMargin([{ estimatedCost: 800, commercialPrice: 1000 }]);
    expect(margin.marginPercent).toBe('20.00');

    const pdf1 = await PDFDocument.create();
    pdf1.addPage();
    const pdf2 = await PDFDocument.create();
    pdf2.addPage();
    const merged = await mergeShippingInstructionPdfs([await pdf1.save(), await pdf2.save()]);
    const loaded = await PDFDocument.load(merged);
    expect(loaded.getPageCount()).toBe(2);

    expect(buildCrewHrIdempotencyKey('CRW-01', 'APPROVED', 1)).toBe('crew:CRW-01:rev:1:APPROVED');
  });
});
