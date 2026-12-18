import { NextRequest } from 'next/server';
import { requireSession } from '@/lib/auth';
import { compileRbacProfile } from '@/lib/rbac';
import { queryVarChar } from '@/lib/mssql';
import { ApiError, handleApiError, ok } from '@/lib/apiResponse';

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const rbac = await compileRbacProfile(session);
    const entity = req.nextUrl.searchParams.get('entity') ?? 'companies';
    const coy = req.nextUrl.searchParams.get('companyCode') || rbac.authorizedCompanies[0]?.code || 'USJ';

    if (!rbac.isAdmin && !rbac.authorizedCompanies.some((c) => c.code === coy)) {
      throw new ApiError('FORBIDDEN', `Company ${coy} not authorized`, 403);
    }

    switch (entity) {
      case 'companies':
        return ok(
          await queryVarChar(
            `SELECT uniq AS id, Coy AS code, Name AS name, NPWP AS npwp, NITKU AS nitku, Base_Currency AS localCurrency FROM dbo._Company ORDER BY Coy`
          )
        );
      case 'gl-accounts':
        return ok(
          await queryVarChar(
            `SELECT TOP 300 Uniq AS id, Account_Code AS code, Account_Name AS name,
                    CAST(ISNULL(GLType, 0) AS VARCHAR(20)) AS accountType, Level_No AS levelNo
             FROM dbo.GL_Account ORDER BY Account_Code`
          )
        );
      case 'vendors':
        return ok(
          await queryVarChar(
            `SELECT TOP 300 Uniq AS id, Code AS code, Name AS name,
                    ISNULL(Group_Code, 'PARTNER') AS partnerType,
                    ISNULL(Partner_Code, '') AS npwp,
                    ISNULL(Block, '') AS blockFlag
             FROM dbo.Vendor_Code ORDER BY Code`
          )
        );
      case 'materials':
        return ok(
          await queryVarChar(
            `SELECT TOP 300 Uniq AS id, Code AS code, Name AS name,
                    ISNULL(Material_Type, 'TRADE') AS materialType,
                    ISNULL(Unit, '') AS baseUnit,
                    ISNULL(Trans_Type, '') AS transType
             FROM dbo.Material_Code ORDER BY Code`
          )
        );
      case 'currency-rates':
        return ok(
          await queryVarChar(
            `SELECT TOP 300 Uniq AS id, CCY_From AS fromCurrency, CCY_To AS toCurrency,
                    Type AS rateType, Valid_From AS rateDate, Rate_To AS rate
             FROM dbo.Currency_Rate ORDER BY Valid_From DESC, Uniq DESC`
          )
        );
      case 'running-numbers':
        return ok(
          await queryVarChar(
            `SELECT uniq AS id, TransType AS docType, ISNULL(Remark, 'LIVE') AS resetScope,
                    ISNULL(Format, '') AS prefixTemplate, ISNULL(LastPrefix, '') AS alphaPrefix,
                    ISNULL(LastNumber, 0) AS lastSequence
             FROM dbo.RunningNumber WHERE Coy = @coy ORDER BY TransType`,
            [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
          )
        );
      case 'closing-periods':
        return ok(
          await queryVarChar(
            `SELECT Uniq AS id, Coy AS companyCode, Modul AS moduleType,
                    ClosingDate AS openFrom, ClosingDateTo AS openTo, BA AS businessArea
             FROM dbo.ClosingModul WHERE Coy = @coy ORDER BY Modul, BA`,
            [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
          )
        );
      case 'freeze-stock':
        return ok(
          await queryVarChar(
            `SELECT TOP 200 Uniq AS id, Coy AS companyCode, Setting_ID AS versionNo,
                    Create_Date AS effectiveFrom, Create_Date AS effectiveTo, Active AS isActive
             FROM dbo.FSSet WHERE Coy = @coy ORDER BY Uniq DESC`,
            [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
          )
        );
      case 'gl-set':
        return ok(
          await queryVarChar(
            `SELECT uniq AS id, GLGroup AS category, Code AS settingKey, GLCode AS glAccountCode, Name AS name
             FROM dbo.GLSet ORDER BY GLGroup, Ordinal`
          )
        );
      default:
        return ok([]);
    }
  } catch (err) {
    return handleApiError(err);
  }
}
