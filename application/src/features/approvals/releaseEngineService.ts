import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { prisma } from '@/lib/prisma';
import { dec, money4 } from '@/lib/decimal';
import { ApiError } from '@/lib/apiResponse';

export interface MatrixLevel {
  levelNo: number;
  minUsdAmount: number;
  approverUserIds: string[];
}

export interface ApprovalStepRecord {
  levelNo: number;
  approverId: string;
  approverName: string;
  decision: 'APPROVED' | 'REJECTED';
  comment?: string;
  decidedAt: string;
  channel: 'WEB' | 'EMAIL_JWT' | 'LINE';
}

function getApprovalSecret(): string {
  return process.env.JWT_APPROVAL_SECRET || process.env.JWT_SECRET || 'idsys-approval-fallback-key-32ch';
}

export function createApprovalEmailToken(params: {
  releaseDocId: string;
  revision: number;
  approverId: string;
  decision: 'APPROVED' | 'REJECTED';
}): { token: string; jti: string } {
  const jti = crypto.randomUUID();
  const token = jwt.sign(
    { ...params, jti, purpose: 'RELEASE_APPROVAL' },
    getApprovalSecret(),
    { expiresIn: '48h' }
  );
  return { token, jti };
}

export function verifyApprovalEmailToken(token: string): {
  releaseDocId: string;
  revision: number;
  approverId: string;
  decision: 'APPROVED' | 'REJECTED';
  jti: string;
} {
  try {
    const decoded = jwt.verify(token, getApprovalSecret()) as Record<string, unknown>;
    if (decoded.purpose !== 'RELEASE_APPROVAL') {
      throw new ApiError('INVALID_TOKEN', 'Invalid approval token purpose', 400);
    }
    return {
      releaseDocId: String(decoded.releaseDocId),
      revision: Number(decoded.revision),
      approverId: String(decoded.approverId),
      decision: decoded.decision === 'REJECTED' ? 'REJECTED' : 'APPROVED',
      jti: String(decoded.jti),
    };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError('TOKEN_EXPIRED', 'Approval token is invalid or expired', 401);
  }
}

export function evaluateRequiredLevels(levels: MatrixLevel[], usdAmount: string): MatrixLevel[] {
  const usd = dec(usdAmount);
  return [...levels]
    .sort((a, b) => a.levelNo - b.levelNo)
    .filter((lvl) => usd.greaterThanOrEqualTo(dec(lvl.minUsdAmount)));
}

export async function submitForRelease(params: {
  companyCode: string;
  docType: string;
  docId: string;
  docNo: string;
  amountLocal: string;
  summaryText: string;
  actor: string;
}) {
  // Convert to USD via latest daily rate
  const fx = await prisma.currencyRate.findFirst({
    where: { companyCode: params.companyCode, fromCurrency: 'USD', toCurrency: 'IDR', rateType: 'D' },
    orderBy: { rateDate: 'desc' },
  });
  const usdRate = fx ? dec(fx.rate) : dec(16250);
  const usdAmount = money4(dec(params.amountLocal).dividedBy(usdRate));

  return prisma.$transaction(async (tx) => {
    const existing = await tx.releaseDoc.findFirst({
      where: { docType: params.docType, docId: params.docId, isActive: true },
      orderBy: { revision: 'desc' },
    });

    const nextRevision = existing ? existing.revision + 1 : 1;

    if (existing) {
      await tx.releaseDoc.update({
        where: { id: existing.id },
        data: { isActive: false, updatedBy: params.actor },
      });
    }

    return tx.releaseDoc.create({
      data: {
        companyCode: params.companyCode,
        docType: params.docType,
        docId: params.docId,
        docNo: params.docNo,
        revision: nextRevision,
        isActive: true,
        status: 'HOLD',
        currentLevel: 1,
        usdAmount,
        summaryText: params.summaryText,
        stepsJson: '[]',
        consumedJtis: '[]',
        createdBy: params.actor,
        updatedBy: params.actor,
      },
    });
  });
}

