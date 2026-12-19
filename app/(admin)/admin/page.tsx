import { AdminDashboardClient } from '@/components/admin/AdminDashboardClient';
import { requireAdminAal2Page } from '@/lib/admin-auth';
import { getTodayIST } from '@/lib/dates';
import { serverEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const admin = await requireAdminAal2Page();
  return (
    <AdminDashboardClient
      adminEmail={admin.email}
      defaultPostDate={getTodayIST()}
      storageDriver={serverEnv.STORAGE_DRIVER ?? 'local'}
    />
  );
}
