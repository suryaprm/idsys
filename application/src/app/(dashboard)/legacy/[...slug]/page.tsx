import React from 'react';
import Link from 'next/link';
import { Alert, Button, Card, Tag, Typography } from 'antd';

export default async function LegacyStranglerFigPage(props: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await props.params;
  const legacyPath = slug.join('/');
  const base = process.env.LEGACY_WEBFORMS_BASE_URL;
  const targetUrl = base ? `${base.replace(/\/$/, '')}/${legacyPath}.aspx` : null;

  return (
    <div className="space-y-4">
      <Card className="rounded-xl">
        <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
          <Typography.Title level={4} style={{ margin: 0 }}>
            Strangler-Fig Coexistence Route
          </Typography.Title>
          <Tag color="blue" className="font-mono">
            {legacyPath}
          </Tag>
        </div>

        <Alert
          type="info"
          showIcon
          message="100% Menu Parity Preserved (Shared SQL Server IDSYS_USJ_QA)"
          description="Menu ini tetap aktif dalam struktur TCodes dan berjalan berdampingan (side-by-side) dengan aplikasi legacy ASP.NET WebForms sampai modul fase terkait selesai dimigrasi ke Next.js."
        />

        <div className="mt-4 flex flex-wrap gap-3">
          {targetUrl && (
            <Button type="primary" href={targetUrl} target="_blank" rel="noopener noreferrer">
              Open in Legacy WebForms
            </Button>
          )}
          <Link href="/dashboard">
            <Button>Back to Dashboard</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
