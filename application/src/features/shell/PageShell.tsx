'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Breadcrumb, Button, Card, Space, Tag, Typography } from 'antd';
import { ArrowLeftOutlined, SafetyCertificateOutlined } from '@ant-design/icons';

export interface ModulePageHeaderProps {
  tcode?: string;
  moduleName: string;
  title: string;
  subtitle?: string;
  companyCode?: string;
  isAdmin?: boolean;
  actions?: React.ReactNode;
}

export function ModulePageHeader({
  tcode,
  moduleName,
  title,
  subtitle,
  companyCode,
  isAdmin,
  actions,
}: ModulePageHeaderProps) {
  const router = useRouter();
  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <Breadcrumb
          items={[
            { title: <a onClick={() => router.push('/dashboard')}>Dashboard</a> },
            { title: moduleName },
            { title: title },
          ]}
        />
        <Space size={6} wrap>
          {companyCode && (
            <Tag color="default" className="font-mono m-0">
              COY: {companyCode}
            </Tag>
          )}
          {tcode && (
            <Tag color="geekblue" className="font-mono font-semibold m-0">
              {tcode}
            </Tag>
          )}
          {isAdmin && (
            <Tag color="blue" icon={<SafetyCertificateOutlined />} className="m-0">
              Admin Full Access
            </Tag>
          )}
        </Space>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Typography.Title level={3} style={{ margin: 0, letterSpacing: '-0.02em' }}>
            {title}
          </Typography.Title>
          {subtitle && (
            <Typography.Text type="secondary" className="text-xs sm:text-sm block mt-0.5">
              {subtitle}
            </Typography.Text>
          )}
        </div>
        {actions && <Space wrap>{actions}</Space>}
      </div>
    </div>
  );
}

export interface FormPageShellProps {
  backHref: string;
  backLabel?: string;
  moduleName: string;
  tcode?: string;
  title: string;
  subtitle?: string;
  companyCode?: string;
  sidebar?: React.ReactNode;
  children: React.ReactNode;
}

export function FormPageShell({
  backHref,
  backLabel = 'Back to List',
  moduleName,
  tcode,
  title,
  subtitle,
  companyCode,
  sidebar,
  children,
}: FormPageShellProps) {
  const router = useRouter();
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-3">
            <Button
              size="small"
              icon={<ArrowLeftOutlined />}
              onClick={() => router.push(backHref)}
            >
              {backLabel}
            </Button>
            <Breadcrumb
              items={[
                { title: <a onClick={() => router.push('/dashboard')}>Dashboard</a> },
                { title: <a onClick={() => router.push(backHref)}>{moduleName}</a> },
                { title: title },
              ]}
            />
          </div>
          <Space size={6}>
            {companyCode && <Tag className="font-mono m-0">COY: {companyCode}</Tag>}
            {tcode && <Tag color="geekblue" className="font-mono font-semibold m-0">{tcode}</Tag>}
          </Space>
        </div>
        <Typography.Title level={3} style={{ margin: 0, letterSpacing: '-0.02em' }}>
          {title}
        </Typography.Title>
        {subtitle && (
          <Typography.Text type="secondary" className="text-xs sm:text-sm block mt-0.5">
            {subtitle}
          </Typography.Text>
        )}
      </div>

      <div className={sidebar ? 'grid grid-cols-1 xl:grid-cols-3 gap-5 items-start' : ''}>
        <Card className={`rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-800 ${sidebar ? 'xl:col-span-2' : ''}`}>
          {children}
        </Card>
        {sidebar && <div className="space-y-4 xl:sticky xl:top-20">{sidebar}</div>}
      </div>
    </div>
  );
}
