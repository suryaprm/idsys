import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const BUILT_IN_ROLES = [
  ['MCP', 'Mark Complete'],
  ['EPPR', 'Edit Price PR'],
  ['WHT', 'Update WHT No'],
  ['UPV', 'Update Posted Voucher'],
  ['BASS-MASTER', 'BASSnet Master Sync'],
  ['BASS-INVOICE', 'BASSnet Invoice'],
  ['BASS-JOURNAL', 'BASSnet Journal'],
  ['RLS_Com', 'Release Commercial'],
  ['PAY-CREATOR', 'Payment Voucher Creator'],
  ['PAY-CHECKER', 'Payment Voucher Checker'],
  ['AGC-OPR', 'Agency Operations'],
  ['AGC-AR', 'Agency AR & Billing'],
  ['Vendor-Tax', 'Vendor Tax Access'],
  ['VENDOR_ALL_TAB', 'Vendor All Tabs'],
  ['Tax-Lock', 'Tax Period Lock'],
  ['TAX-FLAG-DELETE', 'Tax Flag Delete'],
  ['ASM', 'Allow Stock Minus'],
  ['UPL-MDM', 'Upload Master Data'],
  ['UPL-TAX', 'Upload Tax Data'],
  ['DELETE_UNIT_CONVERTION', 'Delete Unit Conversion'],
  ['COST-LOG', 'View Costing Logs'],
] as const;

