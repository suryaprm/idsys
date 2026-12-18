import { requireSession } from '@/lib/auth';
import { authorizeTCode } from '@/lib/rbac';
import { queryVarChar } from '@/lib/mssql';
import { handleApiError, ok } from '@/lib/apiResponse';

export async function GET() {
  try {
    const session = await requireSession();
    await authorizeTCode(session, 'MD15', 'V').catch(() => authorizeTCode(session, 'SET00', 'V'));

    const [users, groups, assignments, tcodes, groupTCodes, roles, roleSettings, customRoles] =
      await Promise.all([
        queryVarChar<{
          Uniq: string;
          UserName: string;
          FirstName: string | null;
          Email: string | null;
          IsAdmin: boolean | null;
          IsSPV: boolean | null;
          Locked: boolean | null;
        }>(
          `SELECT TOP 200 Uniq, UserName, FirstName, Email, IsAdmin, IsSPV, ISNULL(Locked, 0) AS Locked
           FROM dbo.Users ORDER BY UserName ASC`
        ),
        queryVarChar<{ uniq: string; Coy: string; Code: string; Name: string }>(
          `SELECT uniq, Coy, Code, Name FROM dbo.Groups ORDER BY Code ASC`
        ),
        queryVarChar<{ UserName: string; Coy: string; GroupCode: string }>(
          `SELECT UserName, Coy, GroupCode FROM dbo.GroupAssignments`
        ),
        queryVarChar<{ Uniq: string; TCodeName: string; Parent: string | null; Description: string | null }>(
          `SELECT Uniq, TCodeName, Parent, Description FROM dbo.TCodes WHERE Active = 'A' ORDER BY Parent, Ordinal ASC`
        ),
        queryVarChar<{ Code: string; TCodeName: string; Activity: string | null }>(
          `SELECT Code, TCodeName, Activity FROM dbo.GroupTCodes`
        ),
        queryVarChar<{ Uniq: string; Code: string; Name: string }>(
          `SELECT Uniq, Code, Name FROM dbo.Roles ORDER BY Code ASC`
        ),
        queryVarChar<{ RoleCode: string; RoleAs: string; GroupUserCode: string }>(
          `SELECT RoleCode, RoleAs, GroupUserCode FROM dbo.RolesSetting`
        ),
        queryVarChar<{ Uniq: number; COY: string; RoleCode: string; Block: string; Tcode: string; UserID: string | null; UGroup: string | null }>(
          `SELECT TOP 200 Uniq, COY, RoleCode, Block, Tcode, UserID, UGroup FROM dbo.Custome_Role ORDER BY Uniq DESC`
        ),
      ]);

    return ok({
      users: users.map((u) => ({
        id: String(u.Uniq),
        username: u.UserName,
        fullName: u.FirstName || u.UserName,
        email: u.Email,
        isAdmin: Boolean(u.IsAdmin),
        isSpv: Boolean(u.IsSPV),
        isActive: !u.Locked,
        groupAssignments: assignments
          .filter((a) => a.UserName === u.UserName)
          .map((a) => ({ companyCode: a.Coy, group: { code: a.GroupCode } })),
      })),
      groups: groups.map((g) => ({
        id: g.Code,
        code: g.Code,
        name: g.Name,
        groupTCodes: groupTCodes
          .filter((gt) => gt.Code === g.Code)
          .map((gt) => {
            const act = (gt.Activity || '').toUpperCase();
            return {
              tcodeId: gt.TCodeName,
              canView: act.includes('V'),
              canAdd: act.includes('A'),
              canEdit: act.includes('E'),
              canDelete: act.includes('D'),
              canPrint: act.includes('P'),
            };
          }),
      })),
      tcodes: tcodes.map((t) => ({
        id: t.TCodeName,
        tcodeName: t.TCodeName,
        module: t.Parent || 'ROOT',
        titleEn: t.Description || t.TCodeName,
      })),
      roles: roles.map((r) => ({
        id: String(r.Uniq),
        code: r.Code,
        name: r.Name,
        settings: roleSettings
          .filter((s) => s.RoleCode === r.Code)
          .map((s) => ({ targetType: s.RoleAs, targetId: s.GroupUserCode })),
      })),
      customRoles: customRoles.map((c) => ({
        id: String(c.Uniq),
        companyCode: c.COY,
        dimensionType: c.RoleCode,
        dimensionValue: c.Block,
        targetType: c.UserID ? 'USER' : 'GROUP',
        tcode: { tcodeName: c.Tcode },
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
