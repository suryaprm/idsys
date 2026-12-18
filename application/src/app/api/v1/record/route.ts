import { NextRequest } from 'next/server';
import { requireSession } from '@/lib/auth';
import { queryVarChar } from '@/lib/mssql';
import { ApiError, handleApiError, ok } from '@/lib/apiResponse';

interface LookupSpec {
  table: string;
  keyCol: string;
  keyType: 'VarChar' | 'BigInt' | 'Int';
}

function resolveLookupSpec(module: string, sub: string): LookupSpec | null {
  const m = module.toLowerCase();
  const s = sub.toLowerCase();

  if (m === 'master-data') {
    if (s === 'organization' || s === 'companies') return { table: '_Company', keyCol: 'uniq', keyType: 'BigInt' };
    if (s === 'coa' || s === 'gl-accounts') return { table: 'GL_Account', keyCol: 'Uniq', keyType: 'BigInt' };
    if (s === 'vendors') return { table: 'Vendor_Code', keyCol: 'Uniq', keyType: 'BigInt' };
    if (s === 'materials') return { table: 'Material_Code', keyCol: 'Uniq', keyType: 'BigInt' };
    if (s === 'currency' || s === 'currency-rates') return { table: 'Currency_Rate', keyCol: 'Uniq', keyType: 'BigInt' };
    if (s === 'running-numbers') return { table: 'RunningNumber', keyCol: 'uniq', keyType: 'BigInt' };
  }
  if (m === 'settings') {
    if (s === 'rbac' || s === 'users') return { table: 'Users', keyCol: 'Uniq', keyType: 'BigInt' };
    if (s === 'closing-periods') return { table: 'ClosingModul', keyCol: 'Uniq', keyType: 'BigInt' };
    if (s === 'freeze-stock') return { table: 'FSSet', keyCol: 'Uniq', keyType: 'BigInt' };
    if (s === 'gl-set') return { table: 'GLSet', keyCol: 'uniq', keyType: 'BigInt' };
    if (s === 'sync') return { table: 'Sync_Log', keyCol: 'Uniq', keyType: 'BigInt' };
  }
  if (m === 'accounting') {
    if (s === 'tb') return { table: 'GL_Account_Balance', keyCol: 'Uniq', keyType: 'BigInt' };
    if (s === 'bspl') return { table: 'BSPLset', keyCol: 'uniq', keyType: 'BigInt' };
    if (s === 'pnc') return { table: 'Background_Jobs', keyCol: 'uniq', keyType: 'BigInt' };
    return { table: 'Journal', keyCol: 'Voucher_No', keyType: 'VarChar' };
  }
  if (m === 'tax') {
    if (s === 'wht') return { table: 'Tax_Withholding', keyCol: 'Uniq', keyType: 'BigInt' };
    if (s === 'masters') return { table: 'RunningNumber_Tax', keyCol: 'Uniq', keyType: 'BigInt' };
    return { table: 'Tax', keyCol: 'Uniq', keyType: 'BigInt' };
  }
  if (m === 'supply-chain') {
    if (s === 'projects') return { table: 'Project_Master', keyCol: 'Uniq', keyType: 'BigInt' };
    if (s === 'procurement') return { table: 'ST_PO', keyCol: 'PO_No', keyType: 'VarChar' };
    if (s === 'sales') return { table: 'ST_SO', keyCol: 'SO_No', keyType: 'VarChar' };
    if (s === 'inventory') return { table: 'Material_Doc', keyCol: 'Doc_No', keyType: 'VarChar' };
    if (s === 'payments') return { table: 'ST_Voucher', keyCol: 'Voucher_No', keyType: 'VarChar' };
    return { table: 'ST_Invoice', keyCol: 'Invoice_No', keyType: 'VarChar' };
  }
  if (m === 'operations') {
    if (s === 'assets') return { table: 'AssetRegister', keyCol: 'AssetNo', keyType: 'VarChar' };
    if (s === 'loans') return { table: 'Loan_Transaction', keyCol: 'uniq', keyType: 'BigInt' };
    if (s === 'agency') return { table: 'Agency_EDP', keyCol: 'uniq', keyType: 'BigInt' };
    if (s === 'chartering') return { table: 'Chartering', keyCol: 'SPONo', keyType: 'VarChar' };
    if (s === 'ship-repair') return { table: 'SHY_REPAIR_M', keyCol: 'TRANS_NO', keyType: 'VarChar' };
    if (s === 'crew') return { table: 'CREW', keyCol: 'Code', keyType: 'VarChar' };
  }
  if (m === 'approvals') {
    if (s === 'matrix') return { table: 'Release_Matrix', keyCol: 'Uniq', keyType: 'BigInt' };
    return { table: 'Release_Doc', keyCol: 'Uniq', keyType: 'BigInt' };
  }

  return null;
}

export async function GET(req: NextRequest) {
  try {
    await requireSession();
    const mod = req.nextUrl.searchParams.get('module') || '';
    const sub = req.nextUrl.searchParams.get('sub') || '';
    const id = req.nextUrl.searchParams.get('id') || '';

    const spec = resolveLookupSpec(mod, sub);
    if (!spec) {
      throw new ApiError('UNSUPPORTED_MODULE', `No live table mapping for ${mod}/${sub}`, 400);
    }

    const cleanId = spec.table === 'Material_Doc' && id.includes('-') ? id.replace(/-\d+$/, '') : id;
    const paramVal = spec.keyType === 'VarChar' ? cleanId : Number(cleanId);
    if (spec.keyType !== 'VarChar' && Number.isNaN(paramVal)) {
      throw new ApiError('INVALID_ID', `Expected numeric key for ${spec.table}.${spec.keyCol}`, 400);
    }

    const rows = await queryVarChar<Record<string, unknown>>(
      `SELECT TOP 50 * FROM dbo.${spec.table} WHERE ${spec.keyCol} = @id`,
      [{ name: 'id', type: spec.keyType, value: paramVal }]
    );

    if (rows.length === 0) {
      throw new ApiError('NOT_FOUND', `Record ${id} not found in ${spec.table}`, 404);
    }

    // Mask password field if reading dbo.Users
    const sanitized = rows.map((r) => {
      if ('Password' in r) return { ...r, Password: '********' };
      return r;
    });

    return ok({
      table: spec.table,
      keyCol: spec.keyCol,
      record: sanitized[0],
      lines: sanitized,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
