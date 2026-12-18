'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { App, Button, Card, Table, Tag } from 'antd';
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { useUi } from '@/features/shell/UiProviders';
import { ModulePageHeader } from '@/features/shell/PageShell';
import { RowActionBar } from '@/features/shell/RowActionBar';

const CONFIG: Record<string, { title: string; entity: string; tcode: string; subtitle: string }> = {
  organization: { title: 'Companies & Organization Structure', entity: 'companies', tcode: 'MD01', subtitle: 'Companies, Business Areas, Plants, Storage Locations, Locations & NPWP' },
  coa: { title: 'Chart of Accounts & Cost Centers', entity: 'gl-accounts', tcode: 'MD06', subtitle: '5-Level GL Accounts, Cost Centers, Functional Areas, Internal Orders & BiayaGen' },
  vendors: { title: 'Unified Vendors & Customers', entity: 'vendors', tcode: 'MD07', subtitle: 'Vendor & Customer Master (Location, Company, Bank, NPWP, DGT/SKB/SK, Special GL)' },
  materials: { title: 'Materials, Units & Fleet Vessels', entity: 'materials', tcode: 'MD09', subtitle: 'Material Catalog, Valuation Class, UoM Conversions & Fleet Vessel Registers' },
  currency: { title: 'Currency & FX Rates (D / A / K / C)', entity: 'currency-rates', tcode: 'MD30', subtitle: 'Daily, Average, KMK Tax & Month-End Closing Exchange Rates' },
  'running-numbers': { title: 'Atomic Running Numbers', entity: 'running-numbers', tcode: 'MD06', subtitle: 'SQL Server UPDLOCK, ROWLOCK, HOLDLOCK Sequence Pools' },
};

export default function MasterDataEntityPage() {
  const params = useParams<{ entity: string }>();
  const router = useRouter();
  const { activeCompany } = useUi();
  const { message } = App.useApp();
  const cfg = CONFIG[params.entity] ?? CONFIG.vendors;

  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/master-data?entity=${cfg.entity}&companyCode=${activeCompany}`);
      const json = await res.json();
      if (json.status === 'SUCCESS') setRows(json.data);
      else message.error(json.error?.message || 'Failed loading data');
    } finally {
      setLoading(false);
    }
  }, [cfg.entity, activeCompany, message]);

  useEffect(() => {
    load();
  }, [load]);

  const columns =
    cfg.entity === 'vendors'
      ? [
          { title: 'Code', dataIndex: 'code', className: 'font-mono font-semibold' },
          { title: 'Name', dataIndex: 'name' },
          { title: 'Type', dataIndex: 'partnerType', render: (v: string) => <Tag>{v}</Tag> },
          { title: 'NPWP', dataIndex: 'npwp', className: 'font-mono text-xs' },
        ]
      : cfg.entity === 'materials'
        ? [
            { title: 'Code', dataIndex: 'code', className: 'font-mono font-semibold' },
            { title: 'Name', dataIndex: 'name' },
            { title: 'Type', dataIndex: 'materialType', render: (v: string) => <Tag>{v}</Tag> },
            { title: 'Unit', dataIndex: 'baseUnit' },
          ]
        : cfg.entity === 'currency-rates'
          ? [
              { title: 'Pair', render: (_: unknown, r: Record<string, unknown>) => `${r.fromCurrency}/${r.toCurrency}` },
              { title: 'Type', dataIndex: 'rateType', render: (v: string) => <Tag color="geekblue">{v}</Tag> },
              { title: 'Date', dataIndex: 'rateDate', render: (v: string) => String(v ?? '').slice(0, 10) },
              { title: 'Rate', dataIndex: 'rate', align: 'right' as const, className: 'font-mono tabular-nums' },
            ]
          : cfg.entity === 'running-numbers'
            ? [
                { title: 'TransType', dataIndex: 'docType', className: 'font-mono font-semibold' },
                { title: 'Format', dataIndex: 'prefixTemplate', className: 'font-mono text-xs' },
                { title: 'Prefix', dataIndex: 'alphaPrefix', className: 'font-mono' },
                { title: 'Last Number', dataIndex: 'lastSequence', align: 'right' as const, className: 'font-mono tabular-nums' },
              ]
            : [
                { title: 'Code', dataIndex: 'code', className: 'font-mono font-semibold' },
                { title: 'Name', dataIndex: 'name' },
                { title: 'Detail', render: (_: unknown, r: Record<string, unknown>) => String(r.accountType ?? r.npwp ?? '-') },
              ];

  const actionCol = {
    title: 'Actions',
    key: 'actions',
    fixed: 'right' as const,
    width: 155,
    render: (_: unknown, r: Record<string, unknown>) => (
      <RowActionBar
        module="master-data"
        sub={params.entity}
        recordId={String(r.id ?? r.code ?? r.docType)}
        actions={['view', 'edit', 'copy', 'del']}
      />
    ),
  };

  return (
    <div className="space-y-5">
      <ModulePageHeader
        tcode={cfg.tcode}
        moduleName="Master Data"
        title={cfg.title}
        subtitle={cfg.subtitle}
        companyCode={activeCompany}
        actions={
          <>
            <Button icon={<ReloadOutlined />} onClick={load}>Refresh</Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => router.push(`/master-data/${params.entity}/new`)}
            >
              Add {params.entity}
            </Button>
          </>
        }
      />

      <Card className="rounded-2xl shadow-sm">
        <Table
          size="small"
          scroll={{ x: 'max-content' }}
          rowKey={(r) => String(r.id ?? r.code ?? r.docType)}
          loading={loading}
          dataSource={rows}
          columns={[...columns, actionCol]}
        />
      </Card>
    </div>
  );
}
