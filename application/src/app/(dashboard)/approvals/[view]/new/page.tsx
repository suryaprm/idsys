'use client';

import React, { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { App, Button, Card, Col, Form, Input, Row, Select, Space, Typography } from 'antd';
import { SendOutlined } from '@ant-design/icons';
import { FormPageShell } from '@/features/shell/PageShell';
import { useUi } from '@/features/shell/UiProviders';

export default function NewApprovalPage() {
  const params = useParams<{ view: string }>();
  const router = useRouter();
  const { activeCompany } = useUi();
  const { message } = App.useApp();
  const [submitting, setSubmitting] = useState(false);
  const view = params.view || 'inbox';

  const onFinish = async (values: Record<string, unknown>) => {
    setSubmitting(true);
    try {
      const payload =
        view === 'matrix'
          ? {
              action: 'CREATE_MATRIX',
              companyCode: activeCompany,
              docType: values.docType,
              approvalType: values.approvalType,
              levelsJson: [{ levelNo: 1, minUsdAmount: Number(values.minUsdAmount || 0), approverUserIds: ['ADMIN'] }],
            }
          : {
              action: 'SUBMIT',
              companyCode: activeCompany,
              docId: `doc_${Date.now()}`,
              ...values,
            };

      const res = await fetch('/api/v1/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (res.ok) {
        message.success(view === 'matrix' ? 'Release matrix created' : 'Document submitted to Release workflow');
        router.push(`/approvals/${view}`);
      } else {
        message.error(json.error?.message || 'Submission failed');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FormPageShell
      backHref={`/approvals/${view}`}
      moduleName="Approvals"
      tcode={view === 'matrix' ? 'MD39 / NEW' : 'RLS / NEW'}
      title={view === 'matrix' ? 'Create Release Matrix Rule' : 'Submit Document for Approval'}
      subtitle="Full-page workflow submission with automatic USD FX threshold conversion"
      companyCode={activeCompany}
      sidebar={
        <Card size="small" className="rounded-2xl" title="Workflow Routing">
          <Typography.Paragraph className="text-xs mb-0">
            Revising an existing document automatically deactivates prior approval revisions (`Active = I`) and increments revision number.
          </Typography.Paragraph>
        </Card>
      }
    >
      <Form layout="vertical" onFinish={onFinish} initialValues={{ docType: 'PO', approvalType: 'HIERARCHY', amountLocal: '162500000', minUsdAmount: 0 }}>
        <Row gutter={16}>
          <Col xs={24} md={12}>
            <Form.Item name="docType" label="Document Type" rules={[{ required: true }]}>
              <Select size="large" options={['CO', 'PO', 'POS', 'SPO', 'SO', 'DO', 'STO', 'AFCE', 'PR', 'PRJ', 'RSV', 'SSO', 'SHP', 'AGENCY'].map((v) => ({ value: v, label: v }))} />
            </Form.Item>
          </Col>
          {view === 'matrix' ? (
            <>
              <Col xs={24} md={12}>
                <Form.Item name="approvalType" label="Approval Mode">
                  <Select size="large" options={['HIERARCHY', 'AND', 'OR'].map((v) => ({ value: v, label: v }))} />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="minUsdAmount" label="Level 1 Min Threshold (USD)">
                  <Input size="large" className="font-mono" />
                </Form.Item>
              </Col>
            </>
          ) : (
            <>
              <Col xs={24} md={12}>
                <Form.Item name="docNo" label="Document Number" rules={[{ required: true }]}>
                  <Input size="large" className="font-mono" placeholder={`PO/${activeCompany}/2612/00001`} />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="amountLocal" label="Total Amount (IDR)" rules={[{ required: true }]}>
                  <Input size="large" className="font-mono" />
                </Form.Item>
              </Col>
              <Col xs={24}>
                <Form.Item name="summaryText" label="Approval Summary" rules={[{ required: true }]}>
                  <Input.TextArea rows={4} placeholder="Describe business justification and cost impact..." />
                </Form.Item>
              </Col>
            </>
          )}
        </Row>
        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <Space>
            <Button onClick={() => router.push(`/approvals/${view}`)}>Cancel</Button>
            <Button type="primary" htmlType="submit" icon={<SendOutlined />} loading={submitting}>
              {view === 'matrix' ? 'Save Matrix' : 'Submit to Workflow'}
            </Button>
          </Space>
        </div>
      </Form>
    </FormPageShell>
  );
}
