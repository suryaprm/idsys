import type { Metadata } from 'next';
import { UiProviders } from '@/features/shell/UiProviders';
import './globals.css';

export const metadata: Metadata = {
  title: 'IDSYS Enterprise ERP',
  description: 'Accounting, Indonesian Tax/Coretax, Supply Chain & Maritime ERP',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 antialiased">
        <UiProviders>{children}</UiProviders>
      </body>
    </html>
  );
}
