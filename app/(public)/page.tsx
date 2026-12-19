import { QirtasDashboard } from '@/components/qirtas/QirtasDashboard';
import { getDailyReminderForIstDate } from '@/lib/content';
import { getTodayIST } from '@/lib/dates';
import { serverEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

export default function LandingPage() {
  const dailyReminder = getDailyReminderForIstDate(getTodayIST());
  const emailEnabled = serverEnv.EMAIL_DRIVER !== 'off';
  return (
    <QirtasDashboard
      dailyReminder={dailyReminder}
      emailEnabled={emailEnabled}
    />
  );
}
