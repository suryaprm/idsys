import { prisma } from '@/lib/prisma';
import { dec, money4, rate8 } from '@/lib/decimal';
import { ApiError } from '@/lib/apiResponse';
import { assertPeriodOpen } from '@/lib/closingGuard';
import { generateAtomicRunningNumber } from '@/lib/runningNumber';

export interface JournalLineInput {
  glAccountCode: string;
  businessArea?: string;
  plantCode?: string;
  costCenterCode?: string;
  functionalAreaCode?: string;
  internalOrderCode?: string;
  vendorCode?: string;
  specialGlCode?: string;
  assetId?: string;
  materialCode?: string;
  debitDoc: string | number;
  creditDoc: string | number;
  dueDate?: string;
  lineText?: string;
}

export interface CreateJournalInput {
  idempotencyKey?: string;
  companyCode: string;
  docType: string;
  postingDate: Date;
  fiscalPeriod?: number;
  currencyCode: string;
  fxRateLocal?: string | number;
  fxRateGroup?: string | number;
  referenceNo?: string;
  description: string;
  sourceModule?: string;
  sourceDocId?: string;
  lines: JournalLineInput[];
  actor: string;
  skipPeriodCheck?: boolean;
}

/**
 * Explicit domain posting rules replacing legacy hidden DAL interceptors in SQL.SaveDataTable.
 */
export function applyCompanyPostingDimensionRules(companyCode: string, line: JournalLineInput): JournalLineInput {
  if (companyCode === 'USJ') {
    return { ...line, costCenterCode: undefined, internalOrderCode: undefined };
  }
  return line;
}

export function validateJournalBalance(lines: JournalLineInput[], fxRateLocal: string | number = 1) {
  if (lines.length < 2) {
    throw new ApiError('MIN_LINES', 'Journal entry requires at least 2 lines', 422);
  }
  const rate = dec(fxRateLocal);
  if (rate.lessThanOrEqualTo(0)) {
    throw new ApiError('INVALID_FX_RATE', 'FX rate must be positive', 422);
  }

  let totalDebitDoc = dec(0);
  let totalCreditDoc = dec(0);
  let totalDebitLocal = dec(0);
  let totalCreditLocal = dec(0);

  const normalized = lines.map((raw, idx) => {
    const dDoc = dec(raw.debitDoc);
    const cDoc = dec(raw.creditDoc);
    if (dDoc.isNegative() || cDoc.isNegative()) {
      throw new ApiError('NEGATIVE_AMOUNT', `Line ${idx + 1}: debit/credit cannot be negative`, 422);
    }
    if (dDoc.greaterThan(0) && cDoc.greaterThan(0)) {
      throw new ApiError('BOTH_SIDES', `Line ${idx + 1}: cannot have both debit and credit`, 422);
    }
    const dLoc = dDoc.times(rate).toDecimalPlaces(4);
    const cLoc = cDoc.times(rate).toDecimalPlaces(4);

    totalDebitDoc = totalDebitDoc.plus(dDoc);
    totalCreditDoc = totalCreditDoc.plus(cDoc);
    totalDebitLocal = totalDebitLocal.plus(dLoc);
    totalCreditLocal = totalCreditLocal.plus(cLoc);

    return {
      ...raw,
      lineNo: idx + 1,
      debitDoc: money4(dDoc),
      creditDoc: money4(cDoc),
      debitLocal: money4(dLoc),
      creditLocal: money4(cLoc),
    };
  });

  if (!totalDebitDoc.equals(totalCreditDoc) || !totalDebitLocal.equals(totalCreditLocal)) {
    throw new ApiError(
      'UNBALANCED_JOURNAL',
      `Journal unbalanced: Debit=${money4(totalDebitLocal)} vs Credit=${money4(totalCreditLocal)}`,
      422
    );
  }

  if (totalDebitLocal.isZero()) {
    throw new ApiError('ZERO_JOURNAL', 'Journal total cannot be zero', 422);
  }

  return {
    normalized,
    totalDebitLocal: money4(totalDebitLocal),
    totalCreditLocal: money4(totalCreditLocal),
  };
}

