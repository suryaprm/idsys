import { prisma } from './prisma';
import { ApiError } from './apiResponse';

export type ClosingModuleType = 'INV' | 'MNT' | 'TRADE' | 'NONTRADE' | 'VATIN' | 'VATOUT' | 'TB';

export async function assertPeriodOpen(params: {
  companyCode: string;
  businessArea?: string;
  moduleType: ClosingModuleType;
  postingDate: Date;
}) {
  const rule =
    (params.businessArea
      ? await prisma.closingModule.findFirst({
          where: {
            companyCode: params.companyCode,
            businessArea: params.businessArea,
            moduleType: params.moduleType,
          },
        })
      : null) ??
    (await prisma.closingModule.findFirst({
      where: {
        companyCode: params.companyCode,
        businessArea: '*',
        moduleType: params.moduleType,
      },
    }));

  if (!rule) {
    throw new ApiError(
      'PERIOD_NOT_CONFIGURED',
      `Posting window not configured for ${params.companyCode} (${params.moduleType})`,
      422
    );
  }

  if (params.postingDate < rule.openFrom || params.postingDate > rule.openTo) {
    throw new ApiError(
      'PERIOD_CLOSED',
      `Posting date ${params.postingDate.toISOString().slice(0, 10)} is outside open window (${rule.openFrom.toISOString().slice(0, 10)} to ${rule.openTo.toISOString().slice(0, 10)}) for ${params.moduleType}`,
      409
    );
  }
}

export async function assertTaxPeriodOpen(companyCode: string, direction: 'IN' | 'OUT', taxDate: Date) {
  const rule = await prisma.closingTaxModule.findFirst({
    where: { companyCode, taxDirection: direction },
  });
  if (!rule) return;
  if (taxDate < rule.openFrom || taxDate > rule.openTo) {
    throw new ApiError(
      'TAX_PERIOD_CLOSED',
      `Tax ${direction} period is closed for ${taxDate.toISOString().slice(0, 10)}`,
      409
    );
  }
}

export async function assertStockNotFrozen(params: {
  companyCode: string;
  postingDate: Date;
  businessArea?: string;
  plantCode?: string;
  slocCode?: string;
  materialCode?: string;
}) {
  const activeFreezes = await prisma.freezeStockSet.findMany({
    where: {
      companyCode: params.companyCode,
      isActive: true,
      effectiveFrom: { lte: params.postingDate },
      effectiveTo: { gte: params.postingDate },
    },
  });

  for (const f of activeFreezes) {
    const matchGlobal = f.isGlobal;
    const matchBa = !f.businessArea || f.businessArea === params.businessArea;
    const matchPlant = !f.plantCode || f.plantCode === params.plantCode;
    const matchSloc = !f.slocCode || f.slocCode === params.slocCode;
    const matchMat = !f.materialCode || f.materialCode === params.materialCode;

    if (matchGlobal || (matchBa && matchPlant && matchSloc && matchMat)) {
      throw new ApiError(
        'STOCK_FROZEN',
        `Stock movement blocked by FreezeStock version #${f.versionNo} (${f.effectiveFrom.toISOString().slice(0, 10)} to ${f.effectiveTo.toISOString().slice(0, 10)})`,
        409
      );
    }
  }
}
