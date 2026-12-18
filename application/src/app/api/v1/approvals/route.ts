import { NextRequest } from 'next/server';
import { requireSession } from '@/lib/auth';
import { authorizeTCode } from '@/lib/rbac';
import { queryVarChar } from '@/lib/mssql';
import { handleApiError, ok } from '@/lib/apiResponse';

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const rbac = await authorizeTCode(session, 'RLS', 'V');
    const coy = req.nextUrl.searchParams.get('companyCode') || rbac.authorizedCompanies[0]?.code || 'USJ';
    const view = req.nextUrl.searchParams.get('view') ?? 'inbox';

    if (view === 'matrix') {
      const rows = await queryVarChar(
        `SELECT TOP 200 Uniq AS id, Coy AS companyCode, Doc AS docType, Type AS approvalType,
                Release_Code AS releaseCode, Description AS description, Ccy AS currencyCode, Active AS active
         FROM dbo.Release_Matrix
         WHERE Coy = @coy
         ORDER BY Doc, Release_Code`,
        [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
      );
      return ok(rows);
    }

    const rows = await queryVarChar(
      `SELECT TOP 200 Uniq AS id, Coy AS companyCode, Doc AS docType, Ref_No AS docNo,
              ISNULL(Revision, 1) AS revision, ISNULL(Release_Status, 'HOLD') AS status,
              ISNULL(Release_Group, '') AS releaseGroup, ISNULL(UserName, '') AS approver,
              '0.00' AS usdAmount
       FROM dbo.Release_Doc
       WHERE Coy = @coy AND Active = 'A'
       ORDER BY Uniq DESC`,
      [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
    );
    return ok(rows);
  } catch (err) {
    return handleApiError(err);
  }
}
