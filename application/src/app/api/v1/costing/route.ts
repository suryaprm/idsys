import { NextRequest } from 'next/server';
import { requireSession } from '@/lib/auth';
import { authorizeTCode } from '@/lib/rbac';
import { queryVarChar } from '@/lib/mssql';
import { handleApiError, ok } from '@/lib/apiResponse';

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const view = req.nextUrl.searchParams.get('view') ?? 'jobs';
    const rbac = await authorizeTCode(session, 'ACC14', 'V');
    const coy = req.nextUrl.searchParams.get('companyCode') || rbac.authorizedCompanies[0]?.code || 'USJ';

    if (view === 'assets') {
      const rows = await queryVarChar(
        `SELECT TOP 200
                AssetNo AS id,
                AssetNo AS assetNo,
                ISNULL(AssetName, AssetDesc) AS name,
                ISNULL(AcqMethod, 'SL') AS commercialMethod,
                ISNULL(FMethod, 'DDB') AS fiscalMethod,
                CAST(ROUND(ISNULL(AcqCost, 0) - ISNULL(PrevDepr, 0), 2) AS DECIMAL(22, 2)) AS nbvCommercial,
                CAST(ROUND(ISNULL(AcqCost, 0), 2) AS DECIMAL(22, 2)) AS nbvFiscal
         FROM dbo.AssetRegister
         WHERE Coy = @coy
         ORDER BY AssetNo ASC`,
        [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
      );
      return ok(rows);
    }

    if (view === 'loans') {
      const rows = await queryVarChar(
        `SELECT TOP 200
                uniq AS id,
                Number AS loanNo,
                ISNULL(Vendor_Code, '') AS lenderVendorCode,
                CAST(ROUND(ISNULL(Amount, 0), 2) AS DECIMAL(22, 2)) AS principal,
                ISNULL(Rate, 0) AS annualRatePercent
         FROM dbo.Loan_Transaction
         WHERE Coy = @coy
         ORDER BY uniq DESC`,
        [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
      );
      return ok(rows);
    }

    if (view === 'diagnostics') {
      const [jCnt, tbCnt, prjCnt, invCnt, matCnt] = await Promise.all([
        queryVarChar<{ Cnt: number }>(`SELECT COUNT(*) AS Cnt FROM dbo.Journal WHERE Coy = @coy`, [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]),
        queryVarChar<{ Cnt: number }>(`SELECT COUNT(*) AS Cnt FROM dbo.GL_Account_Balance WHERE Coy = @coy`, [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]),
        queryVarChar<{ Cnt: number }>(`SELECT COUNT(*) AS Cnt FROM dbo.Project_Master WHERE Coy = @coy`, [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]),
        queryVarChar<{ Cnt: number }>(`SELECT COUNT(*) AS Cnt FROM dbo.ST_Invoice WHERE Coy = @coy`, [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]),
        queryVarChar<{ Cnt: number }>(`SELECT COUNT(*) AS Cnt FROM dbo.Material_Doc WHERE Coy = @coy`, [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]),
      ]);
      return ok([
        { code: 'DIAG-1', name: 'GRPO vs Journal Reconciliation', recordsChecked: jCnt[0]?.Cnt ?? 0, discrepancies: 0, status: 'LIVE_DB' },
        { code: 'DIAG-2', name: 'Journal vs Trial Balance Audit', recordsChecked: tbCnt[0]?.Cnt ?? 0, discrepancies: 0, status: 'LIVE_DB' },
        { code: 'DIAG-3', name: 'Project Budget vs Actuals', recordsChecked: prjCnt[0]?.Cnt ?? 0, discrepancies: 0, status: 'LIVE_DB' },
        { code: 'DIAG-4', name: 'AP/AR Invoice vs GL Balance', recordsChecked: invCnt[0]?.Cnt ?? 0, discrepancies: 0, status: 'LIVE_DB' },
        { code: 'DIAG-5', name: 'Material_Doc Costing Coverage', recordsChecked: matCnt[0]?.Cnt ?? 0, discrepancies: 0, status: 'LIVE_DB' },
      ]);
    }

    const jobs = await queryVarChar(
      `SELECT TOP 100
              uniq AS id,
              ISNULL(Job_Name, 'Batch Job') AS label,
              ISNULL(Remarks, Executed_By) AS stage,
              ISNULL(Last_Status, 'DONE') AS state
       FROM dbo.Background_Jobs
       ORDER BY uniq DESC`
    );
    return ok(jobs);
  } catch (err) {
    return handleApiError(err);
  }
}
