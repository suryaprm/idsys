'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { App, Button, Card, Table, Tag } from 'antd';
import { DownloadOutlined, PlusOutlined } from '@ant-design/icons';
import { useUi } from '@/features/shell/UiProviders';
import { ModulePageHeader } from '@/features/shell/PageShell';
import { RowActionBar } from '@/features/shell/RowActionBar';

export default function TaxSuitePage() {
  const params = useParams<{ view: string }>();
  const router = useRouter();
  const { activeCompany } = useUi();
  const { message } = App.useApp();
  const view = params.view || 'vat';

  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const q = view === 'wht' ? 'wht' : view === 'piv' ? 'piv' : 'vat';
      const res = await fetch(`/api/v1/tax?view=${q}&companyCode=${activeCompany}`);
      const json = await res.json();
      if (json.status === 'SUCCESS') {
        setRows(
          view === 'wht'
            ? json.data.rows ?? []
            : view === 'piv'
              ? json.data ?? []
              : view === 'masters'
                ? json.data.alerts ?? []
                : json.data.invoices ?? []
        );
      }
    } finally {
      setLoading(false);
    }
  }, [view, activeCompany]);

  useEffect(() => {
    load();
  }, [load]);

  const exportFile = async (action: 'EXPORT_CORETAX_XML' | 'EXPORT_EFAKTUR_CSV', ext: string) => {
    if (selectedIds.length === 0) {
      message.warning('Select at least one VAT invoice first');
      return;
    }
    const res = await fetch('/api/v1/tax', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, companyCode: activeCompany, taxInvoiceIds: selectedIds }),
    });
    if (!res.ok) {
      message.error('Export failed');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `idsys-${activeCompany}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
    message.success(`Downloaded ${ext.toUpperCase()}`);
  };

  return (
    <div className="space-y-5">
      <ModulePageHeader
        tcode={view === 'wht' ? 'ACC16' : view === 'piv' ? 'MTPIV' : view === 'masters' ? 'MD45' : 'ACC15'}
        moduleName="Tax & Coretax"
        title={`Indonesian Tax & DJP Coretax: ${view.toUpperCase()}`}
        subtitle="PMK 131/2024 DPP Nilai Lain (11/12 × 12%) · 16-Digit NPWP / 22-Digit NITKU · Coretax XML & e-Bupot"
        companyCode={activeCompany}
        actions={
          <>
            {view === 'vat' && (
              <>
                <Button icon={<DownloadOutlined />} onClick={() => exportFile('EXPORT_CORETAX_XML', 'xml')}>Coretax XML</Button>
                <Button icon={<DownloadOutlined />} onClick={() => exportFile('EXPORT_EFAKTUR_CSV', 'csv')}>e-Faktur CSV</Button>
              </>
            )}
            {(view === 'vat' || view === 'wht') && (
              <Button type="primary" icon={<PlusOutlined />} onClick={() => router.push(`/tax/${view}/new`)}>
                {view === 'wht' ? 'New WHT / Bupot' : 'New Faktur Pajak'}
              </Button>
            )}
          </>
        }
      />

      <Card className="rounded-2xl shadow-sm">
        <Table
          size="small"
          scroll={{ x: 'max-content' }}
          rowKey="id"
          loading={loading}
          dataSource={rows}
          rowSelection={
            view === 'vat'
              ? { selectedRowKeys: selectedIds, onChange: (keys) => setSelectedIds(keys.map(String)) }
              : undefined
          }
          columns={
            view === 'wht'
              ? [
                  { title: 'Bupot No', dataIndex: 'bupotNumber', className: 'font-mono font-semibold' },
                  { title: 'Category', dataIndex: 'pphCategory', render: (v: string) => <Tag color="purple">{v}</Tag> },
                  { title: 'Object', dataIndex: 'taxObjectCode', className: 'font-mono' },
                  { title: 'Facility', dataIndex: 'facilityType', render: (v: string) => <Tag>{v}</Tag> },
                  { title: 'Gross (IDR)', dataIndex: 'grossAmountIdr', align: 'right', className: 'font-mono tabular-nums' },
                  { title: 'WHT (IDR)', dataIndex: 'whtAmountIdr', align: 'right', className: 'font-mono tabular-nums font-semibold' },
                  {
                    title: 'Actions',
                    fixed: 'right' as const,
                    width: 160,
                    render: (_: unknown, r: Record<string, unknown>) => (
                      <RowActionBar module="tax" sub="wht" recordId={String(r.id)} actions={['view', 'edit', 'del', 'print']} />
                    ),
                  },
                ]
              : view === 'masters'
                ? [
                    { title: 'Company', dataIndex: 'companyCode' },
                    { title: 'KPP', dataIndex: 'kppCode', className: 'font-mono' },
                    { title: 'Prefix', dataIndex: 'prefixCode', className: 'font-mono' },
                    { title: 'Utilization %', dataIndex: 'utilizationPct', render: (v: number) => <Tag color="orange">{v}%</Tag> },
                    { title: 'Remaining', dataIndex: 'remaining', align: 'right', className: 'font-mono' },
                    {
                      title: 'Actions',
                      fixed: 'right' as const,
                      width: 130,
                      render: (_: unknown, r: Record<string, unknown>) => (
                        <RowActionBar module="tax" sub="masters" recordId={String(r.id)} actions={['view', 'edit', 'del']} />
                      ),
                    },
                  ]
                : [
                    { title: 'Dir', dataIndex: 'direction', width: 65, render: (v: string) => <Tag color={v === 'PK' ? 'blue' : 'cyan'}>{v}</Tag> },
                    { title: 'Faktur No', dataIndex: 'fakturNumber', className: 'font-mono font-semibold' },
                    { title: 'Vendor', dataIndex: 'vendorCode' },
                    { title: 'DPP', dataIndex: 'taxBaseIdr', align: 'right', className: 'font-mono tabular-nums' },
                    { title: 'DPP Nilai Lain (11/12)', dataIndex: 'otherTaxBaseIdr', align: 'right', className: 'font-mono tabular-nums' },
                    { title: 'PPN (12%)', dataIndex: 'vatIdr', align: 'right', className: 'font-mono tabular-nums font-semibold' },
                    {
                      title: 'Actions',
                      fixed: 'right' as const,
                      width: 240,
                      render: (_: unknown, r: Record<string, unknown>) => (
                        <RowActionBar
                          module="tax"
                          sub="vat"
                          recordId={String(r.id)}
                          actions={['view', 'edit', 'flagdel', 'del', 'unexport', 'unflagdel', 'print']}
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
