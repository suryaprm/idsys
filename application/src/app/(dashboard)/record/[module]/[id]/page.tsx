'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Descriptions,
  Form,
  Input,
  Row,
  Segmented,
  Skeleton,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import {
  CheckCircleOutlined,
  CopyOutlined,
  DeleteOutlined,
  PrinterOutlined,
  RollbackOutlined,
  SaveOutlined,
} from '@ant-design/icons';
import { FormPageShell } from '@/features/shell/PageShell';
import { useUi } from '@/features/shell/UiProviders';

interface RecordPayload {
  table: string;
  keyCol: string;
  record: Record<string, unknown>;
  lines: Array<Record<string, unknown>>;
}

function getBackHref(mod: string, sub: string) {
  if (mod === 'settings' && sub === 'rbac') return '/settings/rbac';
  return `/${mod}/${sub}`;
}

function DedicatedRecordContent() {
  const params = useParams<{ module: string; id: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const { activeCompany } = useUi();
  const { message } = App.useApp();

  const mod = decodeURIComponent(params.module);
  const id = decodeURIComponent(params.id);
  const sub = search.get('sub') || 'index';
  const initialMode = search.get('mode') || 'view';

  const [mode, setMode] = useState(initialMode);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<RecordPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form] = Form.useForm();

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetch(
      `/api/v1/record?module=${encodeURIComponent(mod)}&sub=${encodeURIComponent(sub)}&id=${encodeURIComponent(id)}`
    )
      .then((r) => r.json())
      .then((json) => {
        if (json.status === 'SUCCESS') {
          setData(json.data);
          form.setFieldsValue(json.data.record);
        } else {
          setError(json.error?.message || 'Unable to load record');
        }
      })
      .catch(() => setError('Network error loading record'))
      .finally(() => setLoading(false));
  }, [mod, sub, id, form]);

  const backHref = getBackHref(mod, sub);
  const entries = data ? Object.entries(data.record) : [];

  const modeLabels: Record<string, string> = {
    view: 'Display',
    edit: 'Edit',
    copy: 'Copy as New',
    del: 'Delete',
    reverse: 'Reverse',
    flagdel: 'Flag Delete',
    unflagdel: 'UnFlag Delete',
    unexport: 'UnExport',
    confirm: 'Confirm',
    print: 'Print Preview',
    print_split: 'Print Split Preview',
    grliv: 'GR / LIV Information',
  };

  const handleActionSubmit = () => {
    message.info(
      `Action "${modeLabels[mode] || mode}" prepared for ${data?.table} (${id}). Live QA DB write protection active — confirm when ready to enable live write.`
    );
  };

  return (
    <FormPageShell
      backHref={backHref}
      moduleName={`${mod.toUpperCase()} / ${sub.toUpperCase()}`}
      tcode={`${(modeLabels[mode] || mode).toUpperCase()}`}
      title={`${modeLabels[mode] || mode}: ${id}`}
      subtitle={data ? `Live SQL Server Table: dbo.${data.table} (${data.keyCol} = ${id})` : 'Loading live SQL Server record...'}
      companyCode={activeCompany}
      sidebar={
        <Card size="small" className="rounded-2xl shadow-sm" title="Switch Mode">
          <div className="space-y-3">
            <Segmented
              block
              vertical
              value={['view', 'edit', 'copy', 'print'].includes(mode) ? mode : 'view'}
              onChange={(v) => setMode(String(v))}
              options={[
                { label: 'Display (View)', value: 'view' },
                { label: 'Edit Form', value: 'edit' },
                { label: 'Copy Record', value: 'copy' },
                { label: 'Print Preview', value: 'print' },
              ]}
            />
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
              <Button size="small" icon={<PrinterOutlined />} onClick={() => window.print()}>
                Print Page
              </Button>
              <Button size="small" danger icon={<RollbackOutlined />} onClick={() => setMode('reverse')}>
                Reverse
              </Button>
              <Button size="small" danger icon={<DeleteOutlined />} onClick={() => setMode('del')}>
                Delete
              </Button>
            </div>
          </div>
        </Card>
      }
    >
      {loading && <Skeleton active paragraph={{ rows: 8 }} />}
      {error && <Alert type="error" showIcon message={error} />}

      {!loading && data && (
        <div className="space-y-5">
          {['del', 'reverse', 'flagdel', 'unflagdel', 'unexport', 'confirm'].includes(mode) && (
            <Alert
              type={['del', 'reverse', 'flagdel'].includes(mode) ? 'warning' : 'info'}
              showIcon
              message={`Confirm ${modeLabels[mode] || mode} on dbo.${data.table} (${id})`}
              description="Review full record details below before confirming. No popup modal is used — all actions execute on this dedicated page."
              action={
                <Space>
                  <Button onClick={() => setMode('view')}>Cancel</Button>
                  <Button
                    type="primary"
                    danger={['del', 'reverse', 'flagdel'].includes(mode)}
                    icon={mode === 'confirm' ? <CheckCircleOutlined /> : mode === 'reverse' ? <RollbackOutlined /> : <DeleteOutlined />}
                    onClick={handleActionSubmit}
                  >
                    Confirm {modeLabels[mode] || mode}
                  </Button>
                </Space>
              }
            />
          )}

          {mode === 'grliv' && (
            <Alert
              type="info"
              showIcon
              message={`Document Chain & GR / LIV Information for ${id}`}
              description={`Showing live fields and linked reference columns from dbo.${data.table}.`}
            />
          )}

          {(mode === 'print' || mode === 'print_split') && (
            <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
              <div>
                <Typography.Text strong>
                  {mode === 'print_split' ? 'Split Lumpsum Print Layout' : 'Standard Document Print Layout'}
                </Typography.Text>
                <Typography.Text type="secondary" className="block text-xs">
                  Consolidated FastReport / Print view for dbo.{data.table} · Ref {id}
                </Typography.Text>
              </div>
              <Button type="primary" icon={<PrinterOutlined />} onClick={() => window.print()}>
                Print / Save PDF
              </Button>
            </div>
          )}

          {mode === 'edit' || mode === 'copy' ? (
            <Form form={form} layout="vertical" onFinish={handleActionSubmit}>
              <Row gutter={16}>
                {entries.map(([key, val]) => (
                  <Col xs={24} md={12} key={key}>
                    <Form.Item
                      name={key}
                      label={<span className="font-mono text-xs">{key}</span>}
                    >
                      <Input
                        disabled={mode === 'edit' && key.toLowerCase() === data.keyCol.toLowerCase()}
                        defaultValue={val === null || val === undefined ? '' : String(val)}
                        className="font-mono text-xs"
                      />
                    </Form.Item>
                  </Col>
                ))}
              </Row>
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <Button onClick={() => router.push(backHref)}>Cancel</Button>
                <Button
                  type="primary"
                  htmlType="submit"
                  icon={mode === 'copy' ? <CopyOutlined /> : <SaveOutlined />}
                >
                  {mode === 'copy' ? 'Create Copy' : 'Save Changes'}
                </Button>
              </div>
            </Form>
          ) : (
            <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }} className="rounded-xl overflow-hidden">
              {entries.map(([key, val]) => (
                <Descriptions.Item key={key} label={<span className="font-mono text-xs">{key}</span>}>
                  <span className="font-mono text-xs break-all">
                    {val === null || val === undefined || val === '' ? (
                      <Typography.Text type="secondary">-</Typography.Text>
                    ) : typeof val === 'boolean' ? (
                      <Tag color={val ? 'green' : 'default'}>{String(val)}</Tag>
                    ) : (
                      String(val)
                    )}
                  </span>
                </Descriptions.Item>
              ))}
            </Descriptions>
          )}

          {data.lines.length > 1 && (
            <div>
              <Typography.Title level={5}>
                Related Lines ({data.lines.length})
              </Typography.Title>
              <Table
                size="small"
                scroll={{ x: 'max-content' }}
                rowKey={(_, idx) => String(idx)}
                pagination={{ pageSize: 10 }}
                dataSource={data.lines}
                columns={Object.keys(data.lines[0])
                  .slice(0, 8)
                  .map((k) => ({
                    title: k,
                    dataIndex: k,
                    className: 'font-mono text-xs',
                    render: (v: unknown) => (v === null || v === undefined ? '-' : String(v)),
                  }))}
              />
            </div>
          )}
        </div>
      )}
    </FormPageShell>
  );
}

export default function DedicatedRecordPage() {
  return (
    <Suspense fallback={<Skeleton active paragraph={{ rows: 8 }} />}>
      <DedicatedRecordContent />
    </Suspense>
  );
}
