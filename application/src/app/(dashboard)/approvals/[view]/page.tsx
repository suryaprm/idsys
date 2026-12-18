'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { App, Button, Card, Space, Table, Tag, Typography } from 'antd';
import { CheckOutlined, CloseOutlined, MailOutlined, PlusOutlined } from '@ant-design/icons';
import { ModulePageHeader } from '@/features/shell/PageShell';
import { RowActionBar } from '@/features/shell/RowActionBar';
import { useUi } from '@/features/shell/UiProviders';

export default function ApprovalsPage() {
  const params = useParams<{ view: string }>();
  const router = useRouter();
  const { activeCompany } = useUi();
  const { message } = App.useApp();
  const view = params.view || 'inbox';

  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/approvals?view=${view}`);
      const json = await res.json();
      if (json.status === 'SUCCESS') setRows(json.data);
    } finally {
      setLoading(false);
    }
  }, [view]);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async (releaseDocId: string, decision: 'APPROVED' | 'REJECTED') => {
    const res = await fetch('/api/v1/approvals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'DECIDE',
        releaseDocId,
        decision,
        comment: decision === 'REJECTED' ? 'Rejected in Web Inbox' : 'Approved via Web Inbox',
      }),
    });
    const json = await res.json();
    if (res.ok) {
      message.success(`Document ${json.data.status}`);
      load();
    } else {
      message.error(json.error?.message || 'Action failed');
    }
  };

  const issueJwtLink = async (releaseDocId: string, revision: number) => {
    const res = await fetch('/api/v1/approvals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'ISSUE_EMAIL_TOKEN', releaseDocId, revision, decision: 'APPROVED' }),
    });
    const json = await res.json();
    if (res.ok) message.info(`Signed one-time JWT issued (jti: ${json.data.jti.slice(0, 8)}...)`);
  };

  return (
    <div className="space-y-5">
      <ModulePageHeader
        tcode={view === 'matrix' ? 'MD39' : 'RLS'}
        moduleName="Approvals"
        title={view === 'matrix' ? 'Release Matrix Configuration' : 'Unified Approval Inbox'}
        subtitle="HIERARCHY / AND / OR · USD FX Threshold · Signed One-Time JWT Email Approval"
        companyCode={activeCompany}
        actions={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => router.push(`/approvals/${view}/new`)}>
            {view === 'matrix' ? 'New Release Matrix' : 'Submit Release Document'}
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
            view === 'matrix'
              ? [
                  { title: 'Coy', dataIndex: 'companyCode' },
                  { title: 'Doc Type', dataIndex: 'docType', render: (v: string) => <Tag>{v}</Tag> },
                  { title: 'Code', dataIndex: 'releaseCode', className: 'font-mono' },
                  { title: 'Type', dataIndex: 'approvalType', render: (v: string) => <Tag color="blue">{v}</Tag> },
                  { title: 'Description', dataIndex: 'description' },
                  {
                    title: 'Actions',
                    fixed: 'right' as const,
                    width: 135,
                    render: (_: unknown, r: Record<string, unknown>) => (
                      <RowActionBar module="approvals" sub="matrix" recordId={String(r.id)} actions={['view', 'edit', 'del']} />
                    ),
                  },
                ]
              : [
                  { title: 'Coy', dataIndex: 'companyCode', width: 70 },
                  { title: 'Type', dataIndex: 'docType', width: 80, render: (v: string) => <Tag>{v}</Tag> },
                  { title: 'Doc No', dataIndex: 'docNo', className: 'font-mono font-semibold' },
                  { title: 'Rev', dataIndex: 'revision', width: 60 },
                  { title: 'Approver', dataIndex: 'approver', className: 'font-mono text-xs' },
                  {
                    title: 'Status',
                    dataIndex: 'status',
                    render: (s: string) => <Tag color={s === 'APPROVED' ? 'green' : s === 'REJECTED' ? 'red' : 'gold'}>{s}</Tag>,
                  },
                  {
                    title: 'Actions',
                    fixed: 'right' as const,
                    width: 240,
                    render: (_: unknown, r: Record<string, unknown>) => (
                      <Space size={4}>
                        <RowActionBar module="approvals" sub="inbox" recordId={String(r.id)} actions={['view']} />
                        {r.status === 'HOLD' ? (
                          <>
                            <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => decide(String(r.id), 'APPROVED')}>Approve</Button>
                            <Button size="small" danger icon={<CloseOutlined />} onClick={() => decide(String(r.id), 'REJECTED')}>Reject</Button>
                            <Button size="small" icon={<MailOutlined />} onClick={() => issueJwtLink(String(r.id), Number(r.revision))} />
                          </>
                        ) : (
                          <Typography.Text type="secondary" className="text-xs">Done</Typography.Text>
                        )}
                      </Space>
                    ),
                  },
                ]
          }
        />
      </Card>
    </div>
  );
}
