'use client';

import React, { useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { App, Button, Card, Col, Form, Input, InputNumber, Row, Select, Space, Statistic, Switch } from 'antd';
import { SaveOutlined } from '@ant-design/icons';
import Decimal from 'decimal.js';
import { FormPageShell } from '@/features/shell/PageShell';
import { useUi } from '@/features/shell/UiProviders';

export default function NewTaxEntryPage() {
  const params = useParams<{ view: string }>();
  const router = useRouter();
  const { activeCompany } = useUi();
  const { message } = App.useApp();
  const view = params.view || 'vat';

  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const taxBaseWatch = Form.useWatch('taxBaseIdr', form) ?? 120_000_000;
  const dpWatch = Form.useWatch('dpDeductionIdr', form) ?? 0;
  const unimposedWatch = Form.useWatch('isUnimposedVat', form) ?? false;

  const pmkPreview = useMemo(() => {
    const net = Decimal.max(0, new Decimal(taxBaseWatch || 0).minus(new Decimal(dpWatch || 0)));
    if (unimposedWatch) return { net: net.toFixed(0), other: '0', vat: '0' };
    const other = net.times(11).dividedBy(12).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
    const vat = other.times(12).dividedBy(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
    return { net: net.toFixed(0), other: other.toFixed(0), vat: vat.toFixed(0) };
  }, [taxBaseWatch, dpWatch, unimposedWatch]);

  const onFinish = async (values: Record<string, unknown>) => {
    setSubmitting(true);
    try {
      const action = view === 'wht' ? 'CREATE_WHT' : 'CREATE_VAT';
      const res = await fetch('/api/v1/tax', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, companyCode: activeCompany, ...values }),
      });
      const json = await res.json();
      if (res.ok) {
        message.success(view === 'wht' ? 'Bupot WHT saved' : 'VAT Faktur Pajak saved');
        router.push(`/tax/${view}`);
      } else {
        message.error(json.error?.message || 'Tax validation failed');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FormPageShell
      backHref={`/tax/${view}`}
      moduleName="Tax & Coretax"
      tcode={view === 'wht' ? 'ACC16 / NEW' : 'ACC15 / NEW'}
      title={view === 'wht' ? 'Create Withholding Tax (PPh / Bupot)' : 'Create VAT Faktur Pajak (PMK 131/2024)'}
      subtitle="Full-page statutory Indonesian tax form with real-time DPP Nilai Lain calculation"
      companyCode={activeCompany}
      sidebar={
        view === 'vat' ? (
          <Card size="small" className="rounded-2xl shadow-sm" title="Live PMK 131/2024 Calculation">
            <div className="space-y-3">
              <Statistic title="Net Tax Base (DPP)" value={Number(pmkPreview.net).toLocaleString()} suffix="IDR" valueStyle={{ fontFamily: 'monospace', fontSize: 16 }} />
              <Statistic title="DPP Nilai Lain (11/12)" value={Number(pmkPreview.other).toLocaleString()} suffix="IDR" valueStyle={{ fontFamily: 'monospace', fontSize: 16 }} />
              <Statistic title="PPN / VAT (12% × 11/12)" value={Number(pmkPreview.vat).toLocaleString()} suffix="IDR" valueStyle={{ fontFamily: 'monospace', fontSize: 18, color: '#2563eb' }} />
            </div>
          </Card>
        ) : undefined
      }
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={onFinish}
        initialValues={{
          direction: 'PK',
          trxCode: '04',
          fakturNumber: '040.001-26.00000781',
          taxDate: '2026-12-18',
          vendorCode: 'V-0001',
          buyerNpwp: '0987654321098765',
          buyerNitku: '0987654321098765000000',
          vendorNpwp: '0987654321098765',
          taxBaseIdr: 120000000,
          dpDeductionIdr: 0,
          isUnimposedVat: false,
          taxObjectCode: '24-102-01',
          grossForeign: 100000000,
          kmkRate: 1,
          facilityType: 'NONE',
        }}
      >
        <Row gutter={16}>
          {view === 'wht' ? (
            <>
              <Col xs={24} md={12}>
                <Form.Item name="taxObjectCode" label="Tax Object Code">
                  <Select size="large" options={['24-102-01', '24-104-01', '21-100-01', '28-403-02', '28-410-01', '27-100-01'].map((c) => ({ value: c, label: c }))} />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="facilityType" label="Tax Facility (SKB / SK / DGT)">
                  <Select size="large" options={['NONE', 'SKB', 'SK', 'DGT'].map((x) => ({ value: x, label: x }))} />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}><Form.Item name="vendorCode" label="Vendor Code" rules={[{ required: true }]}><Input size="large" className="font-mono" /></Form.Item></Col>
              <Col xs={24} md={12}><Form.Item name="vendorNpwp" label="Vendor NPWP (16 digits)" rules={[{ required: true }]}><Input size="large" className="font-mono" /></Form.Item></Col>
              <Col xs={24} md={8}><Form.Item name="grossForeign" label="Gross Amount"><InputNumber size="large" className="w-full font-mono" /></Form.Item></Col>
              <Col xs={24} md={8}><Form.Item name="kmkRate" label="KMK Tax Rate"><InputNumber size="large" className="w-full font-mono" /></Form.Item></Col>
              <Col xs={24} md={8}><Form.Item name="taxDate" label="Tax Date"><Input size="large" className="font-mono" /></Form.Item></Col>
            </>
          ) : (
            <>
              <Col xs={24} md={8}>
                <Form.Item name="direction" label="VAT Direction">
                  <Select size="large" options={[{ value: 'PK', label: 'VAT Out (PK)' }, { value: 'PM', label: 'VAT In (PM)' }]} />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="trxCode" label="Transaction Code (01–09)">
                  <Select size="large" options={['01', '02', '03', '04', '05', '06', '07', '08', '09'].map((x) => ({ value: x, label: x }))} />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}><Form.Item name="taxDate" label="Tax Date"><Input size="large" className="font-mono" /></Form.Item></Col>
              <Col xs={24} md={12}><Form.Item name="fakturNumber" label="Faktur Pajak Number" rules={[{ required: true }]}><Input size="large" className="font-mono" /></Form.Item></Col>
              <Col xs={24} md={12}><Form.Item name="vendorCode" label="Counterparty Code" rules={[{ required: true }]}><Input size="large" className="font-mono" /></Form.Item></Col>
              <Col xs={24} md={12}><Form.Item name="buyerNpwp" label="NPWP / NIK (16 digits post-cutoff)" rules={[{ required: true }]}><Input size="large" className="font-mono" /></Form.Item></Col>
              <Col xs={24} md={12}><Form.Item name="buyerNitku" label="NITKU (22 digits)"><Input size="large" className="font-mono" /></Form.Item></Col>
              <Col xs={24} md={8}><Form.Item name="taxBaseIdr" label="Tax Base / DPP (IDR)"><InputNumber size="large" className="w-full font-mono" /></Form.Item></Col>
              <Col xs={24} md={8}><Form.Item name="dpDeductionIdr" label="Down Payment Deduction (IDR)"><InputNumber size="large" className="w-full font-mono" /></Form.Item></Col>
              <Col xs={24} md={8}><Form.Item name="isUnimposedVat" label="Unimposed VAT (0%)" valuePropName="checked"><Switch /></Form.Item></Col>
            </>
          )}
        </Row>

        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <Space>
            <Button onClick={() => router.push(`/tax/${view}`)}>Cancel</Button>
            <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={submitting}>
              Save Tax Document
            </Button>
          </Space>
        </div>
      </Form>
    </FormPageShell>
  );
}
