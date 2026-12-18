import { requireSession } from '@/lib/auth';
import { queryVarChar } from '@/lib/mssql';
import { handleApiError, ok } from '@/lib/apiResponse';

export async function GET() {
  try {
    await requireSession();
    const rows = await queryVarChar<{ Uniq: string; Modul: string; Code: string; Name: string }>(
      `SELECT TOP 200 Uniq, Modul, Code, Name FROM dbo.Reports ORDER BY Modul, Code ASC`
    );
    return ok(
      rows.map((r) => ({
        id: String(r.Uniq),
        reportKey: r.Code,
        titleEn: r.Name,
        titleId: r.Name,
        category: r.Modul,
      }))
    );
  } catch (err) {
    return handleApiError(err);
  }
}
