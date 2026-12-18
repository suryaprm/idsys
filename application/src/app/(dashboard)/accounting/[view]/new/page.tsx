'use client';

import React, { useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Alert, App, Button, Card, Col, Form, Input, InputNumber, Row, Select, Space, Statistic, Typography } from 'antd';
import { DeleteOutlined, PlusOutlined, SaveOutlined } from '@ant-design/icons';
import Decimal from 'decimal.js';
import { FormPageShell } from '@/features/shell/PageShell';
import { useUi } from '@/features/shell/UiProviders';

interface DraftLine {
  key: string;
  glAccountCode: string;
  businessArea: string;
  debitDoc: number;
  creditDoc: number;
  lineText: string;
}

export default function NewJournalPage() {
  const params = useParams<{ view: string }>();
  const router = useRouter();
  const { activeCompany } = useUi();
  const { message } = App.useApp();
  const view = params.view || 'journals';

  const [submitting, setSubmitting] = useState(false);
  const [lines, setLines] = useState<DraftLine[]>([
    { key: '1', glAccountCode: '10010100', businessArea: 'HO', debitDoc: 15000000, creditDoc: 0, lineText: 'Bank Receipt' },
    { key: '2', glAccountCode: '41100100', businessArea: 'HO', debitDoc: 0, creditDoc: 15000000, lineText: 'Freight Revenue' },
  ]);

  const totals = useMemo(() => {
    let debit = new Decimal(0);
    let credit = new Decimal(0);
    for (const l of lines) {
      debit = debit.plus(new Decimal(l.debitDoc || 0));
      credit = credit.plus(new Decimal(l.creditDoc || 0));
    }
    const diff = debit.minus(credit);
    return {
      debit: debit.toFixed(2),
      credit: credit.toFixed(2),
      diff: diff.toFixed(2),
      isBalanced: diff.isZero() && debit.greaterThan(0),
    };
  }, [lines]);

  const updateLine = (idx: number, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      { key: String(Date.now()), glAccountCode: '51100100', businessArea: 'HO', debitDoc: 0, creditDoc: 0, lineText: '' },
    ]);
  };

  const removeLine = (idx: number) => {
    if (lines.length <= 2) return;
    setLines((prev) => prev.filter((_, i) => i !== idx));
  };

  const onFinish = async (values: Record<string, unknown>) => {
    if (!totals.isBalanced) {
      message.error(`Journal unbalanced: Diff = ${totals.diff}`);
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/accounting/journals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyCode: activeCompany,
          docType: values.docType,
          fiscalPeriod: values.fiscalPeriod,
          currencyCode: values.currencyCode,
          fxRateLocal: values.fxRateLocal,
          referenceNo: values.referenceNo,
          description: values.description,
          lines,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        message.success(`Posted journal ${json.data.docNo}`);
        router.push(`/accounting/${view}`);
      } else {
        message.error(json.error?.message || 'Posting failed');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FormPageShell
      backHref={`/accounting/${view}`}
      moduleName="Accounting"
      tcode="ACC07 / NEW"
      title="New Multi-Line Journal Entry"
      subtitle="Full-page balanced ledger entry with live Decimal(22,4) Debit = Credit validation"
      companyCode={activeCompany}
      sidebar={
        <Card size="small" className="rounded-2xl shadow-sm" title="Live Balance Check">
          <div className="space-y-3">
            <Statistic title="Total Debit" value={totals.debit} valueStyle={{ fontFamily: 'monospace', fontSize: 18 }} />
            <Statistic title="Total Credit" value={totals.credit} valueStyle={{ fontFamily: 'monospace', fontSize: 18 }} />
            <Alert
              type={totals.isBalanced ? 'success' : 'error'}
              showIcon
              message={totals.isBalanced ? 'Journal Balanced (Diff = 0.00)' : `Unbalanced (Diff = ${totals.diff})`}
            />
          </div>
        </Card>
      }
    >
      <Form
        layout="vertical"
        onFinish={onFinish}
        initialValues={{ docType: 'MJ', fiscalPeriod: 12, currencyCode: 'IDR', fxRateLocal: 1 }}
      >
        <Row gutter={16}>
          <Col xs={24} md={6}>
            <Form.Item name="docType" label="Doc Type">
              <Select size="large" options={['MJ', 'P', 'R', 'RCR', 'FE', 'FEU'].map((x) => ({ value: x, label: x }))} />
            </Form.Item>
          </Col>
          <Col xs={24} md={6}>
            <Form.Item name="fiscalPeriod" label="Period (1–16)">
              <InputNumber size="large" min={1} max={16} className="w-full" />
            </Form.Item>
          </Col>
          <Col xs={24} md={6}>
            <Form.Item name="currencyCode" label="Currency">
              <Select size="large" options={['IDR', 'USD', 'SGD', 'EUR'].map((x) => ({ value: x, label: x }))} />
            </Form.Item>
          </Col>
          <Col xs={24} md={6}>
            <Form.Item name="fxRateLocal" label="FX Rate">
              <InputNumber size="large" min={0.0001} className="w-full" />
            </Form.Item>
          </Col>
          <Col xs={24} md={8}>
            <Form.Item name="referenceNo" label="Reference No"><Input size="large" className="font-mono" /></Form.Item>
          </Col>
          <Col xs={24} md={16}>
            <Form.Item name="description" label="Header Description" rules={[{ required: true }]}>
              <Input size="large" placeholder="Monthly freight / accrual posting" />
            </Form.Item>
          </Col>
        </Row>

        <div className="mt-2 mb-4">
          <div className="flex items-center justify-between mb-2">
            <Typography.Text strong>Journal Lines ({lines.length})</Typography.Text>
            <Button size="small" icon={<PlusOutlined />} onClick={addLine}>Add Line</Button>
          </div>
          <div className="space-y-2">
            {lines.map((line, idx) => (
              <div key={line.key} className="grid grid-cols-1 md:grid-cols-12 gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
                <div className="md:col-span-3">
                  <Input
                    value={line.glAccountCode}
                    onChange={(e) => updateLine(idx, { glAccountCode: e.target.value })}
                    placeholder="GL Code"
                    className="font-mono"
                  />
                </div>
                <div className="md:col-span-2">
                  <Input
                    value={line.businessArea}
                    onChange={(e) => updateLine(idx, { businessArea: e.target.value })}
                    placeholder="BA"
                    className="font-mono"
                  />
                </div>
                <div className="md:col-span-2">
                  <InputNumber
                    value={line.debitDoc}
                    min={0}
                    onChange={(v) => updateLine(idx, { debitDoc: Number(v || 0) })}
                    placeholder="Debit"
                    className="w-full font-mono"
                  />
                </div>
                <div className="md:col-span-2">
                  <InputNumber
                    value={line.creditDoc}
                    min={0}
                    onChange={(v) => updateLine(idx, { creditDoc: Number(v || 0) })}
                    placeholder="Credit"
                    className="w-full font-mono"
                  />
                </div>
                <div className="md:col-span-2">
                  <Input
                    value={line.lineText}
                    onChange={(e) => updateLine(idx, { lineText: e.target.value })}
                    placeholder="Line note"
                  />
                </div>
                <div className="md:col-span-1 flex justify-end">
                  <Button danger size="small" icon={<DeleteOutlined />} disabled={lines.length <= 2} onClick={() => removeLine(idx)} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <Space>
            <Button onClick={() => router.push(`/accounting/${view}`)}>Cancel</Button>
            <Button type="primary" htmlType="submit" icon={<SaveOutlined />} disabled={!totals.isBalanced} loading={submitting}>
              Post Journal
            </Button>
          </Space>
        </div>
      </Form>
    </FormPageShell>
  );
}