const TCODES = [
  // Dashboard
  ['DASH', 'Dashboard', 'Dashboard', 'Dasbor', '/dashboard', 1],
  // Approvals
  ['RLS', 'Approvals', 'Approval Inbox', 'Kotak Persetujuan', '/approvals/inbox', 10],
  ['MD39', 'Approvals', 'Release Matrix', 'Matriks Persetujuan', '/approvals/matrix', 11],
  // Accounting
  ['ACC02', 'Accounting', 'Customer / Supplier Ledger', 'Buku Besar Cust/Supp', '/accounting/cust-supp', 20],
  ['ACC07', 'Accounting', 'Manual Journal', 'Jurnal Manual', '/accounting/journals', 21],
  ['ACC08', 'Accounting', 'Recurring Journal', 'Jurnal Berulang', '/accounting/recurring', 21],
  ['ACC13', 'Accounting', 'GL Ledger Inquiry', 'Inkuiri Buku Besar', '/accounting/ledger', 22],
  ['ACC18', 'Accounting', 'Open-Item Clearing', 'Kliring Open-Item', '/accounting/clearing', 23],
  ['ACC20', 'Accounting', 'Forex & Unrealized FX', 'Valas & Revaluasi', '/accounting/forex', 24],
  ['ACC01', 'Accounting', 'Trial Balance', 'Neraca Saldo', '/accounting/tb', 25],
  ['ACC1001', 'Accounting', 'BS / PL & Vessel P&L', 'Neraca & Laba Rugi', '/accounting/bspl', 26],
  ['ACC14', 'Accounting', 'Period-End Cockpit (PNC)', 'Kokpit Tutup Buku', '/accounting/pnc', 27],
  ['ACC22', 'Accounting', 'Dunning Letters', 'Surat Penagihan', '/accounting/dunning', 28],
  // Tax & Coretax
  ['ACC15', 'Tax', 'VAT & Coretax XML', 'PPN & XML Coretax', '/tax/vat', 30],
  ['ACC16', 'Tax', 'Withholding Tax (PPh)', 'PPh & Unifikasi', '/tax/wht', 31],
  ['MTPIV', 'Tax', 'Faktur Pajak Distribution (PIV)', 'Distribusi Faktur Pajak', '/tax/piv', 32],
  ['MD45', 'Tax', 'Tax Masters & NSFP', 'Master Pajak & NSFP', '/tax/masters', 33],
  // Supply Chain
  ['MTPRJ', 'Supply Chain', 'CAPEX, AFCE & Project WBS', 'CAPEX & Proyek WBS', '/supply-chain/projects', 40],
  ['MTPO', 'Supply Chain', 'Procurement (PR/PQ/CO/PO/SES)', 'Pengadaan (P2P)', '/supply-chain/procurement', 41],
  ['MTSO', 'Supply Chain', 'Sales, DO & DO Memo', 'Penjualan & Pengiriman', '/supply-chain/sales', 42],
  ['MTINV', 'Supply Chain', 'Inventory & 50+ Movements', 'Persediaan & Mutasi', '/supply-chain/inventory', 43],
  ['MTLIV', 'Supply Chain', 'AP/AR & BASSnet Invoicing', 'Faktur AP/AR & BASSnet', '/supply-chain/invoicing', 44],
  ['MTPAY', 'Supply Chain', 'Vouchers, Payments, PPV & MCM', 'Voucher, Pembayaran & Bank', '/supply-chain/payments', 45],
  // Operations
  ['AS01', 'Operations', 'Fixed Assets & Depreciation', 'Aset Tetap & Penyusutan', '/operations/assets', 50],
  ['LN01', 'Operations', 'Loans & Actual/360 Accrual', 'Pinjaman & Akrual Bunga', '/operations/loans', 51],
  ['AG01', 'Operations', 'Agency EDP & Port Call', 'Keagenan EDP', '/operations/agency', 52],
  ['AG05', 'Operations', 'Agency Kwitansi', 'Kwitansi Keagenan', '/operations/agency', 53],
  ['CH01', 'Operations', 'Chartering (SPAL / Fixture / SI)', 'Charter Kapal', '/operations/chartering', 54],
  ['SR01', 'Operations', 'ShipRepair WBS & Commercial', 'Perbaikan Kapal', '/operations/ship-repair', 55],
  ['CR01', 'Operations', 'Crew & HRSystem Sync', 'Kru & Sinkron HRSystem', '/operations/crew', 56],
  ['PD01', 'Operations', 'Own Production (PrdOwn)', 'Produksi Sendiri (BOM)', '/operations/production', 57],
  ['PRD01', 'Operations', 'Production Legacy (T_PRD)', 'Produksi (T_PRD)', '/operations/production-legacy', 58],
  ['DG01', 'Operations', 'Reconciliation Diagnostics', 'Diagnostik Rekonsiliasi', '/operations/diagnostics', 59],
  // Reports
  ['RPT01', 'Reports', 'Curated Report Launcher', 'Pusat Laporan', '/reports', 60],
  // Master Data
  ['MD01', 'Master Data', 'Companies & Org Structure', 'Perusahaan & Organisasi', '/master-data/organization', 70],
  ['MLOC001', 'Master Data', 'Location Billing Address', 'Alamat Tagihan Lokasi', '/master-data/organization', 71],
  ['MD02', 'Master Data', 'Chart of Accounts & Cost Centers', 'Bagan Akun & Pusat Biaya', '/master-data/coa', 72],
  ['MD03', 'Master Data', 'Vendors & Customers', 'Vendor & Pelanggan', '/master-data/vendors', 73],
  ['MD04', 'Master Data', 'Materials & Fleet Vessels', 'Material & Kapal', '/master-data/materials', 74],
  ['MD05', 'Master Data', 'Currency & FX Rates (D/A/K/C)', 'Kurs Mata Uang', '/master-data/currency', 75],
  ['MD30', 'Master Data', 'Daily FX Rate', 'Kurs Harian', '/master-data/currency', 76],
  ['MD31', 'Master Data', 'KMK Tax FX Rate', 'Kurs Pajak KMK', '/master-data/currency', 77],
  ['MD32', 'Master Data', 'Closing FX Rate', 'Kurs Penutupan', '/master-data/currency', 78],
  ['MD06', 'Master Data', 'Atomic Running Numbers', 'Penomoran Dokumen', '/master-data/running-numbers', 79],
  // Settings
  ['SET00', 'Settings', 'RBAC (4-Layer Security)', 'Kontrol Akses (RBAC)', '/settings/rbac', 80],
  ['SET01', 'Settings', 'Closing Periods & Tax Locks', 'Periode Tutup Buku', '/settings/closing-periods', 81],
  ['SETFS', 'Settings', 'Freeze Stock Controls', 'Pembekuan Stok', '/settings/freeze-stock', 82],
  ['SET02', 'Settings', 'GL Auto-Posting & BS/PL Set', 'Pengaturan GL & BS/PL', '/settings/gl-set', 83],
  ['SYNC1', 'Settings', 'External Sync (BASSnet/SRS/Cron)', 'Sinkronisasi Eksternal', '/settings/sync', 84],
] as const;

