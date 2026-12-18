'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  Button,
  Drawer,
  Input,
  Layout,
  Menu,
  Modal,
  Segmented,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';
import type { MenuProps } from 'antd';
import {
  AppstoreOutlined,
  AuditOutlined,
  BankOutlined,
  CompassOutlined,
  ControlOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  FileTextOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  MoonOutlined,
  SearchOutlined,
  ShoppingCartOutlined,
  SunOutlined,
} from '@ant-design/icons';
import { useUi } from './UiProviders';
import type { FlatMenuItem, TCodeMenuNode } from '@/lib/rbac';

export interface ShellProps {
  user: { username: string; fullName: string; isAdmin: boolean; isSpv: boolean };
  companies: Array<{ code: string; name: string }>;
  menus: FlatMenuItem[];
  menuTree: TCodeMenuNode[];
  children: React.ReactNode;
}

function getRootIcon(codeOrLabel: string): React.ReactNode {
  const s = codeOrLabel.toUpperCase();
  if (s.includes('DASH')) return <DashboardOutlined />;
  if (s.includes('ACC') || s.includes('ACCOUNT')) return <BankOutlined />;
  if (s.includes('TAX') || s.includes('PAJAK')) return <FileTextOutlined />;
  if (s.includes('MT') || s.includes('SUPPLY') || s.includes('TRADE')) return <ShoppingCartOutlined />;
  if (s.includes('RLS') || s.includes('RELEASE') || s.includes('APPROV')) return <AuditOutlined />;
  if (s.includes('MD') || s.includes('MASTER')) return <DatabaseOutlined />;
  if (s.includes('SET') || s.includes('CONFIG')) return <ControlOutlined />;
  if (s.includes('RPT') || s.includes('REPORT')) return <AppstoreOutlined />;
  return <CompassOutlined />;
}

type AntMenuItem = NonNullable<MenuProps['items']>[number];

function toAntMenuItems(nodes: TCodeMenuNode[], depth = 0): AntMenuItem[] {
  return nodes.map((n) => {
    if (n.isFolder || n.children.length > 0) {
      return {
        key: `dir:${n.tcodeName}`,
        icon: depth === 0 ? getRootIcon(`${n.tcodeName} ${n.titleEn}`) : undefined,
        label: n.titleEn,
        children: toAntMenuItems(n.children, depth + 1),
      };
    }
    return {
      key: `leaf:${n.tcodeName}::${n.routePath}`,
      icon: depth === 0 ? getRootIcon(`${n.tcodeName} ${n.titleEn}`) : undefined,
      label: (
        <div className="flex items-center justify-between gap-2">
          <span className="truncate">{n.titleEn}</span>
          <span className="font-mono text-[10px] opacity-60 shrink-0">{n.tcodeName}</span>
        </div>
      ),
    };
  });
}

