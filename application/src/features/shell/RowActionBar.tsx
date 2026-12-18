'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Button, Space, Tooltip } from 'antd';
import {
  CheckCircleOutlined,
  CopyOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  FileSearchOutlined,
  FlagOutlined,
  PrinterOutlined,
  RollbackOutlined,
  SyncOutlined,
} from '@ant-design/icons';

export type RowActionKind =
  | 'view'
  | 'edit'
  | 'copy'
  | 'del'
  | 'reverse'
  | 'flagdel'
  | 'unflagdel'
  | 'unexport'
  | 'confirm'
  | 'print'
  | 'print_split'
  | 'grliv'
  | 'sync_hr';

export interface RowActionBarProps {
  module: string;
  sub: string;
  recordId: string;
  actions: RowActionKind[];
  onCustomAction?: (action: RowActionKind) => void;
}

const ACTION_META: Record<
  RowActionKind,
  { label: string; icon: React.ReactNode; danger?: boolean; primary?: boolean }
> = {
  view: { label: 'Display', icon: <EyeOutlined /> },
  edit: { label: 'Edit', icon: <EditOutlined /> },
  copy: { label: 'Copy', icon: <CopyOutlined /> },
  del: { label: 'Delete', icon: <DeleteOutlined />, danger: true },
  reverse: { label: 'Reverse', icon: <RollbackOutlined />, danger: true },
  flagdel: { label: 'Flag Delete', icon: <FlagOutlined />, danger: true },
  unflagdel: { label: 'UnFlag Delete', icon: <SyncOutlined /> },
  unexport: { label: 'UnExport', icon: <SyncOutlined /> },
  confirm: { label: 'Confirm', icon: <CheckCircleOutlined />, primary: true },
  print: { label: 'Print', icon: <PrinterOutlined /> },
  print_split: { label: 'Print Split', icon: <PrinterOutlined /> },
  grliv: { label: 'GR / LIV Info', icon: <FileSearchOutlined /> },
  sync_hr: { label: 'Sync HR', icon: <SyncOutlined />, primary: true },
};

export function RowActionBar({
  module,
  sub,
  recordId,
  actions,
  onCustomAction,
}: RowActionBarProps) {
  const router = useRouter();

  const navigateAction = (kind: RowActionKind) => {
    if (onCustomAction && kind === 'sync_hr') {
      onCustomAction(kind);
      return;
    }
    const encodedId = encodeURIComponent(recordId);
    router.push(
      `/record/${encodeURIComponent(module)}/${encodedId}?sub=${encodeURIComponent(sub)}&mode=${encodeURIComponent(kind)}`
    );
  };

  return (
    <Space size={4} wrap={false}>
      {actions.map((kind) => {
        const meta = ACTION_META[kind];
        return (
          <Tooltip key={kind} title={meta.label}>
            <Button
              size="small"
              type={meta.primary ? 'primary' : 'default'}
              danger={meta.danger}
              icon={meta.icon}
              onClick={() => navigateAction(kind)}
              aria-label={`${meta.label} ${recordId}`}
            />
          </Tooltip>
        );
      })}
    </Space>
  );
}
