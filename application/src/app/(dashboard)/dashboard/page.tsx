'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Button, Card, Col, Progress, Row, Statistic, Table, Tag, Typography } from 'antd';
import {
  AppstoreOutlined,
  AuditOutlined,
  BankOutlined,
  CheckCircleOutlined,
  CompassOutlined,
  ControlOutlined,
  DatabaseOutlined,
  FileTextOutlined,
  PlusOutlined,
  ShoppingCartOutlined,
  ThunderboltOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { useUi } from '@/features/shell/UiProviders';

interface DashboardData {
  kpis: {
    pendingApprovals: number;
    activeJobs: number;
    taxAlerts: number;
    openPeriods: number;
  };
  pendingApprovals: Array<{
    id: string;
    companyCode: string;
    docType: string;
    docNo: string;
    usdAmount: string;
    status: string;
    currentLevel: number;
  }>;
  recentJobs: Array<{
    id: string;
    companyCode: string;
    label: string;
    state: string;
    progress: number;
  }>;
  taxAlerts: Array<{
    id: string;
    companyCode: string;
    kppCode: string;
    prefixCode: string;
    utilizationPct: number;
    remaining: number;
  }>;
}

const WSYS_MODULE_DIRECTORY = [
  { key: 'ACC', title: 'Accounting & GL', desc: 'Journals, Recurring, Ledger, Clearing, Forex, TB, BS/PL, PNC, CustSupp', path: '/accounting/journals', newPath: '/accounting/journals/new', icon: <BankOutlined />, color: 'text-blue-600 bg-blue-50 dark:bg-blue-950/50' },
  { key: 'TAX', title: 'Indonesian Tax & Coretax', desc: 'VAT PMK 131/2024, Coretax XML, e-Faktur, WHT PPh, PIV, KPP/NSFP', path: '/tax/vat', newPath: '/tax/vat/new', icon: <FileTextOutlined />, color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50' },
  { key: 'MT', title: 'Supply Chain (MT)', desc: 'CAPEX/AFCE/WBS, PR/PQ/CO/PO/SES, SO/DO/DOMemo, 50+ _MVT, Invoice, PPV/MCM', path: '/supply-chain/invoicing', newPath: '/supply-chain/invoicing/new', icon: <ShoppingCartOutlined />, color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50' },
  { key: 'RLS', title: 'Release & Approvals', desc: 'Unified Inbox, Release Matrix (HIERARCHY/AND/OR), Signed-JWT Email', path: '/approvals/inbox', newPath: '/approvals/inbox/new', icon: <AuditOutlined />, color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/50' },
  { key: 'OPS', title: 'Maritime Operations', desc: 'Agency EDP & Kwitansi, Chartering SPAL/Fixture, ShipRepair WBS, Crew HRSystem', path: '/operations/agency', newPath: '/operations/agency/new', icon: <CompassOutlined />, color: 'text-cyan-600 bg-cyan-50 dark:bg-cyan-950/50' },
  { key: 'FA', title: 'Assets, Loans & Production', desc: 'Fixed Assets SL/DDB, Loans Actual/360, PrdOwn BOM, Production T_PRD, Diagnostics', path: '/operations/assets', newPath: '/operations/assets/new', icon: <ThunderboltOutlined />, color: 'text-violet-600 bg-violet-50 dark:bg-violet-950/50' },
  { key: 'MD', title: 'Master Data (MD*)', desc: 'Company, BA, Plant, SLoc, CoA, Vendor, Material, Vessel, Currency, RunningNo', path: '/master-data/organization', newPath: '/master-data/vendors/new', icon: <DatabaseOutlined />, color: 'text-slate-700 bg-slate-100 dark:bg-slate-800 dark:text-slate-200' },
  { key: 'SET', title: 'RBAC, Controls & Reports', desc: '4-Layer RBAC, Closing Periods, FreezeStock, GLSet, Sync BASSnet/SRS, Reports', path: '/settings/rbac', newPath: '/settings/rbac/new', icon: <ControlOutlined />, color: 'text-rose-600 bg-rose-50 dark:bg-rose-950/50' },
];

export default function DashboardPage() {
  const router = useRouter();
  const { messages, activeCompany } = useUi();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/v1/dashboard')
      .then((r) => r.json())
      .then((json) => {
        if (json.status === 'SUCCESS') setData(json.data);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-700 p-6 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-mono mb-2">
              <span>SQL Server IDSYS_USJ_QA</span>
              <span>·</span>
              <span>184 Existing WSYS Modules</span>
              <span>·</span>
              <span>COY: {activeCompany}</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight m-0">{messages.dashboard.title}</h1>
            <p className="text-blue-100 text-sm mt-1 mb-0">
              100% Menu Parity · Dedicated Full-Page Forms · Admin Bypass All Modules & Actions
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="middle"
              icon={<PlusOutlined />}
              onClick={() => router.push('/accounting/journals/new')}
              className="bg-white text-blue-700 border-0 font-medium"
            >
              New Journal
            </Button>
            <Button
              size="middle"
              icon={<PlusOutlined />}
              onClick={() => router.push('/tax/vat/new')}
              className="bg-white/15 text-white border-white/30 hover:bg-white/25"
            >
              New Faktur Pajak
            </Button>
            <Button
              size="middle"
              icon={<AppstoreOutlined />}
              onClick={() => router.push('/reports')}
              className="bg-white/15 text-white border-white/30 hover:bg-white/25"
            >
              Reports
            </Button>
          </div>
        </div>
      </div>

      {data && data.taxAlerts.length > 0 && (
        <Alert
          type="warning"
          showIcon
          icon={<WarningOutlined />}
          className="rounded-xl"
          message={`Tax NSFP Quota Warning (>=75%) across ${data.taxAlerts.length} KPP pool(s)`}
          description={
            <div className="flex flex-wrap gap-2 mt-1">
              {data.taxAlerts.map((a) => (
                <Tag key={a.id} color="orange" className="font-mono">
                  {a.companyCode} / KPP {a.kppCode} ({a.prefixCode}): {a.utilizationPct}% used · {a.remaining} left
                </Tag>
              ))}
            </div>
          }
          action={
            <Button size="small" onClick={() => router.push('/tax/masters')}>
              Open MD45
            </Button>
          }
        />
      )}

      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={6}>
          <Card loading={loading} className="rounded-2xl shadow-sm hover:shadow-md transition-shadow">
            <Statistic title={messages.dashboard.pendingApprovals} value={data?.kpis.pendingApprovals ?? 0} prefix={<AuditOutlined className="text-blue-600" />} />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card loading={loading} className="rounded-2xl shadow-sm hover:shadow-md transition-shadow">
            <Statistic title={messages.dashboard.activeJobs} value={data?.recentJobs.length ?? 0} prefix={<ThunderboltOutlined className="text-amber-500" />} />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card loading={loading} className="rounded-2xl shadow-sm hover:shadow-md transition-shadow">
            <Statistic title={messages.dashboard.taxAlerts} value={data?.kpis.taxAlerts ?? 0} prefix={<WarningOutlined className="text-rose-500" />} />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card loading={loading} className="rounded-2xl shadow-sm hover:shadow-md transition-shadow">
            <Statistic title={messages.dashboard.openPeriods} value={data?.kpis.openPeriods ?? 0} prefix={<CheckCircleOutlined className="text-emerald-600" />} />
          </Card>
        </Col>
      </Row>

      <div>
        <Typography.Title level={5} className="mb-3">
          Enterprise Module Workspaces (WSYS Parity)
        </Typography.Title>
        <Row gutter={[14, 14]}>
          {WSYS_MODULE_DIRECTORY.map((mod) => (
            <Col xs={24} sm={12} lg={6} key={mod.key}>
              <Card
                size="small"
                className="h-full rounded-2xl border border-slate-200/80 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-600 transition-all shadow-sm hover:shadow-md"
              >
                <div className="flex items-start gap-3 mb-2">
                  <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-base ${mod.color}`}>
                    {mod.icon}
                  </span>
                  <div className="min-w-0">
                    <Typography.Text strong className="block text-sm truncate">
                      {mod.title}
                    </Typography.Text>
                    <Typography.Text type="secondary" className="text-xs line-clamp-2">
                      {mod.desc}
                    </Typography.Text>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  <Button type="link" size="small" style={{ padding: 0 }} onClick={() => router.push(mod.path)}>
                    Open List
                  </Button>
                  <Button size="small" icon={<PlusOutlined />} onClick={() => router.push(mod.newPath)}>
                    New
                  </Button>
                </div>
              </Card>
            </Col>
          ))}
        </Row>
      </div>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}>
          <Card
            title="Pending Release Approvals (RLS)"
            extra={<Button type="link" size="small" onClick={() => router.push('/approvals/inbox')}>Open Inbox</Button>}
            className="rounded-2xl shadow-sm"
          >
            <Table
              size="small"
              rowKey="id"
              pagination={false}
              loading={loading}
              dataSource={data?.pendingApprovals ?? []}
              columns={[
                { title: 'Coy', dataIndex: 'companyCode', width: 70 },
                { title: 'Type', dataIndex: 'docType', width: 80, render: (v) => <Tag>{v}</Tag> },
                { title: 'Doc No', dataIndex: 'docNo', className: 'font-mono' },
                { title: 'Lvl', dataIndex: 'currentLevel', width: 60, align: 'center' },
              ]}
            />
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card
            title="Background Jobs (Background_Jobs)"
            extra={<Button type="link" size="small" onClick={() => router.push('/accounting/pnc')}>Open PNC</Button>}
            className="rounded-2xl shadow-sm"
          >
            <Table
              size="small"
              rowKey="id"
              pagination={false}
              loading={loading}
              dataSource={data?.recentJobs ?? []}
              columns={[
                { title: 'Coy', dataIndex: 'companyCode', width: 70 },
                { title: 'Job', dataIndex: 'label' },
                { title: 'Progress', dataIndex: 'progress', width: 130, render: (p: number) => <Progress percent={p} size="small" /> },
                { title: 'State', dataIndex: 'state', width: 95, render: (s: string) => <Tag color="green">{s}</Tag> },
              ]}
            />
          </Card>
        </Col>
      </Row>
    </div>
  );
}
