import { NextRequest } from 'next/server';
import { requireSession } from '@/lib/auth';
import { authorizeTCode } from '@/lib/rbac';
import { queryVarChar } from '@/lib/mssql';
import { handleApiError, ok } from '@/lib/apiResponse';

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const view = req.nextUrl.searchParams.get('view') ?? 'agency';
    const tcode = view === 'chartering' ? 'CH01' : view === 'ship-repair' ? 'SHY01' : view === 'crew' ? 'CR01' : 'AG01';
    const rbac = await authorizeTCode(session, tcode, 'V');
    const coy = req.nextUrl.searchParams.get('companyCode') || rbac.authorizedCompanies[0]?.code || 'USJ';

    if (view === 'chartering') {
      const rows = await queryVarChar(
        `SELECT TOP 200
                SPONo AS id,
                SPONo AS contractNo,
                ISNULL(FBANo, 'SPAL') AS mode,
                ISNULL(VesselName, '') AS vesselCode,
                ISNULL(FreightCurrency, 'IDR') AS vatRule,
                CAST(ROUND(ISNULL(FreightSTO, 0), 2) AS DECIMAL(22, 2)) AS freightAmountDoc
         FROM dbo.Chartering
         ORDER BY SPODate DESC`
      );
      return ok(rows);
    }

    if (view === 'ship-repair') {
      const rows = await queryVarChar(
        `SELECT TOP 200
                TRANS_NO AS id,
                TRANS_NO AS repairNo,
                ISNULL(VESS_CODE, '') AS vesselCode,
                ISNULL(WORK_TYPE, 'DOCKING') AS estimatedCostIdr,
                ISNULL(CUSTOMER, '') AS commercialPriceIdr,
                CAST(ISNULL(Repair_Dur, 0) AS VARCHAR(20)) AS marginPercent
         FROM dbo.SHY_REPAIR_M
         WHERE COY = @coy
         ORDER BY ARRIVAL_DATE DESC`,
        [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
      );
      return ok(rows);
    }

    if (view === 'crew') {
      const rows = await queryVarChar(
        `SELECT TOP 200
                ISNULL(Code, NIK) AS id,
                ISNULL(Code, NIK) AS crewCode,
                ISNULL(Name, '') AS fullName,
                ISNULL(Job_Code, '') AS rank,
                ISNULL(Status, 'ACTIVE') AS hrSyncStatus
         FROM dbo.CREW
         ORDER BY Name ASC`
      );
      return ok(rows);
    }

    // Default: Agency_EDP
    const rows = await queryVarChar(
      `SELECT TOP 200
              uniq AS id,
              ISNULL(Number, Reference) AS edpNo,
              ISNULL(Vessel_Code, '') AS vesselCode,
              ISNULL(Port_Call_Code, ISNULL(Loc, '')) AS portCode,
              ISNULL(Status, 'QUOTATION') AS status,
              CAST(ROUND(ISNULL(Vessel_GRT, 0), 2) AS DECIMAL(18, 2)) AS estimatedTotalIdr
       FROM dbo.Agency_EDP
       WHERE Coy = @coy
       ORDER BY uniq DESC`,
      [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
    );
    return ok(rows);
  } catch (err) {
    return handleApiError(err);
  }
}
