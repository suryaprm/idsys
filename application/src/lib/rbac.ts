import { queryVarChar } from './mssql';
import { ApiError } from './apiResponse';
import { resolveTCodeRoute } from './tcode-routes';
import type { SessionPayload } from './auth';

export type CrudAction = 'V' | 'A' | 'E' | 'D' | 'P';

export interface TCodeMenuNode {
  tcodeName: string;
  parent: string;
  ordinal: number;
  titleEn: string;
  titleId: string;
  legacyLink: string;
  routePath: string;
  isFolder: boolean;
  isMigrated: boolean;
  children: TCodeMenuNode[];
}

export interface FlatMenuItem {
  tcodeName: string;
  module: string;
  parent: string;
  titleEn: string;
  titleId: string;
  legacyLink?: string | null;
  routePath: string;
  isMigrated: boolean;
  ordinal: number;
}

export interface CompiledRbacProfile {
  userId: string;
  username: string;
  isAdmin: boolean;
  isSpv: boolean;
  authorizedCompanies: Array<{ code: string; name: string; localCurrency: string }>;
  tcodePermissions: Record<
    string,
    {
      companies: string[];
      v: boolean;
      a: boolean;
      e: boolean;
      d: boolean;
      p: boolean;
    }
  >;
  namedRoles: string[];
  dimensionRestrictions: Record<string, Record<string, string[]>>;
  menus: FlatMenuItem[];
  menuTree: TCodeMenuNode[];
}

export function parseLegacyActivityFlags(
  activity?: string | null,
  booleans?: { canView?: boolean; canAdd?: boolean; canEdit?: boolean; canDelete?: boolean; canPrint?: boolean }
) {
  const act = (activity ?? '').toUpperCase();
  return {
    v: Boolean(booleans?.canView) || act.includes('V'),
    a: Boolean(booleans?.canAdd) || act.includes('A'),
    e: Boolean(booleans?.canEdit) || act.includes('E'),
    d: Boolean(booleans?.canDelete) || act.includes('D'),
    p: Boolean(booleans?.canPrint) || act.includes('P'),
  };
}

interface RawTCodeRow {
  TCodeName: string;
  Parent: string | null;
  Ordinal: number | null;
  Description: string | null;
  Link: string | null;
}

interface RawCompanyRow {
  Coy: string;
  Name: string;
  Base_Currency: string | null;
}

interface RawPermRow {
  Coy: string;
  GroupCode: string;
  TCodeName: string;
  Activity: string | null;
}

export function buildMenuTreeFromTCodes(
  rows: RawTCodeRow[],
  authorizedSet: Set<string>,
  isAdmin: boolean
): { tree: TCodeMenuNode[]; leaves: FlatMenuItem[] } {
  const byCode = new Map<string, TCodeMenuNode>();

  for (const r of rows) {
    const code = (r.TCodeName ?? '').trim();
    if (!code || code === '0') continue;
    const rawLink = (r.Link ?? '').trim();
    const isFolder = !rawLink || rawLink.toLowerCase().startsWith('javascript:');
    const resolved = isFolder ? { routePath: '', isMigrated: true } : resolveTCodeRoute(code, rawLink);

    byCode.set(code, {
      tcodeName: code,
      parent: (r.Parent ?? '0').trim(),
      ordinal: Number(r.Ordinal ?? 0),
      titleEn: (r.Description || code).trim(),
      titleId: (r.Description || code).trim(),
      legacyLink: rawLink,
      routePath: resolved.routePath,
      isFolder,
      isMigrated: resolved.isMigrated,
      children: [],
    });
  }

  const roots: TCodeMenuNode[] = [];
  for (const node of byCode.values()) {
    const parentNode = byCode.get(node.parent);
    if (parentNode && node.parent !== node.tcodeName) {
      parentNode.children.push(node);
    } else if (node.parent === '0' || node.parent === '-1' || !parentNode) {
      roots.push(node);
    }
  }

  function pruneAndSort(list: TCodeMenuNode[]): TCodeMenuNode[] {
    const kept: TCodeMenuNode[] = [];
    for (const node of list) {
      node.children = pruneAndSort(node.children);
      const hasAuth = isAdmin || authorizedSet.has(node.tcodeName);
      if (node.isFolder) {
        if (node.children.length > 0) kept.push(node);
      } else if (hasAuth) {
        kept.push(node);
      }
    }
    return kept.sort((a, b) => a.ordinal - b.ordinal || a.titleEn.localeCompare(b.titleEn));
  }

  const tree = pruneAndSort(roots);
  const leaves: FlatMenuItem[] = [];

  function collectLeaves(list: TCodeMenuNode[], topModule: string) {
    for (const node of list) {
      const mod = topModule || node.titleEn;
      if (!node.isFolder && node.routePath) {
        leaves.push({
          tcodeName: node.tcodeName,
          module: mod,
          parent: node.parent,
          titleEn: node.titleEn,
          titleId: node.titleId,
          legacyLink: node.legacyLink,
          routePath: node.routePath,
          isMigrated: node.isMigrated,
          ordinal: node.ordinal,
        });
      }
      if (node.children.length > 0) {
        collectLeaves(node.children, mod);
      }
    }
  }
  collectLeaves(tree, '');

  return { tree, leaves };
}

