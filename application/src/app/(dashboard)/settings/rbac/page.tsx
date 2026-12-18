'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, Checkbox, Select, Table, Tabs, Tag, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { ModulePageHeader } from '@/features/shell/PageShell';
import { RowActionBar } from '@/features/shell/RowActionBar';

interface RbacData {
  users: Array<{
    id: string;
    username: string;
    fullName: string;
    email: string | null;
    isAdmin: boolean;
    isSpv: boolean;
    isActive: boolean;
    groupAssignments: Array<{ companyCode: string; group: { code: string } }>;
  }>;
  groups: Array<{
    id: string;
    code: string;
    name: string;
    groupTCodes: Array<{
      tcodeId: string;
      canView: boolean;
      canAdd: boolean;
      canEdit: boolean;
      canDelete: boolean;
      canPrint: boolean;
    }>;
  }>;
  tcodes: Array<{ id: string; tcodeName: string; module: string; titleEn: string }>;
  roles: Array<{ id: string; code: string; name: string; settings: Array<{ targetType: string; targetId: string }> }>;
  customRoles: Array<{
    id: string;
    companyCode: string;
    dimensionType: string;
    dimensionValue: string;
    targetType: string;
    tcode: { tcodeName: string };
  }>;
}

export default function RbacSettingsPage() {
  const router = useRouter();
  const [data, setData] = useState<RbacData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/settings/rbac');
      const json = await res.json();
      if (json.status === 'SUCCESS') {
        setData(json.data);
        if (!selectedGroupId && json.data.groups[0]) {
          setSelectedGroupId(json.data.groups[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [selectedGroupId]);

  useEffect(() => {
    load();
  }, [load]);

  const activeGroup = data?.groups.find((g) => g.id === selectedGroupId) ?? data?.groups[0];

  return (
    <div className="space-y-5">
      <ModulePageHeader
        tcode="MD15 / SET00"
        moduleName="Settings"
        title="4-Layer RBAC Security Console"
        subtitle="Layer 1: IsAdmin (Bypass All) / IsSPV · Layer 2: Group-Coy-TCode V/A/E/D/P · Layer 3: Named Roles · Layer 4: Custome_Role"
        isAdmin
        actions={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => router.push('/settings/rbac/new')}>
            New User
          </Button>
        }
      />

      <Card className="rounded-2xl shadow-sm">
        <Tabs
          items={[
            {
              key: 'users',
              label: `1. Users (${data?.users.length ?? 0})`,
              children: (
                <Table
                  size="small"
                  rowKey="id"
                  loading={loading}
                  dataSource={data?.users ?? []}
                  columns={[
                    { title: 'Username', dataIndex: 'username', className: 'font-mono font-semibold' },
                    { title: 'Full Name', dataIndex: 'fullName' },
                    {
                      title: 'Access Level',
                      render: (_, r) => (
                        <div className="flex gap-1">
                          {r.isAdmin && <Tag color="blue">IsAdmin (Bypass All)</Tag>}
                          {r.isSpv && <Tag color="purple">IsSPV</Tag>}
                          <Tag color={r.isActive ? 'green' : 'default'}>{r.isActive ? 'Active' : 'Locked'}</Tag>
                        </div>
                      ),
                    },
                    {
                      title: 'Companies & Groups',
                      render: (_, r) =>
                        r.groupAssignments.map((ga, idx) => (
                          <Tag key={idx} className="font-mono">
                            {ga.companyCode}:{ga.group.code}
                          </Tag>
                        )),
                    },
                    {
                      title: 'Actions',
                      fixed: 'right' as const,
                      width: 135,
                      render: (_, r) => (
                        <RowActionBar module="settings" sub="rbac" recordId={String(r.id)} actions={['view', 'edit', 'del']} />
                      ),
                    },
                  ]}
                />
              ),
            },
            {
              key: 'matrix',
              label: `2. Group × T-Code CRUD Matrix (${data?.tcodes.length ?? 0})`,
              children: (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <Typography.Text strong>Target Group:</Typography.Text>
                    <Select
                      style={{ width: 280 }}
                      value={activeGroup?.id}
                      onChange={setSelectedGroupId}
                      options={(data?.groups ?? []).map((g) => ({ value: g.id, label: `${g.code} — ${g.name}` }))}
                    />
                  </div>
                  <Table
                    size="small"
                    rowKey="id"
                    loading={loading}
                    pagination={{ pageSize: 15 }}
                    dataSource={data?.tcodes ?? []}
                    columns={[
                      { title: 'T-Code', dataIndex: 'tcodeName', width: 100, className: 'font-mono' },
                      { title: 'Parent', dataIndex: 'module', width: 110, className: 'font-mono text-xs' },
                      { title: 'Description', dataIndex: 'titleEn' },
                      ...(['canView', 'canAdd', 'canEdit', 'canDelete', 'canPrint'] as const).map((flag) => ({
                        title: flag.replace('can', '')[0],
                        width: 60,
                        align: 'center' as const,
                        render: (_: unknown, tc: { id: string }) => {
                          const perm = activeGroup?.groupTCodes.find((x) => x.tcodeId === tc.id);
                          return <Checkbox checked={Boolean(perm?.[flag])} disabled />;
                        },
                      })),
                    ]}
                  />
                </div>
              ),
            },
            {
              key: 'roles',
              label: `3. Named Feature Roles (${data?.roles.length ?? 0})`,
              children: (
                <Table
                  size="small"
                  rowKey="id"
                  loading={loading}
                  dataSource={data?.roles ?? []}
                  columns={[
                    { title: 'Role Code', dataIndex: 'code', className: 'font-mono font-semibold', width: 220 },
                    { title: 'Role Name', dataIndex: 'name' },
                    { title: 'Assignments', render: (_, r) => <Tag color="geekblue">{r.settings.length} assigned</Tag> },
                  ]}
                />
              ),
            },
            {
              key: 'custom',
              label: `4. Custome_Role Dimensions (${data?.customRoles.length ?? 0})`,
              children: (
                <Table
                  size="small"
                  rowKey="id"
                  loading={loading}
                  dataSource={data?.customRoles ?? []}
                  columns={[
                    { title: 'Coy', dataIndex: 'companyCode', width: 80 },
                    { title: 'T-Code', render: (_, r) => <Tag className="font-mono">{r.tcode.tcodeName}</Tag> },
                    { title: 'RoleCode', dataIndex: 'dimensionType' },
                    { title: 'Block Value', dataIndex: 'dimensionValue', className: 'font-mono' },
                  ]}
                />
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
