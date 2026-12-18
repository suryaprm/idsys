import { NextRequest } from 'next/server';
import { z } from 'zod';
import {
  processApprovalDecision,
  verifyApprovalEmailToken,
} from '@/features/approvals/releaseEngineService';
import { handleApiError, ok } from '@/lib/apiResponse';

const schema = z.object({
  token: z.string().min(10),
  comment: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = schema.parse(await req.json());
    const claims = verifyApprovalEmailToken(body.token);

    const updated = await processApprovalDecision({
      releaseDocId: claims.releaseDocId,
      approverId: claims.approverId,
      approverName: `EmailApprover(${claims.approverId})`,
      decision: claims.decision,
      comment: body.comment,
      channel: 'EMAIL_JWT',
      expectedRevision: claims.revision,
      jti: claims.jti,
    });

    return ok({ releaseDocId: updated.id, status: updated.status, currentLevel: updated.currentLevel });
  } catch (err) {
    return handleApiError(err);
  }
}
