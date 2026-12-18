import { requireSession } from '@/lib/auth';
import { compileRbacProfile } from '@/lib/rbac';
import { handleApiError, ok } from '@/lib/apiResponse';

export async function GET() {
  try {
    const session = await requireSession();
    const rbac = await compileRbacProfile(session);
    return ok({ user: session, rbac });
  } catch (err) {
    return handleApiError(err);
  }
}
