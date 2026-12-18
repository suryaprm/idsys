import { requireSession } from '@/lib/auth';
import { compileRbacProfile } from '@/lib/rbac';
import { queryVarChar } from '@/lib/mssql';
import { handleApiError, ok } from '@/lib/apiResponse';

export async function GET() {
  try {
    const session = await requireSession();
    const rbac = await compileRbacProfile(session);
    const firstCoy = rbac.authorizedCompanies[0]?.code || 'USJ';

    const [taxPools, openPeriodsRow, pendingApprovals, recentJobs] = await Promise.all([
      queryVarChar<{
        Uniq: string;
        Coy: string;
        KPP_Code: string;
        Prefix: string;
        From_No: number;
        To_No: number;
        Current_No: number;
      }>(
        `SELECT TOP 50 Uniq, Coy, KPP_Code, Prefix, From_No, To_No, Current_No
         FROM dbo.RunningNumber_Tax
         WHERE Coy = @coy
         ORDER BY Valid_Date DESC`,
        [{ name: 'coy', type: 'VarChar', length: 10, value: firstCoy }]
      ).catch(() => []),
      queryVarChar<{ Cnt: number }>(
        `SELECT COUNT(*) AS Cnt FROM dbo.ClosingModul WHERE Coy = @coy AND ClosingDateTo >= CAST(GETDATE() AS DATE)`,
        [{ name: 'coy', type: 'VarChar', length: 10, value: firstCoy }]
      ).catch(() => [{ Cnt: 0 }]),
      queryVarChar<Record<string, unknown>>(
        `SELECT TOP 10 Uniq AS id, Coy AS companyCode, Doc AS docType, Ref_No AS docNo,
                ISNULL(Revision, 1) AS currentLevel, ISNULL(Release_Status, 'HOLD') AS status, '0.00' AS usdAmount
         FROM dbo.Release_Doc
         WHERE Coy = @coy AND Active = 'A' AND Release_Status = 'HOLD'
         ORDER BY Uniq DESC`,
        [{ name: 'coy', type: 'VarChar', length: 10, value: firstCoy }]
      ).catch(() => []),
      queryVarChar<Record<string, unknown>>(
        `SELECT TOP 10 uniq AS id, @coy AS companyCode, ISNULL(Job_Name, 'Batch Job') AS label,
                ISNULL(Last_Status, 'DONE') AS state, 100 AS progress, Remarks AS stage
         FROM dbo.Background_Jobs
         ORDER BY uniq DESC`,
        [{ name: 'coy', type: 'VarChar', length: 10, value: firstCoy }]
      ).catch(() => []),
    ]);

    const taxAlerts = taxPools
      .map((p) => {
        const total = Math.max(1, Number(p.To_No) - Number(p.From_No) + 1);
        const used = Math.max(0, Number(p.Current_No) - Number(p.From_No) + 1);
        const utilizationPct = Number(((used / total) * 100).toFixed(2));
        return {
          id: String(p.Uniq),
          companyCode: p.Coy,
          kppCode: p.KPP_Code,
          prefixCode: p.Prefix,
          utilizationPct,
          remaining: Math.max(0, total - used),
        };
      })
      .filter((a) => a.utilizationPct >= 75);

    return ok({
      kpis: {
        pendingApprovals: pendingApprovals.length,
        activeJobs: recentJobs.length,
        taxAlerts: taxAlerts.length,
        openPeriods: openPeriodsRow[0]?.Cnt ?? 0,
      },
      pendingApprovals,
      recentJobs,
      taxAlerts,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
