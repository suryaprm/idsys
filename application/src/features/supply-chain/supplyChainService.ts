import crypto from 'node:crypto';
import ExcelJS from 'exceljs';
import { dec, money4 } from '@/lib/decimal';
import { terbilang } from '@/lib/terbilang';
import { ApiError } from '@/lib/apiResponse';
import { prisma } from '@/lib/prisma';

/**
 * Exact legacy DO Memo late-lifting penalty formula:
 * Total_Denda = (Outstanding_Qty * Hari_Denda * Nominal_Denda) + Surplus - Discount
 */
export function calculateDoMemoPenalty(params: {
  outstandingQty: string | number;
  penaltyDays: number;
  penaltyRate: string | number;
  surplus?: string | number;
  discount?: string | number;
}) {
  const qty = dec(params.outstandingQty);
  const days = dec(Math.max(0, params.penaltyDays));
  const rate = dec(params.penaltyRate);
  const surplus = dec(params.surplus ?? 0);
  const discount = dec(params.discount ?? 0);
  const total = qty.times(days).times(rate).plus(surplus).minus(discount);
  return money4(total.isNegative() ? 0 : total);
}

/**
 * Budget guard replacing SQL.onBudget with tolerance support.
 */
export async function assertProjectBudgetAvailable(projectId: string, requestedAmount: string | number) {
  const project = await prisma.projectMaster.findUnique({ where: { id: projectId } });
  if (!project || project.isDeleted) {
    throw new ApiError('PROJECT_NOT_FOUND', 'Project WBS not found', 404);
  }
  const toleranceMultiplier = dec(1).plus(dec(project.autoTolerance).dividedBy(100));
  const ceiling = dec(project.budget).times(toleranceMultiplier);
  const projected = dec(project.committedAmt).plus(dec(project.actualAmt)).plus(dec(requestedAmount));

  if (projected.greaterThan(ceiling)) {
    throw new ApiError(
      'BUDGET_EXCEEDED',
      `Requested ${money4(requestedAmount)} exceeds available budget ceiling ${money4(ceiling)} for project ${project.projectNo}`,
      409
    );
  }
}

/**
 * HMAC-SHA256 verification for WBNET weighbridge webhook (replaces unauthenticated WBNET.asmx)
 */
export function verifyWbnetHmacSignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret = process.env.WBNET_HMAC_SECRET;
  if (!secret || !signatureHeader) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signatureHeader.replace(/^sha256=/, ''), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Generates PPV Bank Giro/Cheque/RTGS ExcelJS workbook with Indonesian Terbilang.
 */
export async function generatePpvBankWorkbook(params: {
  bankTemplate: string;
  voucherNo: string;
  payeeName: string;
  amountIdr: string | number;
  paymentDate: string;
  description: string;
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(params.bankTemplate || 'BCA_GIRO');
  ws.columns = [
    { header: 'Field', key: 'field', width: 24 },
    { header: 'Value', key: 'value', width: 58 },
  ];
  ws.addRow({ field: 'Template', value: params.bankTemplate });
  ws.addRow({ field: 'Voucher No', value: params.voucherNo });
  ws.addRow({ field: 'Payment Date', value: params.paymentDate });
  ws.addRow({ field: 'Payee', value: params.payeeName });
  ws.addRow({ field: 'Amount (IDR)', value: Number(dec(params.amountIdr).toFixed(2)) });
  ws.addRow({ field: 'Terbilang', value: terbilang(params.amountIdr, 'Rupiah') });
  ws.addRow({ field: 'Description', value: params.description });

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

/**
 * Mandiri Cash Management (MCM1-MCM3) batch CSV generator
 */
export function generateMandiriMcmCsv(
  payments: Array<{
    voucherNo: string;
    beneficiaryName: string;
    bankAccount: string;
    amountIdr: string;
    remark: string;
  }>
): string {
  const header = 'P,VOUCHER_NO,BENEFICIARY_NAME,ACCOUNT_NO,CURRENCY,AMOUNT,REMARK';
  const rows = payments.map((p) =>
    ['P', p.voucherNo, p.beneficiaryName.replaceAll(',', ' '), p.bankAccount, 'IDR', dec(p.amountIdr).toFixed(2), p.remark.replaceAll(',', ' ')].join(',')
  );
  return [header, ...rows].join('\n');
}
