import type { Metadata } from 'next';
import { Names99Client } from '@/components/library/Names99Client';
import { getDailyNameForIstDate, getNames99 } from '@/lib/content';
import { getTodayIST } from '@/lib/dates';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '99 Names of Allah Index — Qirtas',
  description:
    'Daily IST highlight and searchable 99 structured index slots pending review by @Propheticechoes.',
};

export default function Names99Page() {
  const names = getNames99();
  const dailyName = getDailyNameForIstDate(getTodayIST());
  return <Names99Client names={names} dailyName={dailyName} />;
}
