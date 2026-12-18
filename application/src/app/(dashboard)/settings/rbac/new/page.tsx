'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, App, Button, Card, Col, Form, Input, Row, Select, Space, Switch, Typography } from 'antd';
import { SaveOutlined } from '@ant-design/icons';
import { FormPageShell } from '@/features/shell/PageShell';
import { useUi } from '@/features/shell/UiProviders';

export default function NewRbacUserPage() {
  const router = useRouter();
  const { activeCompany } = useUi();
  const { message } = App.useApp();
  const [submitting, setSubmitting] = useState(false);

  const onFinish = async (values: Record<string, unknown>) => {
    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/settings/rbac', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CREATE_USER', ...values }),
      });
      const json = await res.json();
      if (res.ok) {
        message.success(`User ${values.username} saved`);
        router.push('/settings/rbac');
      } else {
        message.error(json.error?.message || 'Unable to save user');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FormPageShell
      backHref="/settings/rbac"
      moduleName="RBAC Security"
      tcode="MD15 / NEW"
      title="Create RBAC User"
      subtitle="Full-page user provisioning with bcrypt password hashing and 4-layer company/group assignment"
      companyCode={activeCompany}
      sidebar={
        <Card size="small" className="rounded-2xl" title="RBAC Policy Summary">
          <Typography.Paragraph className="text-xs mb-2">
            <strong>IsAdmin</strong> bypasses all modules, TCodes, companies, named roles, and dimension blocks.
          </Typography.Paragraph>
          <Typography.Paragraph className="text-xs mb-0">
            <strong>IsSPV</strong> can manage non-admin accounts within shared authorized companies.
          </Typography.Paragraph>
        </Card>
      }
    >
      <Form layout="vertical" onFinish={onFinish} initialValues={{ companyCodes: [activeCompany] }}>
        <Row gutter={16}>
          <Col xs={24} md={12}>
            <Form.Item name="username" label="Username" rules={[{ required: true, min: 3 }]}>
              <Input size="large" placeholder="e.g. finance.staff" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item name="fullName" label="Full Name" rules={[{ required: true }]}>
              <Input size="large" placeholder="Full legal name" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item name="email" label="Corporate Email">
              <Input size="large" type="email" placeholder="user@wilmar.co.id" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item name="password" label="Password (min 8 chars)" rules={[{ required: true, min: 8 }]}>
              <Input.Password size="large" />
            </Form.Item>
          </Col>
          <Col xs={24}>
            <Form.Item name="companyCodes" label="Authorized Companies">
              <Select mode="multiple" size="large" options={['USJ', 'USDA', 'SJA', 'GNP'].map((c) => ({ value: c, label: c }))} />
            </Form.Item>
          </Col>
        </Row>

        <div className="flex flex-wrap gap-8 py-2">
          <Form.Item name="isSpv" label="Supervisor (IsSPV)" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item name="isAdmin" label="Superuser Admin (Bypass All Modules & Actions)" valuePropName="checked">
            <Switch />
          </Form.Item>
        </div>

        <Alert
          type="info"
          showIcon
          className="mb-5 rounded-xl"
          message="Passwords are hashed with bcrypt (cost >= 12) and never logged."
        />

        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <Space>
            <Button onClick={() => router.push('/settings/rbac')}>Cancel</Button>
            <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={submitting}>
              Create User
            </Button>
          </Space>
        </div>
      </Form>
    </FormPageShell>
  );
}
