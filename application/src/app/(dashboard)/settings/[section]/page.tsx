'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { App, Button, Card, Space, Table, Tag } from 'antd';
import { SyncOutlined } from '@ant-design/icons';
import { useParams } from 'next/navigation';
import { useUi } from '@/features/shell/UiProviders';
import { ModulePageHeader } from '@/features/shell/PageShell';
import { RowActionBar } from '@/features/shell/RowActionBar';

export default function SettingsControlPage() {
  const params = useParams<{ section: string }>();
  const { activeCompany } = useUi();
  const { message } = App.useApp();
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  const section = params.section;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const url =
        section === 'sync'
          ? '/api/v1/sync'
          : `/api/v1/master-data?entity=${section}&companyCode=${activeCompany}`;
      const res = await fetch(url);
      const json = await res.json();
      if (json.status === 'SUCCESS') setRows(json.data);
    } finally {
      setLoading(false);
    }
  }, [section, activeCompany]);

  useEffect(() => {
    load();
  }, [load]);

  const triggerSync = async (connector: 'BASSNET' | 'SRS' | 'AUTO_BLOCK' | 'AUTO_RESEND') => {
    const res = await fetch('/api/v1/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyCode: activeCompany, connector, domain: 'ALL' }),
    });
    if (res.ok) {
      message.success(`${connector} sync completed and logged`);
      load();
    }
  };

  return (
    <div className="space-y-5">
      <ModulePageHeader
        tcode={section.toUpperCase()}
        moduleName="Settings"
        title={`System Control: ${section.toUpperCase()}`}
        subtitle="Live SQL Server configuration tables with per-row Display / Edit / Delete actions"
        companyCode={activeCompany}
        actions={
          section === 'sync' ? (
            <Space wrap>
              <Button type="primary" icon={<SyncOutlined />} onClick={() => triggerSync('BASSNET')}>Sync BASSnet</Button>
              <Button icon={<SyncOutlined />} onClick={() => triggerSync('SRS')}>Push SRS</Button>
              <Button icon={<SyncOutlined />} onClick={() => triggerSync('AUTO_BLOCK')}>Run AutoBlock</Button>
              <Button icon={<SyncOutlined />} onClick={() => triggerSync('AUTO_RESEND')}>Run AutoResend</Button>
            </Space>
          ) : undefined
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
            section === 'sync'
              ? [
                  { title: 'Connector', dataIndex: 'connector', render: (v: string) => <Tag color="blue">{v}</Tag> },
                  { title: 'Domain / Ref', dataIndex: 'domain' },
                  { title: 'Status', dataIndex: 'status', render: (v: string) => <Tag color="green">{v}</Tag> },
                  { title: 'Timestamp', dataIndex: 'createdAt', render: (v: string) => String(v ?? '').slice(0, 19).replace('T', ' ') },
                  {
                    title: 'Actions',
                    fixed: 'right' as const,
                    width: 100,
                    render: (_: unknown, r: Record<string, unknown>) => (
                      <RowActionBar module="settings" sub="sync" recordId={String(r.id)} actions={['view', 'print']} />
                    ),
                  },
                ]
              : section === 'gl-set'
                ? [
                    { title: 'Category', dataIndex: 'category', render: (v: string) => <Tag>{v}</Tag> },
                    { title: 'Setting Key', dataIndex: 'settingKey', className: 'font-mono font-semibold' },
                    { title: 'GL Account', dataIndex: 'glAccountCode', className: 'font-mono' },
                    {
                      title: 'Actions',
                      fixed: 'right' as const,
                      width: 135,
                      render: (_: unknown, r: Record<string, unknown>) => (
                        <RowActionBar module="settings" sub="gl-set" recordId={String(r.id)} actions={['view', 'edit', 'del']} />
                      ),
                    },
                  ]
                : [
                    { title: 'Company', dataIndex: 'companyCode' },
                    { title: 'Module / Version', render: (_: unknown, r: Record<string, unknown>) => String(r.moduleType ?? `v${r.versionNo ?? 1}`) },
                    { title: 'Open / Effective From', render: (_: unknown, r: Record<string, unknown>) => String(r.openFrom ?? r.effectiveFrom ?? '').slice(0, 10) },
                    { title: 'Open / Effective To', render: (_: unknown, r: Record<string, unknown>) => String(r.openTo ?? r.effectiveTo ?? '').slice(0, 10) },
                    {
                      title: 'Actions',
                      fixed: 'right' as const,
                      width: 135,
                      render: (_: unknown, r: Record<string, unknown>) => (
                        <RowActionBar module="settings" sub={section} recordId={String(r.id)} actions={['view', 'edit', 'del']} />
                      ),
                    },
                  ]
          }
        />
      </Card>
    </div>
  );
}
