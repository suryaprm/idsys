'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { App, Button, Card, Col, Row, Space, Table, Tag, Typography } from 'antd';
import { PlayCircleOutlined, PlusOutlined } from '@ant-design/icons';
import { useUi } from '@/features/shell/UiProviders';
import { ModulePageHeader } from '@/features/shell/PageShell';
import { RowActionBar } from '@/features/shell/RowActionBar';

export default function AccountingViewPage() {
  const params = useParams<{ view: string }>();
  const router = useRouter();
  const { activeCompany } = useUi();
  const { message } = App.useApp();
  const view = params.view || 'journals';

  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      let url = `/api/v1/accounting/journals?companyCode=${activeCompany}`;
      if (view === 'tb') url = `/api/v1/accounting/statements?companyCode=${activeCompany}&type=TB`;
      if (view === 'bspl') url = `/api/v1/accounting/statements?companyCode=${activeCompany}&type=PL`;
      if (view === 'pnc') url = `/api/v1/costing?view=jobs&companyCode=${activeCompany}`;

      const res = await fetch(url);
      const json = await res.json();
      if (json.status === 'SUCCESS') {
        setRows(Array.isArray(json.data) ? json.data : json.data?.rows ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [view, activeCompany]);

  useEffect(() => {
    load();
  }, [load]);

  const runPncBatch = async (
    jobType: 'CC' | 'CCNT' | 'PFA' | 'PFEU' | 'MAP' | 'MCB' | 'PSAK' | 'INV_AGING' | 'RCR',
    mode: 'SIMULATE' | 'POST'
  ) => {
    const res = await fetch('/api/v1/costing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'RUN_BATCH', companyCode: activeCompany, jobType, mode }),
    });
    const json = await res.json();
    if (res.ok) {
      message.success(`${jobType} (${mode}) completed cleanly`);
      load();
    } else {
      message.error(json.error?.message || 'Batch job failed');
    }
  };

  return (
    <div className="space-y-5">
      <ModulePageHeader
        tcode={view === 'tb' ? 'ACC01' : view === 'bspl' ? 'ACC1001' : view === 'pnc' ? 'ACC14' : 'ACC07'}
        moduleName="Accounting"
        title={`Accounting Workspace: ${view.toUpperCase()}`}
        subtitle="Exact Decimal(22,4) Posting · Period 13+ · Safe AST BS/PL Engine · Clearing Reversal Guard"
        companyCode={activeCompany}
        actions={
          !['tb', 'bspl', 'pnc'].includes(view) ? (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => router.push(`/accounting/${view}/new`)}
            >
              New Balanced Journal
            </Button>
          ) : undefined
        }
      />

      {view === 'pnc' && (
        <Row gutter={[12, 12]}>
          {(
            [
              ['CC', 'Trade Costing V5 (Iterative Mixing)'],
              ['CCNT', 'Non-Trade Costing V5'],
              ['PFA', 'Asset Depr (Commercial & Fiscal)'],
              ['PFEU', 'Unrealized FX Revaluation (FEU)'],
              ['MAP', 'MAP / MCB Valuation'],
              ['INV_AGING', 'Inventory Aging (6 Bands + DS01)'],
            ] as const
          ).map(([code, label]) => (
            <Col xs={24} md={12} lg={8} key={code}>
              <Card size="small" className="rounded-2xl shadow-sm" title={<span className="font-mono">{code}</span>}>
                <Typography.Paragraph className="text-xs mb-3">{label}</Typography.Paragraph>
                <Space>
                  <Button size="small" icon={<PlayCircleOutlined />} onClick={() => runPncBatch(code, 'SIMULATE')}>
                    Simulate
                  </Button>
                  <Button size="small" type="primary" onClick={() => runPncBatch(code, 'POST')}>
                    Post
                  </Button>
                </Space>
              </Card>
            </Col>
          ))}
        </Row>
      )}

      <Card className="rounded-2xl shadow-sm">
        <Table
          size="small"
          scroll={{ x: 'max-content' }}
          rowKey={(r) => String(r.id ?? r.lineCode ?? r.glAccountCode)}
          loading={loading}
          dataSource={rows}
          columns={
            view === 'tb'
              ? [
                  { title: 'GL Code', dataIndex: 'glAccountCode', className: 'font-mono font-semibold' },
                  { title: 'Account Name', dataIndex: 'glName' },
                  { title: 'Opening', dataIndex: 'openingBalance', align: 'right', className: 'font-mono tabular-nums' },
                  { title: 'Debit', dataIndex: 'debitTotal', align: 'right', className: 'font-mono tabular-nums' },
                  { title: 'Credit', dataIndex: 'creditTotal', align: 'right', className: 'font-mono tabular-nums' },
                  { title: 'Closing', dataIndex: 'closingBalance', align: 'right', className: 'font-mono tabular-nums font-semibold' },
                  {
                    title: 'Actions',
                    fixed: 'right' as const,
                    width: 100,
                    render: (_: unknown, r: Record<string, unknown>) => (
                      <RowActionBar module="accounting" sub="tb" recordId={String(r.id)} actions={['view', 'print']} />
                    ),
                  },
                ]
              : view === 'bspl'
                ? [
                    { title: 'Code', dataIndex: 'lineCode', className: 'font-mono' },
                    { title: 'Statement Line', dataIndex: 'label' },
                    { title: 'Type', dataIndex: 'lineType', render: (v: string) => <Tag>{v}</Tag> },
                    { title: 'Amount / Formula', dataIndex: 'amount', align: 'right', className: 'font-mono tabular-nums font-semibold' },
                    {
                      title: 'Actions',
                      fixed: 'right' as const,
                      width: 130,
                      render: (_: unknown, r: Record<string, unknown>) => (
                        <RowActionBar module="accounting" sub="bspl" recordId={String(r.id)} actions={['view', 'edit', 'print']} />
                      ),
                    },
                  ]
                : view === 'pnc'
                  ? [
                      { title: 'Job', dataIndex: 'label' },
                      { title: 'Stage', dataIndex: 'stage' },
                      { title: 'State', dataIndex: 'state', render: (s: string) => <Tag color="green">{s}</Tag> },
                      {
                        title: 'Actions',
                        fixed: 'right' as const,
                        width: 100,
                        render: (_: unknown, r: Record<string, unknown>) => (
                          <RowActionBar module="accounting" sub="pnc" recordId={String(r.id)} actions={['view', 'print']} />
                        ),
                      },
                    ]
                  : [
                      { title: 'Doc No', dataIndex: 'docNo', className: 'font-mono font-semibold' },
                      { title: 'Type', dataIndex: 'docType', render: (v: string) => <Tag>{v}</Tag> },
                      { title: 'Period', render: (_: unknown, r: Record<string, unknown>) => `${r.fiscalYear}-${String(r.fiscalPeriod).padStart(2, '0')}` },
                      { title: 'Description', dataIndex: 'description' },
                      { title: 'Status', dataIndex: 'status', render: (s: string) => <Tag color={s === 'POSTED' ? 'green' : 'volcano'}>{s}</Tag> },
                      {
                        title: 'Actions',
                        fixed: 'right' as const,
                        width: 160,
                        render: (_: unknown, r: Record<string, unknown>) => (
                          <RowActionBar
                            module="accounting"
                            sub={view}
                            recordId={String(r.id ?? r.docNo)}
                            actions={['view', 'edit', 'reverse', 'print']}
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
