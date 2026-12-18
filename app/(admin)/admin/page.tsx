import { AdminDashboardClient } from '@/components/admin/AdminDashboardClient';
import { requireAdminAal2Page } from '@/lib/admin-auth';
import { getTodayIST } from '@/lib/dates';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const admin = await requireAdminAal2Page();
  return (
    <AdminDashboardClient
      adminEmail={admin.email}
      defaultPostDate={getTodayIST()}
    />
  );
}
