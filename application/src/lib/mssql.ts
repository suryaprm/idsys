import sql from 'mssql';

const globalForMssql = globalThis as unknown as {
  mssqlPool: Promise<sql.ConnectionPool> | undefined;
};

export interface VarCharParam {
  name: string;
  value: string | number | Date | boolean | null;
  type: 'VarChar' | 'NVarChar' | 'Int' | 'BigInt' | 'Decimal' | 'DateTime2' | 'Bit';
  length?: number;
}

export function buildMssqlConfig(): sql.config {
  return {
    server: process.env.MSSQL_HOST || '10.200.200.135',
    port: Number(process.env.MSSQL_PORT || 1433),
    database: process.env.MSSQL_DATABASE || 'IDSYS_USJ_QA',
    user: process.env.MSSQL_USER || '',
    password: process.env.MSSQL_PASSWORD || '',
    pool: {
      min: Number(process.env.MSSQL_POOL_MIN || 5),
      max: Number(process.env.MSSQL_POOL_MAX || 50),
      idleTimeoutMillis: 30_000,
    },
    options: {
      encrypt: process.env.MSSQL_ENCRYPT !== 'false',
      trustServerCertificate: process.env.MSSQL_TRUST_SERVER_CERT !== 'false',
    },
  };
}

export async function getMssqlPool(): Promise<sql.ConnectionPool> {
  if (!globalForMssql.mssqlPool) {
    const poolPromise = new sql.ConnectionPool(buildMssqlConfig()).connect();
    poolPromise.catch(() => {
      globalForMssql.mssqlPool = undefined;
    });
    globalForMssql.mssqlPool = poolPromise;
  }
  return globalForMssql.mssqlPool;
}

function bindParam(req: sql.Request, p: VarCharParam) {
  switch (p.type) {
    case 'VarChar':
      // Explicit sql.VarChar prevents SQL Server implicit conversion index scans on legacy VARCHAR columns
      req.input(p.name, p.length ? sql.VarChar(p.length) : sql.VarChar(sql.MAX), p.value);
      break;
    case 'NVarChar':
      req.input(p.name, p.length ? sql.NVarChar(p.length) : sql.NVarChar(sql.MAX), p.value);
      break;
    case 'Int':
      req.input(p.name, sql.Int, p.value);
      break;
    case 'BigInt':
      req.input(p.name, sql.BigInt, p.value);
      break;
    case 'Decimal':
      req.input(p.name, sql.Decimal(22, 4), p.value);
      break;
    case 'DateTime2':
      req.input(p.name, sql.DateTime2, p.value);
      break;
    case 'Bit':
      req.input(p.name, sql.Bit, p.value);
      break;
  }
}

/**
 * Parameterized SQL Server query with explicit sql.VarChar typing (replaces legacy SQL.cs:233).
 */
export async function queryVarChar<T = Record<string, unknown>>(
  sqlText: string,
  params: VarCharParam[] = []
): Promise<T[]> {
  const pool = await getMssqlPool();
  const request = pool.request();
  for (const p of params) bindParam(request, p);
  const result = await request.query<T>(sqlText);
  return result.recordset;
}

/**
 * Executes existing SQL Server Stored Procedures (e.g., dbo.stpFixedAssetCommercial, dbo.stpSelisihAsset*).
 */
export async function executeStoredProc<T = Record<string, unknown>>(
  procName: string,
  params: VarCharParam[] = []
): Promise<T[]> {
  if (!/^[A-Za-z0-9_.]+$/.test(procName)) {
    throw new Error(`Unsafe stored procedure name: ${procName}`);
  }
  const pool = await getMssqlPool();
  const request = pool.request();
  for (const p of params) bindParam(request, p);
  const result = await request.execute<T>(procName);
  return result.recordset ?? [];
}

/**
 * Runs a SQL Server transaction with sys.sp_set_session_context bound to the EXACT same connection.
 * Required for legacy triggers such as Agency_EDP_Port_Expenses (`@key = N'delete_key'`).
 */
export async function withSessionContext<T>(
  contextKey: string,
  contextValue: string,
  work: (tx: sql.Transaction) => Promise<T>
): Promise<T> {
  const pool = await getMssqlPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const ctxReq = new sql.Request(tx);
    ctxReq.input('key', sql.NVarChar(128), contextKey);
    ctxReq.input('val', sql.NVarChar(256), contextValue);
    await ctxReq.query('EXEC sys.sp_set_session_context @key = @key, @value = @val');
    const result = await work(tx);
    await tx.commit();
    return result;
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}

/**
 * Builds SQL Server atomic row-lock query string (UPDLOCK, ROWLOCK, HOLDLOCK) for RunningNumber* tables.
 */
export function buildAtomicUpdLockSql(tableName: 'RunningNumber' | 'RunningNumber_Tax' | 'RunningNumber_WHT'): string {
  return `SELECT TOP 1 * FROM dbo.${tableName} WITH (UPDLOCK, ROWLOCK, HOLDLOCK) WHERE Coy = @coy AND DocType = @docType AND PeriodKey = @periodKey`;
}

export { sql };