const COMPANIES = [
  ['USDA', 'PT Usaha Semesta Duta Abadi', '0123456789012345', '0123456789012345000000'],
  ['SJA', 'PT Seroja Jaya Agensi', '0234567890123456', '0234567890123456000000'],
  ['USJ', 'PT Usaha Semesta Jaya', '0345678901234567', '0345678901234567000000'],
  ['GNP', 'PT Graha Nusa Perkasa', '0456789012345678', '0456789012345678000000'],
] as const;

const MOVEMENT_TYPES = [
  ['OB', 'Opening Balance', 'IN', false],
  ['GRPO', 'Goods Receipt PO', 'IN', false],
  ['GRPO/C', 'Cancel Goods Receipt PO', 'OUT', true],
  ['GISO', 'Goods Issue Sales Order', 'OUT', false],
  ['GISO/C', 'Cancel Goods Issue SO', 'IN', true],
  ['TP', 'Transfer Posting', 'TRANSFER', false],
  ['TRFIN', 'Inter-Plant Transfer In', 'IN', false],
  ['TRFOUT', 'Inter-Plant Transfer Out', 'OUT', false],
  ['MIXIN', 'Blending / Mixing In', 'MIX', false],
  ['MIXOUT', 'Blending / Mixing Out', 'MIX', false],
  ['GIC', 'Goods Issue Cost Center', 'OUT', false],
  ['GIA', 'Goods Issue Asset', 'OUT', false],
  ['GIP', 'Goods Issue Project', 'OUT', false],
  ['GIPRD', 'Goods Issue Production', 'OUT', false],
  ['GRPRD', 'Goods Receipt Production', 'IN', false],
  ['ADJ_SO', 'Stock Opname Adjustment', 'ADJ', false],
] as const;

const REPORTS = [
  ['ACC_TB_ADV', 'Advanced Trial Balance', 'Neraca Saldo Lanjutan', 'ACC'],
  ['ACC_PSAK_AGING', 'PSAK Vendor & GI/IR Aging', 'Umur Hutang/Piutang PSAK', 'ACC'],
  ['ACC_CASHBANK', 'Cash & Bank Daily Reconciliation', 'Rekonsiliasi Kas & Bank', 'ACC'],
  ['MT_GR_COMPARE', 'GR vs Logistics Invoice Verification', 'Perbandingan GR vs LIV', 'MT'],
  ['MT_INV_AGING', 'Inventory Aging (6 Bands + DS01)', 'Umur Persediaan (DS01)', 'MT'],
  ['MT_MAP_MCB', 'MAP & MCB Valuation Analysis', 'Analisis Valuasi MAP & MCB', 'MT'],
  ['OPS_AGENCY_EDP', 'Agency Disbursement Account Summary', 'Ringkasan EDP Keagenan', 'OPS'],
  ['BASS_SYNC_AUDIT', 'BASSnet Cross-DB Reconciliation', 'Rekonsiliasi BASSnet', 'BASS'],
  ['SRS_SYNC_AUDIT', 'SRS Financial Push Log', 'Log Kirim SRS', 'SRS'],
] as const;

