import { create } from 'xmlbuilder2';
import { dec, idrInt, money4 } from '@/lib/decimal';
import { prisma } from '@/lib/prisma';
import { ApiError } from '@/lib/apiResponse';

/**
 * PMK 131/2024 DPP Nilai Lain:
 * OtherTaxBase = ROUND((11/12) * NetTaxBase, 0)
 * VAT          = ROUND(12% * OtherTaxBase, 0)  [equivalently 11% * NetTaxBase]
 */
export function calculatePmk131Vat(params: {
  taxBaseIdr: string | number;
  dpDeductionIdr?: string | number;
  dppNumerator?: number;
  dppDenominator?: number;
  vatPercent?: string | number;
  isUnimposedVat?: boolean;
}) {
  const base = dec(params.taxBaseIdr);
  const dp = dec(params.dpDeductionIdr ?? 0);
  const netTaxBase = dec(Math.max(0, Number(base.minus(dp).toFixed(4))));

  if (params.isUnimposedVat) {
    return {
      netTaxBaseIdr: idrInt(netTaxBase),
      otherTaxBaseIdr: '0',
      vatIdr: '0',
    };
  }

  const num = params.dppNumerator ?? 11;
  const den = params.dppDenominator ?? 12;
  const ratePct = dec(params.vatPercent ?? 12);

  const otherTaxBase = netTaxBase.times(num).dividedBy(den).toDecimalPlaces(0);
  const vat = otherTaxBase.times(ratePct).dividedBy(100).toDecimalPlaces(0);

  return {
    netTaxBaseIdr: idrInt(netTaxBase),
    otherTaxBaseIdr: idrInt(otherTaxBase),
    vatIdr: idrInt(vat),
  };
}

export function validateNpwpAndNitku(params: {
  npwp: string;
  nitku?: string | null;
  taxDate: Date;
}) {
  const digitsNpwp = params.npwp.replace(/\D/g, '');
  const isPostCutoff = params.taxDate >= new Date('2024-07-01T00:00:00Z');
  if (isPostCutoff && digitsNpwp.length !== 16) {
    throw new ApiError('INVALID_NPWP', 'Post-cutoff NPWP/NIK must be exactly 16 digits', 422);
  }
  if (!isPostCutoff && digitsNpwp.length !== 15 && digitsNpwp.length !== 16) {
    throw new ApiError('INVALID_NPWP', 'NPWP must be 15 or 16 digits', 422);
  }
  if (params.nitku) {
    const digitsNitku = params.nitku.replace(/\D/g, '');
    if (digitsNitku.length !== 22) {
      throw new ApiError('INVALID_NITKU', 'NITKU must be exactly 22 digits (16-digit NPWP + 6-digit branch)', 422);
    }
  }
}

export function assertFakturRevisionMatches(originalFakturNo: string, revisedFakturNo: string) {
  const origDigits = originalFakturNo.replace(/\D/g, '');
  const revDigits = revisedFakturNo.replace(/\D/g, '');
  if (origDigits.slice(-13) !== revDigits.slice(-13)) {
    throw new ApiError(
      'REVISION_MISMATCH',
      'Faktur Pajak revision (Pengganti) last 13 digits must match the original Faktur number',
      422
    );
  }
}

/**
 * Progressive PPh 21 continuous yearly calculation (UU HPP / Tax_Income_Continuous_Rate)
 */
export function calculateProgressivePph21(grossIdr: string | number, priorCumulativeIdr: string | number = 0) {
  const brackets = [
    { limit: dec(60_000_000), rate: dec('0.05') },
    { limit: dec(250_000_000), rate: dec('0.15') },
    { limit: dec(500_000_000), rate: dec('0.25') },
    { limit: dec(5_000_000_000), rate: dec('0.30') },
    { limit: dec('999999999999999'), rate: dec('0.35') },
  ];

  let remaining = dec(grossIdr);
  let cursor = dec(priorCumulativeIdr);
  let totalTax = dec(0);

  for (const b of brackets) {
    if (remaining.lessThanOrEqualTo(0)) break;
    if (cursor.greaterThanOrEqualTo(b.limit)) continue;
    const room = b.limit.minus(cursor);
    const slice = remaining.lessThan(room) ? remaining : room;
    totalTax = totalTax.plus(slice.times(b.rate));
    cursor = cursor.plus(slice);
    remaining = remaining.minus(slice);
  }

  return idrInt(totalTax);
}

/**
 * Generates DJP Coretax TaxInvoiceBulk XML (TaxInvoice.xsd structure)
 */