export async function processApprovalDecision(params: {
  releaseDocId: string;
  approverId: string;
  approverName: string;
  decision: 'APPROVED' | 'REJECTED';
  comment?: string;
  channel: 'WEB' | 'EMAIL_JWT' | 'LINE';
  expectedRevision?: number;
  jti?: string;
}) {
  if (params.decision === 'REJECTED' && !params.comment?.trim()) {
    throw new ApiError('COMMENT_REQUIRED', 'Rejection comment is mandatory', 422);
  }

  return prisma.$transaction(async (tx) => {
    const doc = await tx.releaseDoc.findUnique({ where: { id: params.releaseDocId } });
    if (!doc || doc.isDeleted) {
      throw new ApiError('NOT_FOUND', 'Release document not found', 404);
    }
    if (!doc.isActive) {
      throw new ApiError('STALE_REVISION', 'Document was revised; this approval request is superseded', 409);
    }
    if (params.expectedRevision && doc.revision !== params.expectedRevision) {
      throw new ApiError('STALE_REVISION', 'Approval token matches an outdated document revision', 409);
    }
    if (doc.status !== 'HOLD') {
      throw new ApiError('ALREADY_DECIDED', `Document is already ${doc.status}`, 409);
    }

    const consumedJtis: string[] = doc.consumedJtis ? (JSON.parse(doc.consumedJtis) as string[]) : [];
    if (params.jti && consumedJtis.includes(params.jti)) {
      throw new ApiError('TOKEN_REPLAYED', 'This one-time email approval token has already been used', 409);
    }

    const steps: ApprovalStepRecord[] = doc.stepsJson
      ? (JSON.parse(doc.stepsJson) as ApprovalStepRecord[])
      : [];
    steps.push({
      levelNo: doc.currentLevel,
      approverId: params.approverId,
      approverName: params.approverName,
      decision: params.decision,
      comment: params.comment,
      decidedAt: new Date().toISOString(),
      channel: params.channel,
    });

    const matrix = await tx.releaseMatrix.findFirst({
      where: { companyCode: doc.companyCode, docType: doc.docType, isActive: true },
    });

    const requiredLevels = matrix
      ? evaluateRequiredLevels(JSON.parse(matrix.levelsJson) as MatrixLevel[], doc.usdAmount.toString())
      : [{ levelNo: 1, minUsdAmount: 0, approverUserIds: [] }];

    let nextStatus: 'HOLD' | 'APPROVED' | 'REJECTED' = doc.status as 'HOLD' | 'APPROVED' | 'REJECTED';
    let nextLevel = doc.currentLevel;

    if (params.decision === 'REJECTED') {
      nextStatus = 'REJECTED';
    } else if (doc.currentLevel >= Math.max(1, requiredLevels.length)) {
      nextStatus = 'APPROVED';
    } else {
      nextLevel = doc.currentLevel + 1;
    }

    const updated = await tx.releaseDoc.update({
      where: { id: doc.id },
      data: {
        status: nextStatus,
        currentLevel: nextLevel,
        stepsJson: JSON.stringify(steps),
        consumedJtis: JSON.stringify(params.jti ? [...consumedJtis, params.jti] : consumedJtis),
        updatedBy: params.approverName,
      },
    });

    // Post-final-approval domain hooks
    if (nextStatus === 'APPROVED') {
      if (doc.docType === 'PRJ') {
        const prj = await tx.projectMaster.findUnique({ where: { id: doc.docId } });
        if (prj) {
          await tx.projectMaster.update({
            where: { id: prj.id },
            data: { budget: prj.budgetTemp.gt(0) ? prj.budgetTemp : prj.budget, status: 'APPROVED', updatedBy: params.approverName },
          });
        }
      } else if (doc.docType === 'AGENCY') {
        await tx.agencyEdp.updateMany({
          where: { id: doc.docId },
          data: { status: 'CONFIRMED', updatedBy: params.approverName },
        });
      }
    }

    return updated;
  });
}
