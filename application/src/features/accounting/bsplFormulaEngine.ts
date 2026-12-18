import { dec, Decimal, money4 } from '@/lib/decimal';
import { prisma } from '@/lib/prisma';
import { ApiError } from '@/lib/apiResponse';

/**
 * Safe recursive-descent arithmetic parser replacing legacy NCalc (zero eval()).
 * Supports +, -, *, /, unary minus, parentheses, numbers, and line codes (e.g. L01, L02).
 */
export function evaluateBsplFormula(expr: string, values: Record<string, Decimal>): Decimal {
  const tokens = expr.match(/[A-Za-z_][A-Za-z0-9_]*|\d+(?:\.\d+)?|[+\-*/()]/g);
  if (!tokens) {
    throw new ApiError('INVALID_FORMULA', `Invalid formula expression: ${expr}`, 422);
  }
  const reconstructed = tokens.join('');
  if (reconstructed !== expr.replace(/\s+/g, '')) {
    throw new ApiError('UNSAFE_FORMULA', `Disallowed characters in formula: ${expr}`, 422);
  }

  let pos = 0;

  function peek(): string | undefined {
    return tokens![pos];
  }

  function consume(expected?: string): string {
    const tok = tokens![pos++];
    if (expected && tok !== expected) {
      throw new ApiError('FORMULA_SYNTAX', `Expected '${expected}' but got '${tok ?? 'EOF'}'`, 422);
    }
    return tok;
  }

  function parseExpression(): Decimal {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left.plus(right) : left.minus(right);
    }
    return left;
  }

  function parseTerm(): Decimal {
    let left = parseFactor();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parseFactor();
      if (op === '/') {
        left = right.isZero() ? dec(0) : left.dividedBy(right);
      } else {
        left = left.times(right);
      }
    }
    return left;
  }

  function parseFactor(): Decimal {
    if (peek() === '-') {
      consume('-');
      return parseFactor().negated();
    }
    if (peek() === '(') {
      consume('(');
      const inner = parseExpression();
      consume(')');
      return inner;
    }
    const tok = consume();
    if (/^\d+(?:\.\d+)?$/.test(tok)) {
      return dec(tok);
    }
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(tok)) {
      return values[tok] ?? dec(0);
    }
    throw new ApiError('FORMULA_TOKEN', `Unexpected token '${tok}'`, 422);
  }

  const result = parseExpression();
  if (pos < tokens.length) {
    throw new ApiError('FORMULA_SYNTAX', `Unexpected trailing token '${tokens[pos]}'`, 422);
  }
  return result;
}

export async function rebuildTrialBalance(companyCode: string, fiscalYear: number, fiscalPeriod: number, actor: string) {
  const [accounts, lines, glRe] = await Promise.all([
    prisma.glAccount.findMany({ where: { companyCode } }),
    prisma.journalLine.findMany({
      where: {
        journalEntry: { companyCode, fiscalYear, fiscalPeriod, status: 'POSTED', isDeleted: false },
      },
      include: { journalEntry: true },
    }),
    prisma.glSetting.findFirst({ where: { companyCode, settingKey: 'RE' } }),
  ]);

  const byGl = new Map<string, { debit: Decimal; credit: Decimal }>();
  for (const line of lines) {
    const cur = byGl.get(line.glAccountCode) ?? { debit: dec(0), credit: dec(0) };
    cur.debit = cur.debit.plus(dec(line.debitLocal));
    cur.credit = cur.credit.plus(dec(line.creditLocal));
    byGl.set(line.glAccountCode, cur);
  }

  // Period 1 Retained Earnings rollover for P&L accounts (GL >= 40000000 & includeRe = true)
  let priorYearReRollover = dec(0);
  if (fiscalPeriod === 1) {
    const priorBalances = await prisma.glAccountBalance.findMany({
      where: { companyCode, fiscalYear: fiscalYear - 1, fiscalPeriod: 12 },
    });
    const includeReSet = new Set(
      accounts.filter((a) => a.includeRe && Number(a.code) >= 40000000).map((a) => a.code)
    );
    for (const pb of priorBalances) {
      if (includeReSet.has(pb.glAccountCode)) {
        priorYearReRollover = priorYearReRollover.plus(dec(pb.closingBalance));
      }
    }
  }

  const results = [];
  for (const acc of accounts) {
    const prevPeriod = fiscalPeriod === 1 ? { y: fiscalYear - 1, p: 12 } : { y: fiscalYear, p: fiscalPeriod - 1 };
    const prevBal = await prisma.glAccountBalance.findFirst({
      where: { companyCode, fiscalYear: prevPeriod.y, fiscalPeriod: prevPeriod.p, glAccountCode: acc.code },
    });

    const isPnLReset = fiscalPeriod === 1 && Number(acc.code) >= 40000000;
    let opening = isPnLReset ? dec(0) : dec(prevBal?.closingBalance ?? 0);
    if (fiscalPeriod === 1 && glRe && acc.code === glRe.glAccountCode) {
      opening = opening.plus(priorYearReRollover);
    }

    const mv = byGl.get(acc.code) ?? { debit: dec(0), credit: dec(0) };
    const closing = opening.plus(mv.debit).minus(mv.credit);

    const saved = await prisma.glAccountBalance.upsert({
      where: {
        companyCode_fiscalYear_fiscalPeriod_glAccountCode_businessArea: {
          companyCode,
          fiscalYear,
          fiscalPeriod,
          glAccountCode: acc.code,
          businessArea: '*',
        },
      },
      update: {
        openingBalance: money4(opening),
        debitTotal: money4(mv.debit),
        creditTotal: money4(mv.credit),
        closingBalance: money4(closing),
        updatedBy: actor,
      },
      create: {
        companyCode,
        fiscalYear,
        fiscalPeriod,
        glAccountCode: acc.code,
        businessArea: '*',
        openingBalance: money4(opening),
        debitTotal: money4(mv.debit),
        creditTotal: money4(mv.credit),
        closingBalance: money4(closing),
        createdBy: actor,
        updatedBy: actor,
      },
    });
    results.push({ ...saved, glName: acc.name, accountType: acc.accountType });
  }

  return results;
}

export async function computeBsplReport(
  companyCode: string,
  reportType: string,
  fiscalYear: number,
  fiscalPeriod: number
) {
  const [defs, balances] = await Promise.all([
    prisma.bsplSet.findMany({
      where: { companyCode, reportType },
      orderBy: { lineNo: 'asc' },
    }),
    prisma.glAccountBalance.findMany({
      where: { companyCode, fiscalYear, fiscalPeriod },
    }),
  ]);

  const computedMap: Record<string, Decimal> = {};
  const rows = [];

  for (const def of defs) {
    let val = dec(0);
    if (def.lineType === 'GL_RANGE' && def.glFrom && def.glTo) {
      for (const b of balances) {
        if (b.glAccountCode >= def.glFrom && b.glAccountCode <= def.glTo) {
          // Revenue/Liability/Equity typically carry credit balances; display natural magnitude for P&L
          const raw = dec(b.closingBalance);
          val = val.plus(def.glFrom.startsWith('4') ? raw.negated() : raw);
        }
      }
    } else if (def.lineType === 'FORMULA' && def.formulaExpr) {
      val = evaluateBsplFormula(def.formulaExpr, computedMap);
    }

    computedMap[def.lineCode] = val;
    rows.push({
      lineNo: def.lineNo,
      lineCode: def.lineCode,
      label: def.label,
      lineType: def.lineType,
      amount: money4(val),
    });
  }

  return rows;
}
