'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { AntdRegistry } from '@ant-design/nextjs-registry';
import { ConfigProvider, App as AntApp, theme as antTheme } from 'antd';
import enMessages from '@/messages/en.json';
import idMessages from '@/messages/id.json';

type ThemeMode = 'light' | 'dark';
type LocaleCode = 'en' | 'id';

interface UiContextValue {
  themeMode: ThemeMode;
  toggleTheme: () => void;
  locale: LocaleCode;
  setLocale: (loc: LocaleCode) => void;
  activeCompany: string;
  setActiveCompany: (coy: string) => void;
  messages: typeof enMessages;
}

const UiContext = createContext<UiContextValue | null>(null);

export function useUi() {
  const ctx = useContext(UiContext);
  if (!ctx) throw new Error('useUi must be used inside UiProviders');
  return ctx;
}

export function UiProviders({ children }: { children: React.ReactNode }) {
  // Defaults to light mode per engineering & design guidelines
  const [themeMode, setThemeMode] = useState<ThemeMode>('light');
  const [locale, setLocale] = useState<LocaleCode>('en');
  const [activeCompany, setActiveCompany] = useState<string>('USDA');

  useEffect(() => {
    const savedTheme = window.localStorage.getItem('idsys_theme') as ThemeMode | null;
    if (savedTheme === 'dark' || savedTheme === 'light') {
      setThemeMode(savedTheme);
    }
    const savedLocale = window.localStorage.getItem('idsys_locale') as LocaleCode | null;
    if (savedLocale === 'en' || savedLocale === 'id') {
      setLocale(savedLocale);
    }
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', themeMode === 'dark');
    window.localStorage.setItem('idsys_theme', themeMode);
  }, [themeMode]);

  useEffect(() => {
    window.localStorage.setItem('idsys_locale', locale);
  }, [locale]);

  const toggleTheme = () => setThemeMode((prev) => (prev === 'light' ? 'dark' : 'light'));

  const value = useMemo(
    () => ({
      themeMode,
      toggleTheme,
      locale,
      setLocale,
      activeCompany,
      setActiveCompany,
      messages: locale === 'id' ? idMessages : enMessages,
    }),
    [themeMode, locale, activeCompany]
  );

  return (
    <AntdRegistry>
      <UiContext.Provider value={value}>
        <ConfigProvider
          theme={{
            algorithm: themeMode === 'dark' ? antTheme.darkAlgorithm : antTheme.defaultAlgorithm,
            token: {
              colorPrimary: '#2563eb',
              borderRadius: 10,
              fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
            },
          }}
        >
          <AntApp>{children}</AntApp>
        </ConfigProvider>
      </UiContext.Provider>
    </AntdRegistry>
  );
}