async function main() {
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@12345!';
  const passwordHash = await bcrypt.hash(adminPassword, 12);

  // 1. Seed Superuser Admin (full access to all modules)
  const adminUser = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {
      isAdmin: true,
      isSpv: true,
      isActive: true,
      isDeleted: false,
      updatedBy: 'SEED',
    },
    create: {
      username: 'admin',
      passwordHash,
      fullName: 'System Administrator',
      email: 'admin@idsys.local',
      useAd: false,
      isAdmin: true,
      isSpv: true,
      isActive: true,
      createdBy: 'SEED',
      updatedBy: 'SEED',
    },
  });

  // 2. Seed Superadmin Group
  const superGroup = await prisma.group.upsert({
    where: { code: 'SUPERADMIN' },
    update: { name: 'Super Administrators', isDeleted: false },
    create: {
      code: 'SUPERADMIN',
      name: 'Super Administrators',
      createdBy: 'SEED',
      updatedBy: 'SEED',
    },
  });

  // 3. Seed Companies + Business Areas + Plants + SLocs
  for (const [code, name, npwp, nitku] of COMPANIES) {
    await prisma.company.upsert({
      where: { code },
      update: { name, npwp, nitku, isActive: true, isDeleted: false },
      create: { code, name, npwp, nitku, createdBy: 'SEED', updatedBy: 'SEED' },
    });

    await prisma.groupAssignment.upsert({
      where: {
        userId_groupId_companyCode: {
          userId: adminUser.id,
          groupId: superGroup.id,
          companyCode: code,
        },
      },
      update: { isDeleted: false },
      create: {
        userId: adminUser.id,
        groupId: superGroup.id,
        companyCode: code,
        createdBy: 'SEED',
        updatedBy: 'SEED',
      },
    });

    await prisma.businessArea.upsert({
      where: { companyCode_code: { companyCode: code, code: 'HO' } },
      update: { isDeleted: false },
      create: { companyCode: code, code: 'HO', name: `${code} Head Office`, createdBy: 'SEED', updatedBy: 'SEED' },
    });

    await prisma.businessArea.upsert({
      where: { companyCode_code: { companyCode: code, code: 'SPI' } },
      update: { isDeleted: false },
      create: { companyCode: code, code: 'SPI', name: `${code} Shipping Operations`, createdBy: 'SEED', updatedBy: 'SEED' },
    });

    await prisma.plant.upsert({
      where: { companyCode_code: { companyCode: code, code: 'P001' } },
      update: { isDeleted: false },
      create: { companyCode: code, businessArea: 'HO', code: 'P001', name: `${code} Main Terminal`, createdBy: 'SEED', updatedBy: 'SEED' },
    });

    await prisma.storageLocation.upsert({
      where: { companyCode_plantCode_code: { companyCode: code, plantCode: 'P001', code: 'SL01' } },
      update: { isDeleted: false },
      create: { companyCode: code, plantCode: 'P001', code: 'SL01', name: 'Main Warehouse', createdBy: 'SEED', updatedBy: 'SEED' },
    });

    // Open current & next year closing periods for all modules
    const openFrom = new Date('2025-01-01T00:00:00Z');
    const openTo = new Date('2027-12-31T23:59:59Z');
    for (const moduleType of ['INV', 'MNT', 'TRADE', 'NONTRADE', 'VATIN', 'VATOUT', 'TB'] as const) {
      await prisma.closingModule.upsert({
        where: { companyCode_businessArea_moduleType: { companyCode: code, businessArea: '*', moduleType } },
        update: { openFrom, openTo, isDeleted: false },
        create: { companyCode: code, businessArea: '*', moduleType, openFrom, openTo, createdBy: 'SEED', updatedBy: 'SEED' },
      });
    }
    for (const taxDirection of ['IN', 'OUT']) {
      await prisma.closingTaxModule.upsert({
        where: { companyCode_taxDirection: { companyCode: code, taxDirection } },
        update: { openFrom, openTo, isDeleted: false },
        create: { companyCode: code, taxDirection, openFrom, openTo, createdBy: 'SEED', updatedBy: 'SEED' },
      });
    }

    // Core GL Accounts & GLSet
    const coreAccounts = [
      ['10010100', 'Bank Mandiri IDR', 'ASSET', false, true],
      ['11100100', 'Accounts Receivable Trade', 'ASSET', false, false],
      ['12100100', 'Inventory Trade Commodity', 'ASSET', false, false],
      ['14100100', 'Fixed Assets - Vessels & Equipment', 'ASSET', false, false],
      ['14200100', 'Accumulated Depreciation', 'ASSET', false, false],
      ['15100100', 'VAT In (PPN Masukan)', 'ASSET', false, false],
      ['21100100', 'Accounts Payable Trade', 'LIABILITY', false, false],
      ['21200100', 'GR/IR Clearing Account', 'LIABILITY', false, false],
      ['22100100', 'VAT Out (PPN Keluaran)', 'LIABILITY', false, false],
      ['22200100', 'Withholding Tax Payable (PPh)', 'LIABILITY', false, false],
      ['31100100', 'Retained Earnings', 'EQUITY', false, false],
      ['41100100', 'Freight & Sales Revenue', 'REVENUE', true, false],
      ['51100100', 'Cost of Goods Sold', 'EXPENSE', true, false],
      ['61100100', 'Depreciation Expense', 'EXPENSE', true, false],
      ['62100100', 'Interest Expense', 'EXPENSE', true, false],
      ['71100100', 'Realized FX Gain', 'REVENUE', true, false],
      ['71100200', 'Realized FX Loss', 'EXPENSE', true, false],
      ['71200100', 'Unrealized FX Gain', 'REVENUE', true, false],
      ['71200200', 'Unrealized FX Loss', 'EXPENSE', true, false],
    ] as const;

    for (const [glCode, glName, accountType, includeRe, isBank] of coreAccounts) {
      await prisma.glAccount.upsert({
        where: { companyCode_code: { companyCode: code, code: glCode } },
        update: { name: glName, accountType, includeRe, isBank, isDeleted: false },
        create: { companyCode: code, code: glCode, name: glName, accountType, includeRe, isBank, createdBy: 'SEED', updatedBy: 'SEED' },
      });
    }

    const glSets = [
      ['RE', 'ACC', '31100100'],
      ['GL_Forex_RGAIN', 'ACC', '71100100'],
      ['GL_Forex_RLOSS', 'ACC', '71100200'],
      ['GL_Forex_UGAIN', 'ACC', '71200100'],
      ['GL_Forex_ULOSS', 'ACC', '71200200'],
      ['GL_VAT_IN', 'ACC', '15100100'],
      ['GL_VAT_OUT', 'ACC', '22100100'],
      ['GL_WHT_PAYABLE', 'ACC', '22200100'],
      ['GL_GRIR', 'STOCK', '21200100'],
      ['GL_INVENTORY', 'STOCK', '12100100'],
      ['GL_AP_CONTROL', 'ACC', '21100100'],
      ['GL_AR_CONTROL', 'ACC', '11100100'],
      ['GL_DEPR_EXP', 'ACC', '61100100'],
      ['GL_ACCUM_DEPR', 'ACC', '14200100'],
      ['GL_INTEREST_EXP', 'ACC', '62100100'],
    ] as const;

    for (const [settingKey, category, glAccountCode] of glSets) {
      await prisma.glSetting.upsert({
        where: { companyCode_settingKey: { companyCode: code, settingKey } },
        update: { category, glAccountCode, isDeleted: false },
        create: { companyCode: code, settingKey, category, glAccountCode, createdBy: 'SEED', updatedBy: 'SEED' },
      });
    }

    // KPP & Tax Running Number Pool
    await prisma.kppCompany.upsert({
      where: { companyCode_kppCode: { companyCode: code, kppCode: '091' } },
      update: { isDeleted: false },
      create: {
        companyCode: code,
        kppCode: '091',
        kppName: 'KPP Wajib Pajak Besar Satu',
        branchNitku: nitku,
        isCoretaxMode: true,
        createdBy: 'SEED',
        updatedBy: 'SEED',
      },
    });
  }

  // 4. Seed All TCodes + Full CRUD to SUPERADMIN
  for (const [tcodeName, module, titleEn, titleId, routePath, ordinal] of TCODES) {
    const tcode = await prisma.tCode.upsert({
      where: { tcodeName },
      update: { module, titleEn, titleId, routePath, ordinal, isActive: true, isDeleted: false },
      create: { tcodeName, module, titleEn, titleId, routePath, ordinal, createdBy: 'SEED', updatedBy: 'SEED' },
    });

    await prisma.groupTCode.upsert({
      where: { groupId_tcodeId: { groupId: superGroup.id, tcodeId: tcode.id } },
      update: { activity: 'VAEDP', canView: true, canAdd: true, canEdit: true, canDelete: true, canPrint: true, isDeleted: false },
      create: {
        groupId: superGroup.id,
        tcodeId: tcode.id,
        activity: 'VAEDP',
        canView: true,
        canAdd: true,
        canEdit: true,
        canDelete: true,
        canPrint: true,
        createdBy: 'SEED',
        updatedBy: 'SEED',
      },
    });
  }

  // 5. Seed 21 Built-in Roles & Assign All to SUPERADMIN
  for (const [code, name] of BUILT_IN_ROLES) {
    const role = await prisma.role.upsert({
      where: { code },
      update: { name, isDeleted: false },
      create: { code, name, createdBy: 'SEED', updatedBy: 'SEED' },
    });

    await prisma.roleSetting.upsert({
      where: { roleId_targetType_targetId: { roleId: role.id, targetType: 'GROUP', targetId: superGroup.id } },
      update: { isDeleted: false },
      create: {
        roleId: role.id,
        targetType: 'GROUP',
        targetId: superGroup.id,
        createdBy: 'SEED',
        updatedBy: 'SEED',
      },
    });
  }

  // 6. Seed PMK 131/2024 VAT Rate & Tax Income Types
  await prisma.vatRate.upsert({
    where: { code: 'PMK_131_2024' },
    update: { dppNumerator: 11, dppDenominator: 12, vatPercent: 12, effectivePercent: 11, useOtherTaxBase: true, isDeleted: false },
    create: {
      code: 'PMK_131_2024',
      effectiveFrom: new Date('2025-01-01T00:00:00Z'),
      dppNumerator: 11,
      dppDenominator: 12,
      vatPercent: 12,
      effectivePercent: 11,
      useOtherTaxBase: true,
      createdBy: 'SEED',
      updatedBy: 'SEED',
    },
  });

  const taxIncomeTypes = [
    ['24-102-01', 'Loan Interest PPh 23', 'PPH23', 15, 30, false],
    ['24-104-01', 'Services PPh 23', 'PPH23', 2, 4, false],
    ['21-100-01', 'Progressive Employee/Contractor PPh 21', 'PPH21TF', 5, 6, true],
    ['28-403-02', 'Land & Building Rent PPh 4(2)', 'PPH4_2SEWA', 10, 10, false],
    ['28-410-01', 'Domestic Shipping PPh 15', 'PPH15', 1.2, 1.2, false],
    ['27-100-01', 'Foreign Services PPh 26', 'PPH26', 20, 20, false],
  ] as const;

  for (const [code, name, pphCategory, rateNpwp, rateNonNpwp, isProgressive] of taxIncomeTypes) {
    await prisma.taxIncomeType.upsert({
      where: { code },
      update: { name, pphCategory, rateNpwp, rateNonNpwp, isProgressive, isDeleted: false },
      create: { code, name, pphCategory, rateNpwp, rateNonNpwp, isProgressive, createdBy: 'SEED', updatedBy: 'SEED' },
    });
  }

  // 7. Seed Movement Types & Curated Reports
  for (const [code, name, direction, isCancel] of MOVEMENT_TYPES) {
    await prisma.movementType.upsert({
      where: { code },
      update: { name, direction, isCancel, isDeleted: false },
      create: { code, name, direction, isCancel, createdBy: 'SEED', updatedBy: 'SEED' },
    });
  }

  for (const [reportKey, titleEn, titleId, category] of REPORTS) {
    const rpt = await prisma.reportDefinition.upsert({
      where: { reportKey },
      update: { titleEn, titleId, category, isDeleted: false },
      create: { reportKey, titleEn, titleId, category, createdBy: 'SEED', updatedBy: 'SEED' },
    });

    await prisma.groupReportPermission.upsert({
      where: { groupId_reportId: { groupId: superGroup.id, reportId: rpt.id } },
      update: { canView: true, canExport: true, isDeleted: false },
      create: { groupId: superGroup.id, reportId: rpt.id, canView: true, canExport: true, createdBy: 'SEED', updatedBy: 'SEED' },
    });
  }

  // 8. Seed Sample Vendor, Material, Vessel, NSFP Pool, Currency Rate & BS/PL lines for USDA
  await prisma.vendor.upsert({
    where: { companyCode_code: { companyCode: 'USDA', code: 'V-0001' } },
    update: { isDeleted: false },
    create: {
      companyCode: 'USDA',
      code: 'V-0001',
      name: 'PT Pelabuhan Nusantara Utama',
      partnerType: 'BOTH',
      npwp: '0987654321098765',
      nitku: '0987654321098765000000',
      email: 'billing@pelabuhannusantara.co.id',
      creditLimit: 5000000000,
      createdBy: 'SEED',
      updatedBy: 'SEED',
    },
  });

  await prisma.material.upsert({
    where: { companyCode_code: { companyCode: 'USDA', code: 'MAT-CPO-01' } },
    update: { isDeleted: false },
    create: {
      companyCode: 'USDA',
      code: 'MAT-CPO-01',
      name: 'Crude Palm Oil (CPO) Grade A',
      materialType: 'TRADE',
      materialGroup: 'COMMODITY',
      baseUnit: 'MT',
      unitRef: 'UM.0001',
      kodeBarang: '151110',
      standardPrice: 14500000,
      limitPrice: 15000000,
      createdBy: 'SEED',
      updatedBy: 'SEED',
    },
  });

  await prisma.vessel.upsert({
    where: { companyCode_code: { companyCode: 'USDA', code: 'MV-WILMAR-01' } },
    update: { isDeleted: false },
    create: {
      companyCode: 'USDA',
      code: 'MV-WILMAR-01',
      name: 'MV Wilmar Nusantara',
      imoNo: 'IMO9876543',
      vesselClass: 'TANKER',
      vesselType: 'CHEMICAL_TANKER',
      loa: 145.5,
      grt: 12500,
      createdBy: 'SEED',
      updatedBy: 'SEED',
    },
  });

  const existingNsfp = await prisma.runningNumberTax.findFirst({
    where: { companyCode: 'USDA', kppCode: '091', isDeleted: false },
  });
  if (!existingNsfp) {
    await prisma.runningNumberTax.create({
      data: {
        companyCode: 'USDA',
        kppCode: '091',
        prefixCode: '040.001-26',
        rangeStart: BigInt(1),
        rangeEnd: BigInt(1000),
        currentNumber: BigInt(780), // Triggers >=75% dashboard alert demo
        validFrom: new Date('2026-01-01T00:00:00Z'),
        validTo: new Date('2026-12-31T23:59:59Z'),
        isCoretaxMode: true,
        createdBy: 'SEED',
        updatedBy: 'SEED',
      },
    });
  }

  const today = new Date('2026-12-18T00:00:00Z');
  for (const rateType of ['D', 'A', 'K', 'C'] as const) {
    await prisma.currencyRate.upsert({
      where: {
        companyCode_fromCurrency_toCurrency_rateType_rateDate: {
          companyCode: 'USDA',
          fromCurrency: 'USD',
          toCurrency: 'IDR',
          rateType,
          rateDate: today,
        },
      },
      update: { rate: 16250, isDeleted: false },
      create: {
        companyCode: 'USDA',
        fromCurrency: 'USD',
        toCurrency: 'IDR',
        rateType,
        rateDate: today,
        rate: 16250,
        createdBy: 'SEED',
        updatedBy: 'SEED',
      },
    });
  }

  const bsplLines = [
    [1, 'L01', 'Revenue', 'GL_RANGE', '40000000', '49999999', null],
    [2, 'L02', 'Cost of Goods Sold', 'GL_RANGE', '50000000', '59999999', null],
    [3, 'L03', 'Gross Profit', 'FORMULA', null, null, 'L01 - L02'],
    [4, 'L04', 'Operating Expenses', 'GL_RANGE', '60000000', '69999999', null],
    [5, 'L05', 'Net Profit Before Tax', 'FORMULA', null, null, 'L03 - L04'],
  ] as const;

  for (const [lineNo, lineCode, label, lineType, glFrom, glTo, formulaExpr] of bsplLines) {
    await prisma.bsplSet.upsert({
      where: { companyCode_reportType_lineCode: { companyCode: 'USDA', reportType: 'PL', lineCode } },
      update: { lineNo, label, lineType, glFrom, glTo, formulaExpr, isDeleted: false },
      create: {
        companyCode: 'USDA',
        reportType: 'PL',
        lineNo,
        lineCode,
        label,
        lineType,
        glFrom,
        glTo,
        formulaExpr,
        createdBy: 'SEED',
        updatedBy: 'SEED',
      },
    });
  }

  console.log('Seeded IDSYS_REV: admin superuser, 4 companies, 42 TCodes, 21 Roles, PMK 131/2024 VAT, 16 MVTs, 9 Reports.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
