import { QirtasDashboard } from '@/components/qirtas/QirtasDashboard';
import { getDailyReminderForIstDate } from '@/lib/content';
import { getTodayIST } from '@/lib/dates';

export const dynamic = 'force-dynamic';

export default function LandingPage() {
  const dailyReminder = getDailyReminderForIstDate(getTodayIST());
  return <QirtasDashboard dailyReminder={dailyReminder} />;
}
