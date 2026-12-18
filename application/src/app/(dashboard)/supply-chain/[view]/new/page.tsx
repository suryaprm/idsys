'use client';

import React, { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { App, Button, Card, Col, Form, Input, InputNumber, Row, Select, Space, Typography } from 'antd';
import { SaveOutlined } from '@ant-design/icons';
import { FormPageShell } from '@/features/shell/PageShell';
import { useUi } from '@/features/shell/UiProviders';

export default function NewSupplyChainPage() {
  const params = useParams<{ view: string }>();
  const router = useRouter();
  const { activeCompany } = useUi();
  const { message } = App.useApp();
  const view = params.view || 'invoicing';
  const [submitting, setSubmitting] = useState(false);

  const onFinish = async (values: Record<string, unknown>) => {
    setSubmitting(true);
    try {
      const action =
        view === 'projects'
          ? 'CREATE_PROJECT'
          : view === 'inventory'
            ? 'POST_MATERIAL_DOC'
            : view === 'payments'
              ? 'CREATE_VOUCHER'
              : view === 'invoicing'
                ? 'POST_INVOICE'
                : 'CREATE_DOC';

      const res = await fetch('/api/v1/supply-chain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, companyCode: activeCompany, ...values }),
      });
      const json = await res.json();
      if (res.ok) {
        message.success('Supply chain transaction posted');
        router.push(`/supply-chain/${view}`);
      } else {
        message.error(json.error?.message || 'Operation failed');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FormPageShell
      backHref={`/supply-chain/${view}`}
      moduleName="Supply Chain (MT)"
      tcode={`MT / NEW`}
      title={`Create ${view.toUpperCase()} Transaction`}
      subtitle="Full-page commercial entry form with automated provisional GL, FreezeStock, and PMK 131/2024 tax hooks"
      companyCode={activeCompany}
      sidebar={
        <Card size="small" className="rounded-2xl shadow-sm" title="Transaction Guards">
          <Typography.Paragraph className="text-xs mb-2">
            Checks <strong>FreezeStock</strong>, <strong>ClosingModul</strong>, and <strong>Budget Tolerance</strong> atomically.
          </Typography.Paragraph>
          <Typography.Paragraph className="text-xs mb-0">
            Admin users bypass role/dimension restrictions across all MT sub-modules.
          </Typography.Paragraph>
        </Card>
      }
    >
      <Form
        layout="vertical"
        onFinish={onFinish}
        initialValues={{
          projectType: 'CAPEX',
          budget: 500000000,
          docCategory: view === 'sales' ? 'SO' : 'PO',
          vendorCode: 'V-0001',
          totalAmountDoc: 75000000,
          mvtCode: 'GRPO',
          materialCode: 'MAT-CPO-01',
          qty: 10,
          unitPrice: 14500000,
          invoiceType: 'PUR',
          sourceSystem: 'IDSYS',
          subtotalDoc: 120000000,
          voucherType: 'PV',
          bankTemplate: 'BCA_GIRO',
        }}
      >
        <Row gutter={16}>
          {view === 'projects' && (
            <>
              <Col xs={24} md={12}><Form.Item name="name" label="Project Name" rules={[{ required: true }]}><Input size="large" /></Form.Item></Col>
              <Col xs={24} md={6}><Form.Item name="projectType" label="Project Type"><Select size="large" options={['CAPEX', 'AFCE', 'SHIP_REPAIR'].map((x) => ({ value: x, label: x }))} /></Form.Item></Col>
              <Col xs={24} md={6}><Form.Item name="budget" label="Budget (IDR)"><InputNumber size="large" className="w-full font-mono" /></Form.Item></Col>
            </>
          )}
          {view === 'inventory' && (
            <>
              <Col xs={24} md={6}><Form.Item name="mvtCode" label="Movement Type (_MVT)"><Select size="large" options={['GRPO', 'GISO', 'TP', 'TRFIN', 'MIXIN', 'GIPRD', 'GRPRD'].map((x) => ({ value: x, label: x }))} /></Form.Item></Col>
              <Col xs={24} md={6}><Form.Item name="materialCode" label="Material Code"><Input size="large" className="font-mono" /></Form.Item></Col>
              <Col xs={24} md={6}><Form.Item name="qty" label="Quantity"><InputNumber size="large" className="w-full font-mono" /></Form.Item></Col>
              <Col xs={24} md={6}><Form.Item name="unitPrice" label="Unit Price (IDR)"><InputNumber size="large" className="w-full font-mono" /></Form.Item></Col>
            </>
          )}
          {view === 'invoicing' && (
            <>
              <Col xs={24} md={6}><Form.Item name="invoiceType" label="Invoice Type"><Select size="large" options={['PUR', 'SAL', 'DP', 'INVME'].map((x) => ({ value: x, label: x }))} /></Form.Item></Col>
              <Col xs={24} md={6}><Form.Item name="sourceSystem" label="Source System"><Select size="large" options={['IDSYS', 'BASSNET'].map((x) => ({ value: x, label: x }))} /></Form.Item></Col>
              <Col xs={24} md={6}><Form.Item name="vendorCode" label="Vendor / Customer"><Input size="large" className="font-mono" /></Form.Item></Col>
              <Col xs={24} md={6}><Form.Item name="subtotalDoc" label="Subtotal (IDR)"><InputNumber size="large" className="w-full font-mono" /></Form.Item></Col>
            </>
          )}
          {view === 'payments' && (
            <>
              <Col xs={24} md={6}><Form.Item name="voucherType" label="Voucher Type"><Select size="large" options={['PV', 'RV'].map((x) => ({ value: x, label: x }))} /></Form.Item></Col>
              <Col xs={24} md={6}><Form.Item name="vendorCode" label="Vendor"><Input size="large" className="font-mono" /></Form.Item></Col>
              <Col xs={24} md={6}><Form.Item name="totalAmountDoc" label="Amount (IDR)"><InputNumber size="large" className="w-full font-mono" /></Form.Item></Col>
              <Col xs={24} md={6}><Form.Item name="bankTemplate" label="PPV Bank Template"><Select size="large" options={['BCA_GIRO', 'BCA_CHEQUE', 'MANDIRI_GIRO', 'MANDIRI_RTGS', 'MANDIRI_MCM'].map((x) => ({ value: x, label: x }))} /></Form.Item></Col>
            </>
          )}
          {(view === 'procurement' || view === 'sales') && (
            <>
              <Col xs={24} md={8}>
                <Form.Item name="docCategory" label="Document Type">
                  <Select size="large" options={(view === 'sales' ? ['SO', 'SON', 'SSO', 'DO', 'DOP', 'DOMEMO'] : ['PR', 'PQ', 'CO', 'PO', 'POS', 'SPO', 'SES']).map((x) => ({ value: x, label: x }))} />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}><Form.Item name="vendorCode" label="Partner Code"><Input size="large" className="font-mono" /></Form.Item></Col>
              <Col xs={24} md={8}><Form.Item name="totalAmountDoc" label="Total Amount (IDR)"><InputNumber size="large" className="w-full font-mono" /></Form.Item></Col>
            </>
          )}
        </Row>

        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <Space>
            <Button onClick={() => router.push(`/supply-chain/${view}`)}>Cancel</Button>
            <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={submitting}>
              Post Transaction
            </Button>
          </Space>
        </div>
      </Form>
    </FormPageShell>
  );
}
