import { NextRequest } from 'next/server';
import { requireSession } from '@/lib/auth';
import { authorizeTCode } from '@/lib/rbac';
import { queryVarChar } from '@/lib/mssql';
import { handleApiError, ok } from '@/lib/apiResponse';

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const type = req.nextUrl.searchParams.get('type') || 'TB';
    const rbac = await authorizeTCode(session, type === 'TB' ? 'ACC01' : 'ACC1001', 'V');
    const coy = req.nextUrl.searchParams.get('companyCode') || rbac.authorizedCompanies[0]?.code || 'USJ';

    if (type === 'TB') {
      const rows = await queryVarChar(
        `SELECT TOP 300
                B.Uniq AS id,
                B.GL_Account AS glAccountCode,
                ISNULL(G.Account_Name, B.GL_Account) AS glName,
                CAST(ROUND(ISNULL(B.Beg_Balance, 0), 2) AS DECIMAL(22, 2)) AS openingBalance,
                CAST(ROUND(ISNULL(B.Debit, 0), 2) AS DECIMAL(22, 2)) AS debitTotal,
                CAST(ROUND(ISNULL(B.Credit, 0), 2) AS DECIMAL(22, 2)) AS creditTotal,
                CAST(ROUND(ISNULL(B.Balance, 0), 2) AS DECIMAL(22, 2)) AS closingBalance,
                B.Period AS period
         FROM dbo.GL_Account_Balance B
         LEFT JOIN dbo.GL_Account G ON G.Account_Code = B.GL_Account
         WHERE B.Coy = @coy
         ORDER BY B.Period DESC, B.GL_Account ASC`,
        [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
      );
      return ok({ rows });
    }

    const bspl = await queryVarChar(
      `SELECT TOP 300
              uniq AS id,
              CAST(Pos AS VARCHAR(20)) AS lineCode,
              ISNULL(Description, '') AS label,
              ISNULL(FType, Category) AS lineType,
              ISNULL(Formula, '') AS amount
       FROM dbo.BSPLset
       WHERE Coy = @coy
       ORDER BY BP, Pos ASC`,
      [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
    );
    return ok({ rows: bspl });
  } catch (err) {
    return handleApiError(err);
  }
}
