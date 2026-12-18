import { requireSession } from '@/lib/auth';
import { authorizeTCode } from '@/lib/rbac';
import { queryVarChar } from '@/lib/mssql';
import { handleApiError, ok } from '@/lib/apiResponse';

export async function GET() {
  try {
    const session = await requireSession();
    await authorizeTCode(session, 'SYNC1', 'V');
    const rows = await queryVarChar(
      `SELECT TOP 200
              Uniq AS id,
              ISNULL(Doc, 'SYNC') AS connector,
              ISNULL(Ref_No, ISNULL(Action, '')) AS domain,
              1 AS recordsProcessed,
              ISNULL(Action, 'LOGGED') AS status,
              ISNULL(Log_Date, [Date]) AS createdAt,
              ISNULL(Remarks, '') AS remarks
       FROM dbo.Sync_Log
       ORDER BY Uniq DESC`
    );
    return ok(rows);
  } catch (err) {
    return handleApiError(err);
  }
}
