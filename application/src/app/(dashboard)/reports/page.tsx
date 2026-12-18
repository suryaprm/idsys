'use client';

import React, { useEffect, useState } from 'react';
import { App, Button, Card, Table, Tag, Typography } from 'antd';
import { PlayCircleOutlined } from '@ant-design/icons';
import { useUi } from '@/features/shell/UiProviders';

interface ReportDef {
  id: string;
  reportKey: string;
  titleEn: string;
  titleId: string;
  category: string;
}

export default function CuratedReportsPage() {
  const { activeCompany, locale } = useUi();
  const { message } = App.useApp();
  const [catalog, setCatalog] = useState<ReportDef[]>([]);
  const [resultRows, setResultRows] = useState<Array<Record<string, unknown>>>([]);
  const [activeReport, setActiveReport] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/v1/reports')
      .then((r) => r.json())
      .then((j) => {
        if (j.status === 'SUCCESS') setCatalog(j.data);
      })
      .finally(() => setLoading(false));
  }, []);

  const runReport = async (reportKey: string) => {
    setActiveReport(reportKey);
    const res = await fetch('/api/v1/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reportKey, companyCode: activeCompany }),
    });
    const json = await res.json();
    if (res.ok) {
      setResultRows(json.data.rows ?? []);
      message.success(`Executed curated report ${reportKey} (${(json.data.rows ?? []).length} rows)`);
    } else {
      message.error(json.error?.message || 'Report access denied');
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <Typography.Title level={3} style={{ margin: 0 }}>
          Curated Parameterized Report Launcher (RPT01)
        </Typography.Title>
        <Typography.Text type="secondary">
          Zero Dynamic Raw SQL · Enforces GroupReports + Plant/BA Row-Level Security · Company: {activeCompany}
        </Typography.Text>
      </div>

      <Card className="rounded-xl" title="Authorized Report Catalog">
        <Table
          size="small"
          rowKey="id"
          loading={loading}
          dataSource={catalog}
          columns={[
            { title: 'Category', dataIndex: 'category', width: 95, render: (v: string) => <Tag color="blue">{v}</Tag> },
            { title: 'Key', dataIndex: 'reportKey', className: 'font-mono font-semibold' },
            { title: 'Title', render: (_, r) => (locale === 'id' ? r.titleId : r.titleEn) },
            {
              title: 'Run',
              width: 110,
              render: (_, r) => (
                <Button size="small" type="primary" icon={<PlayCircleOutlined />} onClick={() => runReport(r.reportKey)}>
                  Execute
                </Button>
              ),
            },
          ]}
        />
      </Card>

      {activeReport && (
        <Card className="rounded-xl" title={`Output Preview: ${activeReport} (${resultRows.length} rows)`}>
          <pre className="text-xs font-mono overflow-x-auto max-h-96 p-3 rounded-lg bg-slate-100 dark:bg-slate-900">
            {JSON.stringify(resultRows.slice(0, 20), null, 2)}
          </pre>
        </Card>
      )}
    </div>
  );
}