export async function compileRbacProfile(session: SessionPayload): Promise<CompiledRbacProfile> {
  const [allCompanies, rawTCodes] = await Promise.all([
    queryVarChar<RawCompanyRow>(
      `SELECT Coy, Name, Base_Currency FROM dbo._Company ORDER BY Coy ASC`
    ),
    queryVarChar<RawTCodeRow>(
      `SELECT TCodeName, Parent, Ordinal, Description, Link
       FROM dbo.TCodes
       WHERE Active = 'A' AND (IsWeb = 1 OR IsWeb IS NULL)
       ORDER BY Parent, Ordinal ASC`
    ),
  ]);

  if (session.isAdmin) {
    const roles = await queryVarChar<{ Code: string }>(`SELECT Code FROM dbo.Roles`);
    const companyCodes = allCompanies.map((c) => c.Coy.trim());
    const tcodePermissions: CompiledRbacProfile['tcodePermissions'] = {};
    for (const t of rawTCodes) {
      tcodePermissions[t.TCodeName.trim()] = {
        companies: companyCodes,
        v: true,
        a: true,
        e: true,
        d: true,
        p: true,
      };
    }

    const { tree, leaves } = buildMenuTreeFromTCodes(rawTCodes, new Set(), true);
    return {
      userId: session.userId,
      username: session.username,
      isAdmin: true,
      isSpv: session.isSpv,
      authorizedCompanies: allCompanies.map((c) => ({
        code: c.Coy.trim(),
        name: c.Name.trim(),
        localCurrency: (c.Base_Currency || 'IDR').trim(),
      })),
      tcodePermissions,
      namedRoles: roles.map((r) => r.Code.trim()),
      dimensionRestrictions: {},
      menus: leaves,
      menuTree: tree,
    };
  }

  const perms = await queryVarChar<RawPermRow>(
    `SELECT GA.Coy, GA.GroupCode, GTC.TCodeName, GTC.Activity
     FROM dbo.GroupAssignments GA
     INNER JOIN dbo.GroupTCodes GTC
       ON GA.GroupCode = GTC.Code AND GA.Coy = GTC.Coy
     WHERE GA.UserName = @userName`,
    [{ name: 'userName', type: 'VarChar', length: 100, value: session.username }]
  );

  const companySet = new Set<string>();
  const groupSet = new Set<string>();
  const tcodePermissions: CompiledRbacProfile['tcodePermissions'] = {};

  for (const row of perms) {
    const coy = row.Coy.trim();
    const tcode = row.TCodeName.trim();
    companySet.add(coy);
    groupSet.add(row.GroupCode.trim());
    const flags = parseLegacyActivityFlags(row.Activity);
    const existing = tcodePermissions[tcode] ?? {
      companies: [],
      v: false,
      a: false,
      e: false,
      d: false,
      p: false,
    };
    if (!existing.companies.includes(coy)) existing.companies.push(coy);
    existing.v = existing.v || flags.v || Boolean((row.Activity ?? '').trim());
    existing.a = existing.a || flags.a;
    existing.e = existing.e || flags.e;
    existing.d = existing.d || flags.d;
    existing.p = existing.p || flags.p;
    tcodePermissions[tcode] = existing;
  }

  const [roleRows, customRoleRows] = await Promise.all([
    queryVarChar<{ RoleCode: string; RoleAs: string; GroupUserCode: string }>(
      `SELECT RoleCode, RoleAs, GroupUserCode FROM dbo.RolesSetting`
    ),
    queryVarChar<{ COY: string; RoleCode: string; Block: string; Tcode: string; UserID: string | null; UGroup: string | null }>(
      `SELECT COY, RoleCode, Block, Tcode, UserID, UGroup FROM dbo.Custome_Role`
    ),
  ]);

  const namedRoles = Array.from(
    new Set(
      roleRows
        .filter(
          (r) =>
            (r.RoleAs === 'U' && r.GroupUserCode.trim().toLowerCase() === session.username.toLowerCase()) ||
            (r.RoleAs === 'G' && groupSet.has(r.GroupUserCode.trim()))
        )
        .map((r) => r.RoleCode.trim())
    )
  );

  const dimensionRestrictions: CompiledRbacProfile['dimensionRestrictions'] = {};
  for (const cr of customRoleRows) {
    const matchUser = (cr.UserID ?? '').trim().toLowerCase() === session.username.toLowerCase();
    const matchGroup = cr.UGroup ? groupSet.has(cr.UGroup.trim()) : false;
    if (!matchUser && !matchGroup) continue;
    const scopeKey = `${cr.COY.trim()}:${cr.Tcode.trim()}`;
    dimensionRestrictions[scopeKey] ??= {};
    const dim = cr.RoleCode.trim();
    dimensionRestrictions[scopeKey][dim] ??= [];
    if (!dimensionRestrictions[scopeKey][dim].includes(cr.Block.trim())) {
      dimensionRestrictions[scopeKey][dim].push(cr.Block.trim());
    }
  }

  const authorizedTCodes = new Set(Object.keys(tcodePermissions));
  const { tree, leaves } = buildMenuTreeFromTCodes(rawTCodes, authorizedTCodes, false);

  return {
    userId: session.userId,
    username: session.username,
    isAdmin: false,
    isSpv: session.isSpv,
    authorizedCompanies: allCompanies
      .filter((c) => companySet.has(c.Coy.trim()))
      .map((c) => ({
        code: c.Coy.trim(),
        name: c.Name.trim(),
        localCurrency: (c.Base_Currency || 'IDR').trim(),
      })),
    tcodePermissions,
    namedRoles,
    dimensionRestrictions,
    menus: leaves,
    menuTree: tree,
  };
}

