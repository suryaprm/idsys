'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { App, Button, Card, Table, Tag } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { useUi } from '@/features/shell/UiProviders';
import { ModulePageHeader } from '@/features/shell/PageShell';
import { RowActionBar } from '@/features/shell/RowActionBar';

export default function OperationsViewPage() {
  const params = useParams<{ view: string }>();
  const router = useRouter();
  const { activeCompany } = useUi();
  const { message } = App.useApp();
  const view = params.view || 'agency';

  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  const isCostingApi = ['assets', 'loans', 'diagnostics'].includes(view);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const base = isCostingApi ? '/api/v1/costing' : '/api/v1/operations';
      const res = await fetch(`${base}?view=${view}&companyCode=${activeCompany}`);
      const json = await res.json();
      if (json.status === 'SUCCESS') setRows(json.data ?? []);
    } finally {
      setLoading(false);
    }
  }, [view, activeCompany, isCostingApi]);

  useEffect(() => {
    load();
  }, [load]);

  const syncCrewHr = async (crewId: string) => {
    const res = await fetch('/api/v1/operations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'SYNC_CREW_HR', crewId, targetStatus: 'APPROVED' }),
    });
    if (res.ok) {
      message.success('Crew synced to HRSystem (idempotent)');
      load();
    }
  };

  return (
    <div className="space-y-5">
      <ModulePageHeader
        tcode={view === 'assets' ? 'FA01' : view === 'loans' ? 'LN01' : view === 'chartering' ? 'CH01' : view === 'ship-repair' ? 'SHY01' : view === 'crew' ? 'CR01' : 'AG01'}
        moduleName="Operations"
        title={`Maritime & Operations: ${view.toUpperCase()}`}
        subtitle="Fixed Assets · Loans (Actual/360) · Agency EDP & Kwitansi · Chartering · ShipRepair WBS · Crew HRSystem · Production"
        companyCode={activeCompany}
        actions={
          view !== 'diagnostics' && view !== 'production' && view !== 'production-legacy' ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => router.push(`/operations/${view}/new`)}>
              New {view}
            </Button>
          ) : undefined
        }
      />

      <Card className="rounded-2xl shadow-sm">
        <Table
          size="small"
          scroll={{ x: 'max-content' }}
          rowKey={(r) => String(r.id ?? r.code)}
          loading={loading}
          dataSource={rows}
          columns={
            view === 'diagnostics'
              ? [
                  { title: 'Audit', dataIndex: 'code', className: 'font-mono font-semibold' },
                  { title: 'Reconciliation Check', dataIndex: 'name' },
                  { title: 'Records Checked', dataIndex: 'recordsChecked', align: 'right' },
                  { title: 'Discrepancies', dataIndex: 'discrepancies', align: 'right' },
                  { title: 'Status', dataIndex: 'status', render: (s: string) => <Tag color="green">{s}</Tag> },
                ]
              : view === 'assets'
                ? [
                    { title: 'Asset No', dataIndex: 'assetNo', className: 'font-mono font-semibold' },
                    { title: 'Name', dataIndex: 'name' },
                    { title: 'Methods', render: (_: unknown, r: Record<string, unknown>) => `Com:${r.commercialMethod} / Fis:${r.fiscalMethod}` },
                    { title: 'NBV Commercial', dataIndex: 'nbvCommercial', align: 'right', className: 'font-mono tabular-nums' },
                    { title: 'NBV Fiscal', dataIndex: 'nbvFiscal', align: 'right', className: 'font-mono tabular-nums' },
                    {
                      title: 'Actions',
                      fixed: 'right' as const,
                      width: 185,
                      render: (_: unknown, r: Record<string, unknown>) => (
                        <RowActionBar module="operations" sub="assets" recordId={String(r.id)} actions={['view', 'edit', 'copy', 'del', 'print']} />
                      ),
                    },
                  ]
                : view === 'loans'
                  ? [
                      { title: 'Loan No', dataIndex: 'loanNo', className: 'font-mono font-semibold' },
                      { title: 'Lender', dataIndex: 'lenderVendorCode' },
                      { title: 'Principal', dataIndex: 'principal', align: 'right', className: 'font-mono tabular-nums' },
                      { title: 'Rate %', dataIndex: 'annualRatePercent', align: 'right', className: 'font-mono' },
                      {
                        title: 'Actions',
                        fixed: 'right' as const,
                        width: 160,
                        render: (_: unknown, r: Record<string, unknown>) => (
                          <RowActionBar module="operations" sub="loans" recordId={String(r.id)} actions={['view', 'edit', 'del', 'print']} />
                        ),
                      },
                    ]
                  : view === 'chartering'
                    ? [
                        { title: 'Contract No', dataIndex: 'contractNo', className: 'font-mono font-semibold' },
                        { title: 'Mode', dataIndex: 'mode', render: (v: string) => <Tag color="blue">{v}</Tag> },
                        { title: 'Vessel', dataIndex: 'vesselCode' },
                        { title: 'Ccy', dataIndex: 'vatRule', render: (v: string) => <Tag color="purple">{v}</Tag> },
                        { title: 'Freight', dataIndex: 'freightAmountDoc', align: 'right', className: 'font-mono tabular-nums' },
                        {
                          title: 'Actions',
                          fixed: 'right' as const,
                          width: 185,
                          render: (_: unknown, r: Record<string, unknown>) => (
                            <RowActionBar module="operations" sub="chartering" recordId={String(r.id)} actions={['view', 'edit', 'copy', 'del', 'print']} />
                          ),
                        },
                      ]
                    : view === 'ship-repair'
                      ? [
                          { title: 'Repair No', dataIndex: 'repairNo', className: 'font-mono font-semibold' },
                          { title: 'Vessel', dataIndex: 'vesselCode' },
                          { title: 'Work Type', dataIndex: 'estimatedCostIdr' },
                          { title: 'Customer', dataIndex: 'commercialPriceIdr' },
                          { title: 'Duration', dataIndex: 'marginPercent', render: (v: string) => <Tag color="green">{v}d</Tag> },
                          {
                            title: 'Actions',
                            fixed: 'right' as const,
                            width: 185,
                            render: (_: unknown, r: Record<string, unknown>) => (
                              <RowActionBar module="operations" sub="ship-repair" recordId={String(r.id)} actions={['view', 'edit', 'copy', 'del', 'print']} />
                            ),
                          },
                        ]
                      : view === 'crew'
                        ? [
                            { title: 'Crew Code', dataIndex: 'crewCode', className: 'font-mono font-semibold' },
                            { title: 'Full Name', dataIndex: 'fullName' },
                            { title: 'Rank', dataIndex: 'rank' },
                            { title: 'Status', dataIndex: 'hrSyncStatus', render: (s: string) => <Tag color="green">{s}</Tag> },
                            {
                              title: 'Actions',
                              fixed: 'right' as const,
                              width: 165,
                              render: (_: unknown, r: Record<string, unknown>) => (
                                <RowActionBar
                                  module="operations"
                                  sub="crew"
                                  recordId={String(r.id)}
                                  actions={['view', 'edit', 'del', 'sync_hr']}
                                  onCustomAction={() => syncCrewHr(String(r.id))}
                                />
                              ),
                            },
                          ]
                        : [
                            { title: 'EDP No', dataIndex: 'edpNo', className: 'font-mono font-semibold' },
                            { title: 'Vessel', dataIndex: 'vesselCode' },
                            { title: 'Port', dataIndex: 'portCode' },
                            { title: 'Status', dataIndex: 'status', render: (s: string) => <Tag color="blue">{s}</Tag> },
                            { title: 'GRT', dataIndex: 'estimatedTotalIdr', align: 'right', className: 'font-mono tabular-nums font-semibold' },
                            {
                              title: 'Actions',
                              fixed: 'right' as const,
                              width: 245,
                              render: (_: unknown, r: Record<string, unknown>) => (
                                <RowActionBar
                                  module="operations"
                                  sub="agency"
                                  recordId={String(r.id)}
                                  actions={['view', 'edit', 'copy', 'del', 'confirm', 'print', 'print_split']}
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
