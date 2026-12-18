'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Button, Card, Form, Input, Segmented, Typography } from 'antd';
import { LockOutlined, MoonOutlined, SunOutlined, UserOutlined } from '@ant-design/icons';
import { useUi } from '@/features/shell/UiProviders';

export default function LoginPage() {
  const router = useRouter();
  const { themeMode, toggleTheme, locale, setLocale, messages } = useUi();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const onFinish = async (values: { username: string; password: string }) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error?.message || 'Authentication failed');
        return;
      }
      router.replace(json.data?.redirectTo || '/dashboard');
      router.refresh();
    } catch {
      setErrorMsg('Network error while connecting to IDSYS authentication service');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-gradient-to-br from-slate-50 via-blue-50/40 to-slate-100 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 transition-colors">
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white font-bold text-sm shadow-sm">
              ID
            </span>
            <div>
              <Typography.Text strong className="block text-base leading-tight">
                {messages.app.title}
              </Typography.Text>
              <Typography.Text type="secondary" className="text-xs">
                SQL Server (IDSYS_USJ_QA) · 4-Layer RBAC · 100% Menu Parity
              </Typography.Text>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Segmented
              size="small"
              value={locale}
              options={[
                { label: 'EN', value: 'en' },
                { label: 'ID', value: 'id' },
              ]}
              onChange={(v) => setLocale(v as 'en' | 'id')}
            />
            <Button
              size="small"
              icon={themeMode === 'dark' ? <SunOutlined /> : <MoonOutlined />}
              onClick={toggleTheme}
              aria-label="Toggle color theme"
            />
          </div>
        </div>

        <Card className="shadow-lg border border-slate-200/80 dark:border-slate-800 rounded-2xl">
          <div className="mb-6">
            <Typography.Title level={3} style={{ marginBottom: 4 }}>
              {messages.login.heading}
            </Typography.Title>
            <Typography.Text type="secondary">{messages.login.subheading}</Typography.Text>
          </div>

          {errorMsg && (
            <Alert type="error" message={errorMsg} showIcon className="mb-4" role="alert" />
          )}

          <Form layout="vertical" onFinish={onFinish} requiredMark={false}>
            <Form.Item
              name="username"
              label={messages.login.username}
              rules={[{ required: true, message: 'Username is required' }]}
            >
              <Input
                prefix={<UserOutlined />}
                size="large"
                placeholder="admin"
                autoComplete="username"
              />
            </Form.Item>
            <Form.Item
              name="password"
              label={messages.login.password}
              rules={[{ required: true, message: 'Password is required' }]}
            >
              <Input.Password
                prefix={<LockOutlined />}
                size="large"
                placeholder="••••••••"
                autoComplete="current-password"
              />
            </Form.Item>
            <Button type="primary" htmlType="submit" size="large" block loading={loading}>
              {loading ? messages.login.signingIn : messages.login.submit}
            </Button>
          </Form>
        </Card>
      </div>
    </div>
  );
}
