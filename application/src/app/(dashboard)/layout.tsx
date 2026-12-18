import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/auth';
import { compileRbacProfile } from '@/lib/rbac';
import { AppShell } from '@/features/shell/AppShell';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  const rbac = await compileRbacProfile(session);

  return (
    <AppShell
      user={{
        username: session.username,
        fullName: session.fullName,
        isAdmin: session.isAdmin,
        isSpv: session.isSpv,
      }}
      companies={rbac.authorizedCompanies.map((c) => ({ code: c.code, name: c.name }))}
      menus={rbac.menus}
      menuTree={rbac.menuTree}
    >
      {children}
    </AppShell>
  );
}