export function buildCoretaxXml(params: {
  companyTin: string;
  companyNitku: string;
  invoices: Array<{
    fakturNumber: string;
    taxDate: Date;
    trxCode: string;
    buyerTin: string;
    buyerNitku: string;
    buyerName: string;
    buyerCountryRef: string;
    taxBaseIdr: string;
    otherTaxBaseIdr: string;
    vatIdr: string;
    lines: Array<{
      itemType: 'A' | 'B';
      kodeBarang: string;
      name: string;
      unitRef: string;
      unitPrice: string;
      qty: string;
      taxBase: string;
      otherTaxBase: string;
      vat: string;
    }>;
  }>;
}): string {
  const doc = create({ version: '1.0', encoding: 'UTF-8' })
    .ele('TaxInvoiceBulk', {
      'xmlns:xsi': 'http://www.w3.org/2001/XMLSchema-instance',
    })
    .ele('TIN')
    .txt(params.companyTin)
    .up()
    .ele('ListOfTaxInvoice');

  for (const inv of params.invoices) {
    const invNode = doc
      .ele('TaxInvoice')
      .ele('TaxInvoiceDate').txt(inv.taxDate.toISOString().slice(0, 10)).up()
      .ele('TaxInvoiceOpt').txt('Normal').up()
      .ele('TrxCode').txt(inv.trxCode).up()
      .ele('RefDesc').txt(inv.fakturNumber).up()
      .ele('SellerIDTKU').txt(params.companyNitku).up()
      .ele('BuyerTin').txt(inv.buyerTin).up()
      .ele('BuyerDocument').txt('TIN').up()
      .ele('BuyerCountry').txt(inv.buyerCountryRef || 'IDN').up()
      .ele('BuyerName').txt(inv.buyerName).up()
      .ele('BuyerIDTKU').txt(inv.buyerNitku).up();

    const listGoods = invNode.ele('ListOfGoodService');
    for (const line of inv.lines) {
      listGoods
        .ele('GoodService')
        .ele('Opt').txt(line.itemType).up()
        .ele('Code').txt(line.kodeBarang).up()
        .ele('Name').txt(line.name).up()
        .ele('Unit').txt(line.unitRef).up()
        .ele('Price').txt(idrInt(line.unitPrice)).up()
        .ele('Qty').txt(line.qty).up()
        .ele('TaxBase').txt(idrInt(line.taxBase)).up()
        .ele('OtherTaxBase').txt(idrInt(line.otherTaxBase)).up()
        .ele('VATRate').txt('12').up()
        .ele('VAT').txt(idrInt(line.vat)).up()
        .up();
    }
    listGoods.up().up();
  }

  return doc.end({ prettyPrint: true });
}

/**
 * Monitors ALL active (companyCode, kppCode) NSFP pools (fixes legacy SELECT TOP 1 bug).
 */
export async function checkAllTaxRunningNumberAlerts(authorizedCompanies?: string[]) {
  const pools = await prisma.runningNumberTax.findMany({
    where: authorizedCompanies ? { companyCode: { in: authorizedCompanies } } : undefined,
    orderBy: [{ companyCode: 'asc' }, { kppCode: 'asc' }],
  });

  return pools
    .map((p) => {
      const total = Number(p.rangeEnd - p.rangeStart + 1n);
      const used = Number(p.currentNumber - p.rangeStart + 1n);
      const utilizationPct = total > 0 ? Number(((used / total) * 100).toFixed(2)) : 0;
      return {
        id: p.id,
        companyCode: p.companyCode,
        kppCode: p.kppCode,
        prefixCode: p.prefixCode,
        used,
        total,
        remaining: Math.max(0, total - used),
        utilizationPct,
        isWarning: utilizationPct >= 75,
      };
    })
    .filter((p) => p.isWarning);
}

export function buildEfakturCsv(
  invoices: Array<{
    trxCode: string;
    revisionCode: number;
    fakturNumber: string;
    taxPeriodMonth: number;
    taxPeriodYear: number;
    taxDate: Date;
    buyerNpwp: string;
    vendorCode: string;
    taxBaseIdr: string;
    vatIdr: string;
  }>
): string {
  const header = 'FK,KD_JENIS_TRANSAKSI,FG_PENGGANTI,NOMOR_FAKTUR,MASA_PAJAK,TAHUN_PAJAK,TANGGAL_FAKTUR,NPWP,NAMA,JUMLAH_DPP,JUMLAH_PPN';
  const rows = invoices.map((i) =>
    [
      'FK',
      i.trxCode,
      i.revisionCode,
      i.fakturNumber,
      i.taxPeriodMonth,
      i.taxPeriodYear,
      i.taxDate.toISOString().slice(0, 10),
      i.buyerNpwp,
      i.vendorCode,
      idrInt(i.taxBaseIdr),
      idrInt(i.vatIdr),
    ].join(',')
  );
  return [header, ...rows].join('\n');
}

export function computeWhtAmount(params: {
  grossForeign: string | number;
  kmkRate: string | number;
  rateNpwp: string | number;
  rateNonNpwp: string | number;
  hasNpwp: boolean;
  facilityType: 'NONE' | 'SKB' | 'SK' | 'DGT';
  dgtTreatyRate?: string | number;
  isProgressivePph21?: boolean;
  priorCumulativeIdr?: string | number;
}) {
  const grossIdr = dec(params.grossForeign).times(dec(params.kmkRate)).toDecimalPlaces(0);
  if (params.facilityType === 'SKB') {
    return { grossIdr: money4(grossIdr), appliedRate: '0.0000', whtIdr: '0' };
  }
  if (params.isProgressivePph21) {
    const tax = calculateProgressivePph21(grossIdr.toFixed(0), params.priorCumulativeIdr ?? 0);
    return { grossIdr: money4(grossIdr), appliedRate: '0.0000', whtIdr: tax };
  }
  const applied =
    params.facilityType === 'DGT' && params.dgtTreatyRate !== undefined
      ? dec(params.dgtTreatyRate)
      : params.hasNpwp
        ? dec(params.rateNpwp)
        : dec(params.rateNonNpwp);
  const wht = grossIdr.times(applied).dividedBy(100).toDecimalPlaces(0);
  return {
    grossIdr: money4(grossIdr),
    appliedRate: applied.toFixed(4),
    whtIdr: idrInt(wht),
  };
}
