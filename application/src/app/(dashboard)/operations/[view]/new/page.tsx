'use client';

import React, { useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { App, Button, Card, Col, Form, Input, InputNumber, Row, Select, Space, Statistic } from 'antd';
import { SaveOutlined } from '@ant-design/icons';
import Decimal from 'decimal.js';
import { FormPageShell } from '@/features/shell/PageShell';
import { useUi } from '@/features/shell/UiProviders';

export default function NewOperationPage() {
  const params = useParams<{ view: string }>();
  const router = useRouter();
  const { activeCompany } = useUi();
  const { message } = App.useApp();
  const view = params.view || 'agency';
  const isCostingApi = ['assets', 'loans'].includes(view);

  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);

  const estCost = Form.useWatch('estimatedCost', form) ?? 800_000_000;
  const commPrice = Form.useWatch('commercialPrice', form) ?? 1_000_000_000;
  const principal = Form.useWatch('principal', form) ?? 1_000_000_000;
  const ratePct = Form.useWatch('annualRatePercent', form) ?? 8.5;

  const liveCalc = useMemo(() => {
    const cost = new Decimal(estCost || 0);
    const comm = new Decimal(commPrice || 0);
    const margin = comm.isZero() ? '0.00' : comm.minus(cost).dividedBy(comm).times(100).toFixed(2);
    const interest30 = new Decimal(principal || 0).times(new Decimal(ratePct || 0).dividedBy(100)).times(30).dividedBy(360);
    const wht15 = interest30.times('0.15');
    return {
      margin,
      interest30: interest30.toFixed(0),
      wht15: wht15.toFixed(0),
    };
  }, [estCost, commPrice, principal, ratePct]);

  const onFinish = async (values: Record<string, unknown>) => {
    setSubmitting(true);
    try {
      const endpoint = isCostingApi ? '/api/v1/costing' : '/api/v1/operations';
      let payload: Record<string, unknown> = { companyCode: activeCompany, ...values };

      if (view === 'assets') payload = { action: 'CREATE_ASSET', ...payload };
      else if (view === 'loans') payload = { action: 'CREATE_LOAN', ...payload };
      else if (view === 'agency') payload = { action: 'CREATE_AGENCY_EDP', ...payload };
      else if (view === 'chartering') payload = { action: 'CREATE_CHARTERING', ...payload };
      else if (view === 'ship-repair') {
        payload = {
          action: 'CREATE_SHIP_REPAIR',
          companyCode: activeCompany,
          vesselCode: values.vesselCode,
          dockType: values.dockType,
          wbsLines: [
            {
              workGroup: 'HULL',
              workItem: 'Hull Blasting & Coating',
              estimatedCost: values.estimatedCost,
              commercialPrice: values.commercialPrice,
            },
          ],
        };
      } else if (view === 'crew') payload = { action: 'CREATE_CREW', ...payload };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (res.ok) {
        message.success(`${view} record created`);
        router.push(`/operations/${view}`);
      } else {
        message.error(json.error?.message || 'Save failed');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FormPageShell
      backHref={`/operations/${view}`}
      moduleName="Operations"
      tcode="OPS / NEW"
      title={`Create ${view.toUpperCase()} Record`}
      subtitle="Full-page maritime & operations entry form (no modal popup)"
      companyCode={activeCompany}
      sidebar={
        view === 'ship-repair' ? (
          <Card size="small" className="rounded-2xl shadow-sm" title="Live Commercial Margin">
            <Statistic title="Gross Margin %" value={liveCalc.margin} suffix="%" valueStyle={{ fontFamily: 'monospace', color: '#059669' }} />
          </Card>
        ) : view === 'loans' ? (
          <Card size="small" className="rounded-2xl shadow-sm" title="30-Day Actual/360 Preview">
            <div className="space-y-3">
              <Statistic title="30d Interest" value={Number(liveCalc.interest30).toLocaleString()} suffix="IDR" valueStyle={{ fontFamily: 'monospace', fontSize: 16 }} />
              <Statistic title="PPh 23 WHT (15%)" value={Number(liveCalc.wht15).toLocaleString()} suffix="IDR" valueStyle={{ fontFamily: 'monospace', fontSize: 16 }} />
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
          vesselCode: 'MV-WILMAR-01',
          portCode: 'IDJKT',
          loa: 145.5,
          grt: 12500,
          callDurationDays: 3,
          mode: 'EXPORT_FIXTURE',
          chartererCode: 'V-0001',
          freightAmountDoc: 250000,
          dockType: 'DOCKING',
          estimatedCost: 800000000,
          commercialPrice: 1000000000,
          acqCost: 2400000000,
          lenderVendorCode: 'V-0001',
          principal: 1000000000,
          annualRatePercent: 8.5,
          rank: 'Master',
        }}
      >
        <Row gutter={16}>
          {view === 'assets' && (
            <>
              <Col xs={24} md={12}><Form.Item name="name" label="Asset Name" rules={[{ required: true }]}><Input size="large" /></Form.Item></Col>
              <Col xs={24} md={12}><Form.Item name="acqCost" label="Acquisition Cost (IDR)"><InputNumber size="large" className="w-full font-mono" /></Form.Item></Col>
            </>
          )}
          {view === 'loans' && (
            <>
              <Col xs={24} md={8}><Form.Item name="lenderVendorCode" label="Lender Code"><Input size="large" className="font-mono" /></Form.Item></Col>
              <Col xs={24} md={8}><Form.Item name="principal" label="Principal (IDR)"><InputNumber size="large" className="w-full font-mono" /></Form.Item></Col>
              <Col xs={24} md={8}><Form.Item name="annualRatePercent" label="Annual Rate % (Actual/360)"><InputNumber size="large" className="w-full font-mono" /></Form.Item></Col>
            </>
          )}
          {view === 'agency' && (
            <>
              <Col xs={24} md={12}><Form.Item name="vesselCode" label="Vessel Code"><Input size="large" className="font-mono" /></Form.Item></Col>
              <Col xs={24} md={12}><Form.Item name="portCode" label="Port Code"><Input size="large" className="font-mono" /></Form.Item></Col>
              <Col xs={24} md={8}><Form.Item name="loa" label="LOA (m)"><InputNumber size="large" className="w-full font-mono" /></Form.Item></Col>
              <Col xs={24} md={8}><Form.Item name="grt" label="GRT"><InputNumber size="large" className="w-full font-mono" /></Form.Item></Col>
              <Col xs={24} md={8}><Form.Item name="callDurationDays" label="Call Days"><InputNumber size="large" className="w-full font-mono" /></Form.Item></Col>
            </>
          )}
          {view === 'chartering' && (
            <>
              <Col xs={24} md={12}>
                <Form.Item name="mode" label="Chartering Mode">
                  <Select size="large" options={[{ value: 'EXPORT_FIXTURE', label: 'Export Fixture (0% PPN Tidak Dipungut)' }, { value: 'DOMESTIC_SPAL', label: 'Domestic SPAL (11% VAT)' }]} />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}><Form.Item name="vesselCode" label="Vessel"><Input size="large" className="font-mono" /></Form.Item></Col>
              <Col xs={24} md={12}><Form.Item name="chartererCode" label="Charterer"><Input size="large" className="font-mono" /></Form.Item></Col>
              <Col xs={24} md={12}><Form.Item name="freightAmountDoc" label="Freight Amount"><InputNumber size="large" className="w-full font-mono" /></Form.Item></Col>
            </>
          )}
          {view === 'ship-repair' && (
            <>
              <Col xs={24} md={12}><Form.Item name="vesselCode" label="Vessel"><Input size="large" className="font-mono" /></Form.Item></Col>
              <Col xs={24} md={12}><Form.Item name="dockType" label="Dock Type"><Select size="large" options={['DOCKING', 'FLOATING'].map((x) => ({ value: x, label: x }))} /></Form.Item></Col>
              <Col xs={24} md={12}><Form.Item name="estimatedCost" label="Estimated Cost (IDR)"><InputNumber size="large" className="w-full font-mono" /></Form.Item></Col>
              <Col xs={24} md={12}><Form.Item name="commercialPrice" label="Commercial Price (IDR)"><InputNumber size="large" className="w-full font-mono" /></Form.Item></Col>
            </>
          )}
          {view === 'crew' && (
            <>
              <Col xs={24} md={12}><Form.Item name="crewCode" label="Crew Code" rules={[{ required: true }]}><Input size="large" className="font-mono" placeholder="CRW-001" /></Form.Item></Col>
              <Col xs={24} md={12}><Form.Item name="fullName" label="Full Name" rules={[{ required: true }]}><Input size="large" /></Form.Item></Col>
              <Col xs={24} md={12}><Form.Item name="rank" label="Rank"><Input size="large" /></Form.Item></Col>
              <Col xs={24} md={12}><Form.Item name="vesselCode" label="Assigned Vessel"><Input size="large" className="font-mono" /></Form.Item></Col>
            </>
          )}
        </Row>

        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <Space>
            <Button onClick={() => router.push(`/operations/${view}`)}>Cancel</Button>
            <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={submitting}>
              Save {view}
            </Button>
          </Space>
        </div>
      </Form>
    </FormPageShell>
  );
}
