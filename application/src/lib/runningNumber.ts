import { prisma } from './prisma';

export type ResetScope = 'GLOBAL' | 'YEARLY' | 'MONTHLY';

const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

export function nextAlphaPrefix(current: string): string {
  if (!current) return 'A';
  const chars = current.toUpperCase().split('');
  let i = chars.length - 1;
  while (i >= 0) {
    if (chars[i] !== 'Z') {
      chars[i] = String.fromCharCode(chars[i].charCodeAt(0) + 1);
      return chars.join('');
    }
    chars[i] = 'A';
    i--;
  }
  return `Z${'A'.repeat(chars.length)}`;
}

export function formatRunningNumberTemplate(
  template: string,
  date: Date,
  companyCode: string,
  alphaPrefix: string,
  sequence: number,
  digits: number,
  tokens: Record<string, string> = {}
): string {
  const y4 = String(date.getUTCFullYear());
  const y2 = y4.slice(-2);
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const mmRoman = ROMAN_MONTHS[date.getUTCMonth()] ?? 'I';

  let prefix = template
    .replaceAll('@COY', companyCode)
    .replaceAll('@Y4', y4)
    .replaceAll('@Y2', y2)
    .replaceAll('@MONTH', mm)
    .replaceAll('@MMRoman', mmRoman);

  for (const [k, v] of Object.entries(tokens)) {
    prefix = prefix.replaceAll(k.startsWith('@') ? k : `@${k}`, v);
  }

  const seqPadded = String(sequence).padStart(digits, '0');
  return `${prefix}${alphaPrefix}${seqPadded}`;
}

/**
 * Atomic SQL Server running number generator using `WITH (UPDLOCK, ROWLOCK, HOLDLOCK)`
 * inside a transaction (eliminates legacy SELECT TOP 1 race conditions without breaking table schema).
 */
export async function generateAtomicRunningNumber(params: {
  companyCode: string;
  docType: string;
  date?: Date;
  resetScope?: ResetScope;
  prefixTemplate?: string;
  digits?: number;
  tokens?: Record<string, string>;
  actor?: string;
}) {
  const date = params.date ?? new Date();
  const resetScope = params.resetScope ?? 'MONTHLY';
  const digits = params.digits ?? 5;
  const actor = params.actor ?? 'SYSTEM';
  const y4 = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const periodKey =
    resetScope === 'GLOBAL' ? 'GLOBAL' : resetScope === 'YEARLY' ? `${y4}` : `${y4}-${mm}`;
  const defaultTemplate = params.prefixTemplate ?? `${params.docType}/@COY/@Y2@MONTH/`;

  return prisma.$transaction(async (tx) => {
    await tx.runningNumber.upsert({
      where: {
        companyCode_docType_periodKey: {
          companyCode: params.companyCode,
          docType: params.docType,
          periodKey,
        },
      },
      update: {},
      create: {
        companyCode: params.companyCode,
        docType: params.docType,
        resetScope,
        periodKey,
        prefixTemplate: defaultTemplate,
        alphaPrefix: '',
        lastSequence: 0,
        digits,
        createdBy: actor,
        updatedBy: actor,
      },
    });

    // SQL Server atomic row lock: WITH (UPDLOCK, ROWLOCK, HOLDLOCK)
    const rows = await tx.$queryRaw<
      Array<{ id: string; prefixTemplate: string; alphaPrefix: string; lastSequence: number; digits: number }>
    >`SELECT TOP 1 id, prefixTemplate, alphaPrefix, lastSequence, digits FROM dbo.RunningNumber WITH (UPDLOCK, ROWLOCK, HOLDLOCK) WHERE Coy = ${params.companyCode} AND docType = ${params.docType} AND periodKey = ${periodKey}`;

    const row = rows[0];
    const maxSeq = 10 ** row.digits - 1;
    let nextSeq = row.lastSequence + 1;
    let nextAlpha = row.alphaPrefix;

    if (nextSeq > maxSeq) {
      nextSeq = 1;
      nextAlpha = nextAlphaPrefix(row.alphaPrefix);
    }

    await tx.runningNumber.update({
      where: { id: row.id },
      data: {
        lastSequence: nextSeq,
        alphaPrefix: nextAlpha,
        updatedBy: actor,
      },
    });

    const documentNumber = formatRunningNumberTemplate(
      row.prefixTemplate,
      date,
      params.companyCode,
      nextAlpha,
      nextSeq,
      row.digits,
      params.tokens
    );

    return { documentNumber, alphaPrefix: nextAlpha, sequence: nextSeq, periodKey };
  });
}