export function AppShell({ user, companies, menus, menuTree, children }: ShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { themeMode, toggleTheme, locale, setLocale, activeCompany, setActiveCompany, messages } = useUi();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (companies.length > 0 && !companies.some((c) => c.code === activeCompany)) {
      setActiveCompany(companies[0].code);
    }
  }, [companies, activeCompany, setActiveCompany]);

  const sidebarItems = useMemo<AntMenuItem[]>(() => {
    const dashItem: AntMenuItem = {
      key: 'leaf:DASH::/dashboard',
      icon: <DashboardOutlined />,
      label: locale === 'id' ? 'Dasbor' : 'Dashboard',
    };
    return [dashItem, ...toAntMenuItems(menuTree, 0)];
  }, [menuTree, locale]);

  const filteredTCodes = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase();
    if (!q) return menus.slice(0, 20);
    return menus
      .filter(
        (m) =>
          m.tcodeName.toLowerCase().includes(q) ||
          m.titleEn.toLowerCase().includes(q) ||
          m.module.toLowerCase().includes(q) ||
          (m.legacyLink ?? '').toLowerCase().includes(q)
      )
      .slice(0, 30);
  }, [menus, cmdQuery]);

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/login');
    router.refresh();
  };

  const navMenu = (
    <Menu
      mode="inline"
      selectedKeys={[`leaf:DASH::${pathname}`]}
      items={sidebarItems}
      onClick={({ key }) => {
        if (key.startsWith('leaf:')) {
          const idx = key.indexOf('::');
          const target = idx >= 0 ? key.slice(idx + 2) : '/dashboard';
          router.push(target);
          setMobileOpen(false);
        }
      }}
      style={{ borderInlineEnd: 0 }}
    />
  );

  return (
    <Layout className="min-h-screen">
      <Layout.Sider
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        trigger={null}
        width={280}
        theme={themeMode}
        className="hidden lg:block border-r border-slate-200 dark:border-slate-800"
      >
        <div className="h-14 flex items-center gap-2.5 px-4 border-b border-slate-200 dark:border-slate-800">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white font-bold text-xs">
            ID
          </span>
          {!collapsed && (
            <div className="truncate">
              <Typography.Text strong className="block text-sm leading-tight">
                IDSYS ERP
              </Typography.Text>
              <Typography.Text type="secondary" className="text-[11px]">
                {menus.length} Active TCodes · {user.isAdmin ? 'Admin' : user.username}
              </Typography.Text>
            </div>
          )}
        </div>
        <div className="overflow-y-auto h-[calc(100vh-56px)] py-2">{navMenu}</div>
      </Layout.Sider>

      <Drawer
        placement="left"
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        title={`IDSYS Menu (${menus.length} TCodes)`}
        width={300}
        styles={{ body: { padding: 0 } }}
      >
        {navMenu}
      </Drawer>

      <Layout>
        <Layout.Header
          className="sticky top-0 z-30 flex items-center justify-between gap-3 px-4 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur"
          style={{ height: 56, lineHeight: '56px', paddingInline: 16 }}
        >
          <div className="flex items-center gap-2">
            <Button
              type="text"
              icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={() => (window.innerWidth < 1024 ? setMobileOpen(true) : setCollapsed((c) => !c))}
              aria-label="Toggle navigation"
            />
            <Button
              icon={<SearchOutlined />}
              onClick={() => setCmdOpen(true)}
              className="hidden sm:inline-flex items-center text-slate-500"
            >
              <span className="text-xs">{messages.app.tcodePlaceholder}</span>
            </Button>
          </div>

          <Space size="small" wrap={false}>
            <Select
              size="small"
              value={activeCompany}
              onChange={setActiveCompany}
              style={{ width: 120 }}
              options={companies.map((c) => ({ value: c.code, label: c.code }))}
              aria-label="Active company"
            />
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
              aria-label="Toggle theme"
            />
            <Tag color={user.isAdmin ? 'blue' : 'default'} className="hidden md:inline-block m-0">
              {user.username}
            </Tag>
            <Button size="small" icon={<LogoutOutlined />} onClick={handleLogout}>
              <span className="hidden sm:inline">{messages.app.logout}</span>
            </Button>
          </Space>
        </Layout.Header>

        <Layout.Content className="p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </Layout.Content>
      </Layout>

      <Modal
        open={cmdOpen}
        onCancel={() => setCmdOpen(false)}
        footer={null}
        title={`T-Code Quick Jump (Ctrl+K) — ${menus.length} Active Menus`}
        destroyOnClose
      >
        <Input
          autoFocus
          prefix={<SearchOutlined />}
          placeholder="Type T-Code (ACC07, ACC15, MT08, AG01, SET01) or description..."
          value={cmdQuery}
          onChange={(e) => setCmdQuery(e.target.value)}
          onPressEnter={() => {
            if (filteredTCodes[0]) {
              setCmdOpen(false);
              setCmdQuery('');
              router.push(filteredTCodes[0].routePath);
            }
          }}
        />
        <div className="mt-3 max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {filteredTCodes.map((item) => (
            <button
              key={`${item.tcodeName}-${item.routePath}`}
              type="button"
              onClick={() => {
                setCmdOpen(false);
                setCmdQuery('');
                router.push(item.routePath);
              }}
              className="w-full text-left px-3 py-2.5 hover:bg-blue-50 dark:hover:bg-slate-800 flex items-center justify-between rounded-lg transition-colors"
            >
              <div className="min-w-0 pr-2">
                <div className="text-sm font-medium truncate">{item.titleEn}</div>
                <div className="text-xs text-slate-500 truncate">
                  {item.module} · {item.legacyLink || item.routePath}
                </div>
              </div>
              <Space size={4}>
                {!item.isMigrated && <Tag color="default" className="text-[10px] m-0">Legacy</Tag>}
                <Tag color="geekblue" className="font-mono m-0">{item.tcodeName}</Tag>
              </Space>
            </button>
          ))}
        </div>
      </Modal>
    </Layout>
  );
}
