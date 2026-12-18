'use client';

import React, { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { App, Button, Card, Col, Form, Input, InputNumber, Row, Select, Space, Typography } from 'antd';
import { SaveOutlined } from '@ant-design/icons';
import { FormPageShell } from '@/features/shell/PageShell';
import { useUi } from '@/features/shell/UiProviders';

export default function NewMasterDataPage() {
  const params = useParams<{ entity: string }>();
  const router = useRouter();
  const { activeCompany } = useUi();
  const { message } = App.useApp();
  const [submitting, setSubmitting] = useState(false);

  const entity = params.entity || 'vendors';

  const onFinish = async (values: Record<string, unknown>) => {
    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/master-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity, companyCode: activeCompany, data: values }),
      });
      const json = await res.json();
      if (res.ok) {
        message.success('Master record saved');
        router.push(`/master-data/${entity}`);
      } else {
        message.error(json.error?.message || 'Save failed');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FormPageShell
      backHref={`/master-data/${entity}`}
      moduleName="Master Data"
      tcode="MD / NEW"
      title={`New ${entity.toUpperCase()} Record`}
      subtitle="Dedicated full-page entry form replacing legacy popup modals"
      companyCode={activeCompany}
      sidebar={
        <Card size="small" className="rounded-2xl" title="Master Data Controls">
          <Typography.Paragraph className="text-xs mb-2">
            Scoped automatically to active company <strong>{activeCompany}</strong>.
          </Typography.Paragraph>
          <Typography.Paragraph className="text-xs mb-0">
            Admin users bypass all module/dimension guards. All payloads are validated via Zod on client and server.
          </Typography.Paragraph>
        </Card>
      }
    >
      <Form layout="vertical" onFinish={onFinish} initialValues={{ partnerType: 'BOTH', taxFacility: 'NONE', rateType: 'D', fromCurrency: 'USD', rate: 16250 }}>
        <Row gutter={16}>
          {entity !== 'currency' && (
            <>
              <Col xs={24} md={12}>
                <Form.Item name="code" label="Code" rules={[{ required: true }]}>
                  <Input size="large" className="font-mono" placeholder="e.g. V-0002 / MAT-001" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="name" label="Name / Description" rules={[{ required: true }]}>
                  <Input size="large" placeholder="Official name" />
                </Form.Item>
              </Col>
            </>
          )}

          {entity === 'vendors' && (
            <>
              <Col xs={24} md={12}>
                <Form.Item name="partnerType" label="Partner Type">
                  <Select size="large" options={['VENDOR', 'CUSTOMER', 'BOTH'].map((x) => ({ value: x, label: x }))} />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="npwp" label="NPWP / NIK (15 or 16 digits)">
                  <Input size="large" className="font-mono" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="nitku" label="NITKU (22 digits)">
                  <Input size="large" className="font-mono" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="taxFacility" label="Tax Facility (SKB / SK / DGT)">
                  <Select size="large" options={['NONE', 'SKB', 'SK', 'DGT'].map((x) => ({ value: x, label: x }))} />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="bankName" label="Bank Name"><Input size="large" /></Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="bankAccount" label="Bank Account"><Input size="large" className="font-mono" /></Form.Item>
              </Col>
            </>
          )}

          {entity === 'materials' && (
            <>
              <Col xs={24} md={8}>
                <Form.Item name="materialType" label="Material Type" initialValue="TRADE">
                  <Select size="large" options={['TRADE', 'NON_TRADE', 'SERVICE'].map((x) => ({ value: x, label: x }))} />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="baseUnit" label="Base UoM" initialValue="MT"><Input size="large" /></Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="limitPrice" label="Limit Price (IDR)" initialValue={0}><InputNumber size="large" className="w-full" /></Form.Item>
              </Col>
            </>
          )}

          {entity === 'currency' && (
            <>
              <Col xs={24} md={8}>
                <Form.Item name="fromCurrency" label="From Currency"><Input size="large" className="font-mono" /></Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="rateType" label="Rate Type">
                  <Select
                    size="large"
                    options={[
                      { value: 'D', label: 'Daily (D)' },
                      { value: 'A', label: 'Average (A)' },
                      { value: 'K', label: 'KMK Tax (K)' },
                      { value: 'C', label: 'Closing (C)' },
                    ]}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="rate" label="Exchange Rate to IDR" rules={[{ required: true }]}>
                  <InputNumber size="large" className="w-full" />
                </Form.Item>
              </Col>
            </>
          )}
        </Row>

        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <Space>
            <Button onClick={() => router.push(`/master-data/${entity}`)}>Cancel</Button>
            <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={submitting}>
              Save Record
            </Button>
          </Space>
        </div>
      </Form>
    </FormPageShell>
  );
}
