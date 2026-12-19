import type { Metadata } from 'next';
import { RamadanHubClient } from '@/components/trackers/RamadanHubClient';
import { getLessons30, getSunnah30 } from '@/lib/content';

export const metadata: Metadata = {
  title: 'Ramadan Tracker — Qirtas',
  description:
    'Local-first Ramadan prayer, 30-Juz Qur’an, Hifz, 30 Lessons, 30 Sunnah, Last 10 nights, Suhoor/Iftar, Sadaqah, Study/Work, and Eid tracker.',
};

export default function RamadanPage() {
  const lessons = getLessons30();
  const sunnah = getSunnah30();
  return <RamadanHubClient lessons={lessons} sunnah={sunnah} />;
}
