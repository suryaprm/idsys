import { PDFDocument } from 'pdf-lib';
import { dec, money4 } from '@/lib/decimal';
import { ApiError } from '@/lib/apiResponse';

/**
 * Agency EDP LOA/GRT tariff auto-pricing with PNBP, stamp duty, and VAT.
 */
export function calculateAgencyEdpTariff(params: {
  loa: string | number;
  grt: string | number;
  callDurationDays: number;
  isForeignFlag: boolean;
}) {
  const loa = dec(params.loa);
  const grt = dec(params.grt);
  const days = dec(Math.max(1, params.callDurationDays));
  const flagMultiplier = params.isForeignFlag ? dec('1.5') : dec('1.0');

  const pnbp = grt.times(750).times(flagMultiplier).plus(loa.times(15000).times(days));
  const agencyFee = dec(12_000_000).plus(grt.times(400));
  const stampDuty = dec(10_000);
  const vat = agencyFee.times('0.11');
  const total = pnbp.plus(agencyFee).plus(stampDuty).plus(vat);

  return {
    pnbpAmountIdr: money4(pnbp),
    agencyFeeIdr: money4(agencyFee),
    stampDutyIdr: money4(stampDuty),
    vatIdr: money4(vat),
    estimatedTotalIdr: money4(total),
  };
}

/**
 * Replaces SQL Server sp_set_session_context delete trigger on Agency Port Expenses.
 */
export function assertAgencyExpenseDeletable(edpStatus: string, edpNo: string) {
  const locked = ['CONFIRMED', 'BILLING', 'FINAL_INVOICE', 'CLOSED'];
  if (locked.includes(edpStatus)) {
    throw new ApiError(
      'AGENCY_EXPENSE_PROTECTED',
      `Cannot delete port expense on Agency EDP ${edpNo} once status is ${edpStatus}`,
      409
    );
  }
}

/**
 * Chartering VAT rule: Export Fixture/Annex enforces PPN Tidak Dipungut (0%)
 */
export function resolveCharteringVatRule(mode: 'DOMESTIC_SPAL' | 'EXPORT_FIXTURE') {
  return mode === 'EXPORT_FIXTURE'
    ? { vatRule: 'PPN_TIDAK_DIPUNGUT_0' as const, vatPercent: '0' }
    : { vatRule: 'NORMAL' as const, vatPercent: '11' };
}

/**
 * ShipRepair Commercial gross margin calculation (Decimal)
 */
export function calculateShipRepairMargin(lines: Array<{ estimatedCost: string | number; commercialPrice: string | number }>) {
  let totalCost = dec(0);
  let totalCommercial = dec(0);
  for (const l of lines) {
    totalCost = totalCost.plus(dec(l.estimatedCost));
    totalCommercial = totalCommercial.plus(dec(l.commercialPrice));
  }
  const grossProfit = totalCommercial.minus(totalCost);
  const marginPercent = totalCommercial.isZero()
    ? dec(0)
    : grossProfit.dividedBy(totalCommercial).times(100);
  return {
    totalCost: money4(totalCost),
    totalCommercial: money4(totalCommercial),
    grossProfit: money4(grossProfit),
    marginPercent: marginPercent.toDecimalPlaces(2).toFixed(2),
  };
}

/**
 * Merges multiple PDF buffers into one Chartering Shipping Instruction (SI) PDF via pdf-lib.
 */
export async function mergeShippingInstructionPdfs(pdfBuffers: Uint8Array[]): Promise<Uint8Array> {
  const merged = await PDFDocument.create();
  for (const buf of pdfBuffers) {
    const src = await PDFDocument.load(buf);
    const pages = await merged.copyPages(src, src.getPageIndices());
    for (const p of pages) merged.addPage(p);
  }
  return merged.save();
}

export function buildCrewHrIdempotencyKey(crewCode: string, status: string, revision: number): string {
  return `crew:${crewCode}:rev:${revision}:${status}`;
}