export async function postJournalEntry(input: CreateJournalInput) {
  if (input.idempotencyKey) {
    const existing = await prisma.journalEntry.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: { lines: true },
    });
    if (existing) return existing;
  }

  if (!input.skipPeriodCheck) {
    await assertPeriodOpen({
      companyCode: input.companyCode,
      moduleType: 'INV',
      postingDate: input.postingDate,
    });
  }

  const fxLocal = input.fxRateLocal ?? 1;
  const fxGroup = input.fxRateGroup ?? dec(1).dividedBy(16250);
  const cleanedLines = input.lines.map((l) => applyCompanyPostingDimensionRules(input.companyCode, l));
  const { normalized } = validateJournalBalance(cleanedLines, fxLocal);

  const fiscalYear = input.postingDate.getUTCFullYear();
  const fiscalPeriod = input.fiscalPeriod ?? input.postingDate.getUTCMonth() + 1;
  if (fiscalPeriod < 1 || fiscalPeriod > 16) {
    throw new ApiError('INVALID_PERIOD', 'Fiscal period must be between 1 and 16 (Period 13+ supported)', 422);
  }

  const { documentNumber } = await generateAtomicRunningNumber({
    companyCode: input.companyCode,
    docType: input.docType,
    date: input.postingDate,
    actor: input.actor,
  });

  return prisma.journalEntry.create({
    data: {
      companyCode: input.companyCode,
      docNo: documentNumber,
      docType: input.docType,
      postingDate: input.postingDate,
      fiscalYear,
      fiscalPeriod,
      currencyCode: input.currencyCode,
      fxRateLocal: rate8(fxLocal),
      fxRateGroup: rate8(fxGroup),
      referenceNo: input.referenceNo,
      description: input.description,
      status: 'POSTED',
      sourceModule: input.sourceModule,
      sourceDocId: input.sourceDocId,
      idempotencyKey: input.idempotencyKey,
      createdBy: input.actor,
      updatedBy: input.actor,
      lines: {
        create: normalized.map((l) => ({
          lineNo: l.lineNo,
          glAccountCode: l.glAccountCode,
          businessArea: l.businessArea,
          plantCode: l.plantCode,
          costCenterCode: l.costCenterCode,
          functionalAreaCode: l.functionalAreaCode,
          internalOrderCode: l.internalOrderCode,
          vendorCode: l.vendorCode,
          specialGlCode: l.specialGlCode,
          assetId: l.assetId,
          materialCode: l.materialCode,
          debitDoc: l.debitDoc,
          creditDoc: l.creditDoc,
          debitLocal: l.debitLocal,
          creditLocal: l.creditLocal,
          debitGroup: money4(dec(l.debitLocal).times(dec(fxGroup))),
          creditGroup: money4(dec(l.creditLocal).times(dec(fxGroup))),
          dueDate: l.dueDate ? new Date(l.dueDate) : null,
          lineText: l.lineText,
          createdBy: input.actor,
          updatedBy: input.actor,
        })),
      },
    },
    include: { lines: true },
  });
}

export async function reverseJournalEntry(journalId: string, reversalDate: Date, actor: string) {
  const original = await prisma.journalEntry.findUnique({
    where: { id: journalId },
    include: { lines: true },
  });
  if (!original || original.isDeleted) {
    throw new ApiError('NOT_FOUND', 'Journal entry not found', 404);
  }
  if (original.status === 'REVERSED') {
    throw new ApiError('ALREADY_REVERSED', 'Journal entry is already reversed', 409);
  }

  const clearedLines = original.lines.filter((l) => l.isCleared);
  if (clearedLines.length > 0) {
    throw new ApiError(
      'CLEARED_LINE_REVERSAL_BLOCKED',
      `Cannot reverse journal ${original.docNo}: ${clearedLines.length} line(s) are cleared. Reverse Clearing first.`,
      409
    );
  }

  const reversal = await postJournalEntry({
    companyCode: original.companyCode,
    docType: 'MC',
    postingDate: reversalDate,
    currencyCode: original.currencyCode,
    fxRateLocal: original.fxRateLocal.toString(),
    fxRateGroup: original.fxRateGroup.toString(),
    referenceNo: original.docNo,
    description: `Reversal of ${original.docNo}: ${original.description}`,
    sourceModule: 'REVERSAL',
    sourceDocId: original.id,
    actor,
    lines: original.lines.map((l) => ({
      glAccountCode: l.glAccountCode,
      businessArea: l.businessArea ?? undefined,
      plantCode: l.plantCode ?? undefined,
      costCenterCode: l.costCenterCode ?? undefined,
      functionalAreaCode: l.functionalAreaCode ?? undefined,
      internalOrderCode: l.internalOrderCode ?? undefined,
      vendorCode: l.vendorCode ?? undefined,
      specialGlCode: l.specialGlCode ?? undefined,
      debitDoc: l.creditDoc.toString(),
      creditDoc: l.debitDoc.toString(),
      lineText: `REV ${l.lineText ?? ''}`.trim(),
    })),
  });

  await prisma.journalEntry.update({
    where: { id: original.id },
    data: {
      status: 'REVERSED',
      reversedAt: new Date(),
      reversedBy: actor,
      reversalEntryId: reversal.id,
      updatedBy: actor,
    },
  });

  return reversal;
}