export async function authorizeTCode(
  session: SessionPayload,
  tcodeName: string,
  action: CrudAction,
  companyCode?: string
): Promise<CompiledRbacProfile> {
  const profile = await compileRbacProfile(session);
  // Admin bypasses ALL modules, ALL TCodes, ALL actions (V/A/E/D/P), and ALL company/dimension checks
  if (session.isAdmin || profile.isAdmin) return profile;

  const perm = profile.tcodePermissions[tcodeName];
  if (!perm) {
    throw new ApiError('FORBIDDEN', `No permission for T-Code ${tcodeName}`, 403);
  }

  const flagMap: Record<CrudAction, boolean> = {
    V: perm.v,
    A: perm.a,
    E: perm.e,
    D: perm.d,
    P: perm.p,
  };

  if (!flagMap[action]) {
    throw new ApiError('FORBIDDEN', `Action '${action}' denied on T-Code ${tcodeName}`, 403);
  }

  if (companyCode && !perm.companies.includes(companyCode)) {
    throw new ApiError('FORBIDDEN', `Company ${companyCode} is outside authorized scope`, 403);
  }

  return profile;
}

export function assertNamedRole(profile: CompiledRbacProfile, roleCode: string) {
  if (profile.isAdmin) return;
  if (!profile.namedRoles.includes(roleCode)) {
    throw new ApiError('FORBIDDEN', `Named role '${roleCode}' is required for this operation`, 403);
  }
}

export function assertDimensionAllowed(
  profile: CompiledRbacProfile,
  companyCode: string,
  tcodeName: string,
  dimensionType: string,
  value: string
) {
  if (profile.isAdmin) return;
  const allowed = profile.dimensionRestrictions[`${companyCode}:${tcodeName}`]?.[dimensionType];
  if (allowed && allowed.length > 0 && !allowed.includes(value)) {
    throw new ApiError(
      'FORBIDDEN',
      `Dimension ${dimensionType}='${value}' not permitted for ${companyCode}/${tcodeName}`,
      403
    );
  }
}
