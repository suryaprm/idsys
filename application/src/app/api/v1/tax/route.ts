import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/auth';
import { authorizeTCode } from '@/lib/rbac';
import { queryVarChar } from '@/lib/mssql';
import {
  buildCoretaxXml,
  buildEfakturCsv,
  calculatePmk131Vat,
} from '@/features/tax-coretax/taxCoretaxService';
import { handleApiError, ok } from '@/lib/apiResponse';

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const view = req.nextUrl.searchParams.get('view') ?? 'vat';
    const rbac = await authorizeTCode(session, view === 'wht' ? 'ACC16' : 'ACC15', 'V');
    const coy = req.nextUrl.searchParams.get('companyCode') || rbac.authorizedCompanies[0]?.code || 'USJ';

    if (view === 'wht') {
      const [rows, incomeTypes] = await Promise.all([
        queryVarChar(
          `SELECT TOP 200
                  Uniq AS id,
                  ISNULL(Tax_No, Voucher_No) AS bupotNumber,
                  ISNULL(PPH_Type, Type) AS pphCategory,
                  ISNULL(MAP_Code, GL_Account) AS taxObjectCode,
                  'NONE' AS facilityType,
                  CAST(ROUND(ISNULL(Amount_Bruto, Amount), 2) AS DECIMAL(22, 2)) AS grossAmountIdr,
                  CAST(ROUND(ISNULL(Tax_Amount, 0), 2) AS DECIMAL(22, 2)) AS whtAmountIdr,
                  Vendor_Code AS vendorCode,
                  Date AS taxDate
           FROM dbo.Tax_Withholding
           WHERE Coy = @coy
           ORDER BY Uniq DESC`,
          [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
        ),
        queryVarChar(
          `SELECT TOP 100 Uniq AS id, ISNULL(Tax_Object_Code, Tax_Income_Type) AS code,
                  Tax_Income_Desc AS name, PPH_Type AS pphCategory, NPWP AS rateNpwp, Non_NPWP AS rateNonNpwp
           FROM dbo.Tax_Income_Type ORDER BY Uniq`
        ),
      ]);
      return ok({ rows, incomeTypes });
    }

    if (view === 'piv') {
      const rows = await queryVarChar(
        `SELECT TOP 200 Uniq AS id, Coy AS companyCode, Vendor_Customer_Code AS customerCode,
                Tax_Invoice_No AS fakturNumber, Invoice_No AS invoiceNo, 'READY' AS sentStatus
         FROM dbo.Tax
         WHERE Coy = @coy AND Tax_Type = 'PK'
         ORDER BY Uniq DESC`,
        [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
      );
      return ok(rows);
    }

    const [invoices, vatRates, kpps, pools] = await Promise.all([
      queryVarChar<{
        id: string;
        direction: string;
        fakturNumber: string;
        vendorCode: string;
        buyerNpwp: string;
        taxDate: Date;
        taxBaseIdr: number;
      }>(
        `SELECT TOP 200
                T.Uniq AS id,
                ISNULL(T.Tax_Type, 'PK') AS direction,
                ISNULL(T.Tax_Invoice_No, T.Invoice_No) AS fakturNumber,
                ISNULL(T.Vendor_Customer_Code, '') AS vendorCode,
                ISNULL(T.NPWP_No, '') AS buyerNpwp,
                ISNULL(T.Tax_Invoice_Date, T.Create_Date) AS taxDate,
                ISNULL(I.Total_Base, 0) AS taxBaseIdr
         FROM dbo.Tax T
         LEFT JOIN dbo.ST_Invoice I ON I.Coy = T.Coy AND I.Invoice_No = T.Invoice_No
         WHERE T.Coy = @coy
         ORDER BY T.Uniq DESC`,
        [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
      ),
      queryVarChar(
        `SELECT TOP 50 Uniq AS id, Coy AS companyCode, Valid_From AS effectiveFrom, Valid_To AS effectiveTo, Rate AS vatPercent, DPP AS dpp
         FROM dbo.VAT_Rate WHERE Coy = @coy ORDER BY Valid_From DESC`,
        [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
      ),
      queryVarChar(
        `SELECT TOP 50 Uniq AS id, Coy AS companyCode, KPP_Code AS kppCode, NITKU AS branchNitku, PPH_NPWP AS pphNpwp
         FROM dbo.KPP_Company WHERE Coy = @coy ORDER BY KPP_Code`,
        [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
      ),
      queryVarChar<{ Uniq: string; Coy: string; KPP_Code: string; Prefix: string; From_No: number; To_No: number; Current_No: number }>(
        `SELECT TOP 50 Uniq, Coy, KPP_Code, Prefix, From_No, To_No, Current_No
         FROM dbo.RunningNumber_Tax WHERE Coy = @coy ORDER BY Valid_Date DESC`,
        [{ name: 'coy', type: 'VarChar', length: 10, value: coy }]
      ),
    ]);

    const enrichedInvoices = invoices.map((inv) => {
      const calc = calculatePmk131Vat({ taxBaseIdr: inv.taxBaseIdr || 0 });
      return {
        ...inv,
        taxBaseIdr: calc.netTaxBaseIdr,
        otherTaxBaseIdr: calc.otherTaxBaseIdr,
        vatIdr: calc.vatIdr,
      };
    });

    const alerts = pools.map((p) => {
      const total = Math.max(1, Number(p.To_No) - Number(p.From_No) + 1);
      const used = Math.max(0, Number(p.Current_No) - Number(p.From_No) + 1);
      return {
        id: String(p.Uniq),
        companyCode: p.Coy,
        kppCode: p.KPP_Code,
        prefixCode: p.Prefix,
        utilizationPct: Number(((used / total) * 100).toFixed(2)),
        remaining: Math.max(0, total - used),
      };
    });

    return ok({ invoices: enrichedInvoices, vatRates, kpps, alerts });
  } catch (err) {
    return handleApiError(err);
  }
}

const exportSchema = z.object({
  action: z.enum(['EXPORT_CORETAX_XML', 'EXPORT_EFAKTUR_CSV']),
  companyCode: z.string().default('USJ'),
  taxInvoiceIds: z.array(z.string()).min(1),
});

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    const body = exportSchema.parse(await req.json());
    await authorizeTCode(session, 'ACC15', 'P', body.companyCode);

    const [companyRows, taxRows] = await Promise.all([
      queryVarChar<{ NPWP: string; NITKU: string }>(
        `SELECT TOP 1 NPWP, NITKU FROM dbo._Company WHERE Coy = @coy`,
        [{ name: 'coy', type: 'VarChar', length: 10, value: body.companyCode }]
      ),
      queryVarChar<{
        Uniq: string;
        Tax_Invoice_No: string;
        Tax_Invoice_Date: Date;
        Vendor_Customer_Code: string;
        NPWP_No: string;
        Total_Base: number;
      }>(
        `SELECT TOP 50 T.Uniq, ISNULL(T.Tax_Invoice_No, T.Invoice_No) AS Tax_Invoice_No,
                ISNULL(T.Tax_Invoice_Date, GETDATE()) AS Tax_Invoice_Date,
                ISNULL(T.Vendor_Customer_Code, '') AS Vendor_Customer_Code,
                ISNULL(T.NPWP_No, '0000000000000000') AS NPWP_No,
                ISNULL(I.Total_Base, 0) AS Total_Base
         FROM dbo.Tax T
         LEFT JOIN dbo.ST_Invoice I ON I.Coy = T.Coy AND I.Invoice_No = T.Invoice_No
         WHERE T.Coy = @coy
         ORDER BY T.Uniq DESC`,
        [{ name: 'coy', type: 'VarChar', length: 10, value: body.companyCode }]
      ),
    ]);

    const selected = taxRows.filter((r) => body.taxInvoiceIds.includes(String(r.Uniq)));
    const targetRows = selected.length > 0 ? selected : taxRows.slice(0, 10);

    if (body.action === 'EXPORT_CORETAX_XML') {
      const xml = buildCoretaxXml({
        companyTin: (companyRows[0]?.NPWP || '0000000000000000').replace(/\D/g, ''),
        companyNitku: (companyRows[0]?.NITKU || '0000000000000000000000').replace(/\D/g, ''),
        invoices: targetRows.map((i) => {
          const calc = calculatePmk131Vat({ taxBaseIdr: i.Total_Base || 0 });
          const cleanNpwp = i.NPWP_No.replace(/\D/g, '').padEnd(16, '0');
          return {
            fakturNumber: i.Tax_Invoice_No,
            taxDate: new Date(i.Tax_Invoice_Date),
            trxCode: '04',
            buyerTin: cleanNpwp,
            buyerNitku: cleanNpwp.padEnd(22, '0'),
            buyerName: i.Vendor_Customer_Code || 'BUYER',
            buyerCountryRef: 'IDN',
            taxBaseIdr: calc.netTaxBaseIdr,
            otherTaxBaseIdr: calc.otherTaxBaseIdr,
            vatIdr: calc.vatIdr,
            lines: [
              {
                itemType: 'A',
                kodeBarang: '000000',
                name: `Invoice ${i.Tax_Invoice_No}`,
                unitRef: 'UM.0018',
                unitPrice: calc.netTaxBaseIdr,
                qty: '1',
                taxBase: calc.netTaxBaseIdr,
                otherTaxBase: calc.otherTaxBaseIdr,
                vat: calc.vatIdr,
              },
            ],
          };
        }),
      });
      return new NextResponse(xml, {
        status: 200,
        headers: {
          'Content-Type': 'application/xml; charset=utf-8',
          'Content-Disposition': `attachment; filename="coretax-${body.companyCode}.xml"`,
        },
      });
    }

    const csv = buildEfakturCsv(
      targetRows.map((i) => {
        const calc = calculatePmk131Vat({ taxBaseIdr: i.Total_Base || 0 });
        const dt = new Date(i.Tax_Invoice_Date);
        return {
          trxCode: '04',
          revisionCode: 0,
          fakturNumber: i.Tax_Invoice_No,
          taxPeriodMonth: dt.getUTCMonth() + 1,
          taxPeriodYear: dt.getUTCFullYear(),
          taxDate: dt,
          buyerNpwp: i.NPWP_No,
          vendorCode: i.Vendor_Customer_Code,
          taxBaseIdr: calc.netTaxBaseIdr,
          vatIdr: calc.vatIdr,
        };
      })
    );
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="efaktur-${body.companyCode}.csv"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
