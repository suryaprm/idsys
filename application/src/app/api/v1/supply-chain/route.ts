import { NextRequest } from 'next/server';
import { requireSession } from '@/lib/auth';
import { authorizeTCode } from '@/lib/rbac';
import { queryVarChar } from '@/lib/mssql';
import { handleApiError, ok } from '@/lib/apiResponse';

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const view = req.nextUrl.searchParams.get('view') ?? 'invoices';
    const rbac = await authorizeTCode(session, 'MT08', 'V');
    const coy = req.nextUrl.searchParams.get('companyCode') || rbac.authorizedCompanies[0]?.code || 'USJ';

    if (view === 'projects') {
      const rows = await queryVarChar(
        `SELECT TOP 200
                Uniq AS id,
                Project_No AS projectNo,
                ISNULL(Description, Project_No) AS name,
                ISNULL(Cost_Category, 'CAPEX') AS projectType,
                CAST(ROUND(ISNULL(Budget, 0), 2) AS DECIMAL(22, 2)) AS budget,
                ISNULL(Release_Code, 'ACTIVE') AS status
         FROM dbo.Project_Master
         WHERE Coy = @coy AND Delete_Date IS NULL
         ORDER BY Uniq DESC`,
        [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
      );
      return ok(rows);
    }

    if (view === 'docs') {
      const [pos, sos] = await Promise.all([
        queryVarChar(
          `SELECT TOP 100
                  PO_No AS id,
                  PO_No AS docNo,
                  ISNULL(Doc_Type, 'PO') AS docCategory,
                  ISNULL(Supp_Code, '') AS vendorCode,
                  ISNULL(Rate, 1) AS totalAmountDoc,
                  ISNULL(Release_Code, 'ACTIVE') AS status
           FROM dbo.ST_PO
           WHERE Coy = @coy
           ORDER BY PO_Date DESC`,
          [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
        ),
        queryVarChar(
          `SELECT TOP 100
                  SO_No AS id,
                  SO_No AS docNo,
                  ISNULL(Trans_Type, 'SO') AS docCategory,
                  ISNULL(Cust_Code, '') AS vendorCode,
                  ISNULL(Rate, 1) AS totalAmountDoc,
                  ISNULL(Release_Code, 'ACTIVE') AS status
           FROM dbo.ST_SO
           WHERE Coy = @coy
           ORDER BY SO_Date DESC`,
          [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
        ),
      ]);
      return ok([...pos, ...sos]);
    }

    if (view === 'inventory') {
      const [docs, mvts, wb] = await Promise.all([
        queryVarChar(
          `SELECT TOP 200
                  CONCAT(Doc_No, '-', CAST(ISNULL(Item_No, 1) AS VARCHAR(20))) AS id,
                  Doc_No AS docNo,
                  ISNULL(Mvt, '') AS mvtCode,
                  ISNULL(Material_Code, '') AS materialCode,
                  CAST(ROUND(ISNULL(Qty, 0), 4) AS DECIMAL(18, 4)) AS qty,
                  ISNULL(UOM, '') AS totalValue
           FROM dbo.Material_Doc
           WHERE Coy = @coy
           ORDER BY Post_Date DESC, Doc_No DESC`,
          [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
        ),
        queryVarChar(`SELECT Uniq AS id, Code AS code, Name AS name, Indicator AS direction FROM dbo._MVT ORDER BY Code`),
        queryVarChar(
          `SELECT TOP 100 UNIQ AS id, WBREF_NO AS ticketNo, ISNULL(DOP, '') AS doNo,
                  ISNULL(PLAT, '') AS vehicleNo, ISNULL(QTY, 0) AS netWeightKg
           FROM dbo.WB_TRANSACTION
           WHERE COY = @coy AND ISNULL(DELETED, 0) = 0
           ORDER BY UNIQ DESC`,
          [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
        ),
      ]);
      return ok({ docs, mvts, wb });
    }

    if (view === 'vouchers') {
      const rows = await queryVarChar(
        `SELECT TOP 200
                Voucher_No AS id,
                Voucher_No AS voucherNo,
                ISNULL(Type, 'PV') AS voucherType,
                ISNULL(CustSupp_Code, '') AS vendorCode,
                ISNULL(From_Bank_Name, ISNULL(Method, '')) AS bankTemplate,
                ISNULL(Ccy, 'IDR') AS totalAmountDoc,
                'POSTED' AS status
         FROM dbo.ST_Voucher
         WHERE Coy = @coy
         ORDER BY [Date] DESC, Voucher_No DESC`,
        [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
      );
      return ok(rows);
    }

    // Default: AP/AR Invoices (ST_Invoice)
    const invoices = await queryVarChar(
      `SELECT TOP 200
              Invoice_No AS id,
              Invoice_No AS invoiceNo,
              ISNULL(Trans_Type, 'INV') AS invoiceType,
              'IDSYS' AS sourceSystem,
              ISNULL(CustSupp_Code, '') AS vendorCode,
              CAST(ROUND(ISNULL(Total_Base, 0), 2) AS DECIMAL(22, 2)) AS subtotalDoc,
              CAST(ROUND(ISNULL(Total, 0) - ISNULL(Total_Base, 0), 2) AS DECIMAL(22, 2)) AS vatDoc,
              CAST(ROUND(ISNULL(Total, 0), 2) AS DECIMAL(22, 2)) AS grandTotalDoc,
              CASE WHEN ISNULL(Reversed, 0) = 1 THEN 'REVERSED' ELSE 'POSTED' END AS status
       FROM dbo.ST_Invoice
       WHERE Coy = @coy
       ORDER BY [Date] DESC, Invoice_No DESC`,
      [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
    );
    return ok(invoices);
  } catch (err) {
    return handleApiError(err);
  }
}
