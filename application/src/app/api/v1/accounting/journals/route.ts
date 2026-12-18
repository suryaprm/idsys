import { NextRequest } from 'next/server';
import { requireSession } from '@/lib/auth';
import { authorizeTCode } from '@/lib/rbac';
import { queryVarChar } from '@/lib/mssql';
import { handleApiError, ok } from '@/lib/apiResponse';

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const rbac = await authorizeTCode(session, 'ACC07', 'V');
    const coy = req.nextUrl.searchParams.get('companyCode') || rbac.authorizedCompanies[0]?.code || 'USJ';

    const rows = await queryVarChar(
      `SELECT TOP 200
              ISNULL(Voucher_No, Ref_No) AS id,
              ISNULL(Voucher_No, Ref_No) AS docNo,
              ISNULL(Journal_Type, 'GL') AS docType,
              YEAR(MAX([Date])) AS fiscalYear,
              MONTH(MAX([Date])) AS fiscalPeriod,
              MAX(ISNULL(Doc_Header, Ref_No)) AS description,
              'POSTED' AS status,
              COUNT(*) AS lineCount
       FROM dbo.Journal
       WHERE Coy = @coy
       GROUP BY ISNULL(Voucher_No, Ref_No), ISNULL(Journal_Type, 'GL')
       ORDER BY MAX([Date]) DESC`,
      [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
    );

    return ok(rows);
  } catch (err) {
    return handleApiError(err);
  }
}
