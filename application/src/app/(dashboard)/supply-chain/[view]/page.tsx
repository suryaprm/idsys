'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button, Card, Table, Tag } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { useUi } from '@/features/shell/UiProviders';
import { ModulePageHeader } from '@/features/shell/PageShell';
import { RowActionBar } from '@/features/shell/RowActionBar';

export default function SupplyChainPage() {
  const params = useParams<{ view: string }>();
  const router = useRouter();
  const { activeCompany } = useUi();
  const view = params.view || 'invoicing';

  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  const apiView =
    view === 'projects'
      ? 'projects'
      : view === 'inventory'
        ? 'inventory'
        : view === 'payments'
          ? 'vouchers'
          : view === 'invoicing'
            ? 'invoices'
            : 'docs';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/supply-chain?view=${apiView}&companyCode=${activeCompany}`);
      const json = await res.json();
      if (json.status === 'SUCCESS') {
        setRows(apiView === 'inventory' ? json.data.docs ?? [] : json.data ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [apiView, activeCompany]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-5">
      <ModulePageHeader
        tcode={view === 'invoicing' ? 'MT08' : view === 'procurement' ? 'MT23' : 'MT01'}
        moduleName="Supply Chain (MT)"
        title={`Supply Chain: ${view.toUpperCase()}`}
        subtitle="CAPEX/WBS · P2P/O2C · 50+ _MVT & FreezeStock · Unified AP/AR/BASSnet Invoice · Maker-Checker PPV/MCM"
        companyCode={activeCompany}
        actions={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => router.push(`/supply-chain/${view}/new`)}>
            New {view}
          </Button>
        }
      />

      <Card className="rounded-2xl shadow-sm">
        <Table
          size="small"
          scroll={{ x: 'max-content' }}
          rowKey="id"
          loading={loading}
          dataSource={rows}
          columns={
            view === 'projects'
              ? [
                  { title: 'Project No', dataIndex: 'projectNo', className: 'font-mono font-semibold' },
                  { title: 'Name', dataIndex: 'name' },
                  { title: 'Type', dataIndex: 'projectType', render: (v: string) => <Tag>{v}</Tag> },
                  { title: 'Budget', dataIndex: 'budget', align: 'right', className: 'font-mono tabular-nums' },
                  { title: 'Status', dataIndex: 'status', render: (s: string) => <Tag color="green">{s}</Tag> },
                  {
                    title: 'Actions',
                    fixed: 'right' as const,
                    width: 185,
                    render: (_: unknown, r: Record<string, unknown>) => (
                      <RowActionBar module="supply-chain" sub="projects" recordId={String(r.id)} actions={['view', 'edit', 'del', 'print', 'grliv']} />
                    ),
                  },
                ]
              : view === 'inventory'
                ? [
                    { title: 'Mat Doc', dataIndex: 'docNo', className: 'font-mono font-semibold' },
                    { title: 'MVT', dataIndex: 'mvtCode', render: (v: string) => <Tag color="blue">{v}</Tag> },
                    { title: 'Material', dataIndex: 'materialCode', className: 'font-mono' },
                    { title: 'Qty', dataIndex: 'qty', align: 'right', className: 'font-mono tabular-nums' },
                    { title: 'UoM', dataIndex: 'totalValue', align: 'right', className: 'font-mono' },
                    {
                      title: 'Actions',
                      fixed: 'right' as const,
                      width: 160,
                      render: (_: unknown, r: Record<string, unknown>) => (
                        <RowActionBar module="supply-chain" sub="inventory" recordId={String(r.id)} actions={['view', 'edit', 'reverse', 'print']} />
                      ),
                    },
                  ]
                : view === 'payments'
                  ? [
                      { title: 'Voucher No', dataIndex: 'voucherNo', className: 'font-mono font-semibold' },
                      { title: 'Type', dataIndex: 'voucherType', render: (v: string) => <Tag>{v}</Tag> },
                      { title: 'Vendor', dataIndex: 'vendorCode' },
                      { title: 'Bank / Method', dataIndex: 'bankTemplate', className: 'font-mono text-xs' },
                      { title: 'Ccy', dataIndex: 'totalAmountDoc', align: 'right', className: 'font-mono' },
                      { title: 'Status', dataIndex: 'status', render: (s: string) => <Tag color="green">{s}</Tag> },
                      {
                        title: 'Actions',
                        fixed: 'right' as const,
                        width: 185,
                        render: (_: unknown, r: Record<string, unknown>) => (
                          <RowActionBar module="supply-chain" sub="payments" recordId={String(r.id)} actions={['view', 'edit', 'confirm', 'reverse', 'print']} />
                        ),
                      },
                    ]
                  : view === 'invoicing'
                    ? [
                        { title: 'Invoice No', dataIndex: 'invoiceNo', className: 'font-mono font-semibold' },
                        { title: 'Type', dataIndex: 'invoiceType', render: (v: string) => <Tag color="blue">{v}</Tag> },
                        { title: 'Source', dataIndex: 'sourceSystem', render: (v: string) => <Tag>{v}</Tag> },
                        { title: 'Vendor', dataIndex: 'vendorCode' },
                        { title: 'Subtotal', dataIndex: 'subtotalDoc', align: 'right', className: 'font-mono tabular-nums' },
                        { title: 'VAT', dataIndex: 'vatDoc', align: 'right', className: 'font-mono tabular-nums' },
                        { title: 'Grand Total', dataIndex: 'grandTotalDoc', align: 'right', className: 'font-mono tabular-nums font-semibold' },
                        {
                          title: 'Actions',
                          fixed: 'right' as const,
                          width: 160,
                          render: (_: unknown, r: Record<string, unknown>) => (
                            <RowActionBar module="supply-chain" sub="invoicing" recordId={String(r.id)} actions={['view', 'edit', 'reverse', 'print']} />
                          ),
                        },
                      ]
                    : [
                        { title: 'Doc No', dataIndex: 'docNo', className: 'font-mono font-semibold' },
                        { title: 'Category', dataIndex: 'docCategory', render: (v: string) => <Tag color="geekblue">{v}</Tag> },
                        { title: 'Vendor', dataIndex: 'vendorCode' },
                        { title: 'Rate', dataIndex: 'totalAmountDoc', align: 'right', className: 'font-mono tabular-nums' },
                        { title: 'Status', dataIndex: 'status', render: (s: string) => <Tag color="green">{s}</Tag> },
                        {
                          title: 'Actions',
                          fixed: 'right' as const,
                          width: 185,
                          render: (_: unknown, r: Record<string, unknown>) => (
                            <RowActionBar
                              module="supply-chain"
                              sub={String(r.docCategory).toUpperCase().startsWith('SO') ? 'sales' : 'procurement'}
                              recordId={String(r.id)}
                              actions={['view', 'edit', 'del', 'print', 'grliv']}
                            />
                          ),
                        },
                      ]
          }
        />
      </Card>
    </div>
  );
}
