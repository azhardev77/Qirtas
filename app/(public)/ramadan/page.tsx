import type { Metadata } from 'next';
import { RamadanHubClient } from '@/components/trackers/RamadanHubClient';

export const metadata: Metadata = {
  title: 'Ramadan Tracker — Qirtas',
  description:
    'Local-first Ramadan prayer, 30-Juz Qur’an, Hifz, Last 10 nights, Suhoor/Iftar, Sadaqah, Study/Work, and Eid tracker.',
};

export default function RamadanPage() {
  return <RamadanHubClient />;
}
