import type { Metadata } from 'next';
import { JournalClient } from '@/components/trackers/JournalClient';

export const metadata: Metadata = {
  title: 'Shukr & Tawbah Journal — Qirtas',
  description:
    'Private device-only Gratitude (Shukr), Tawbah reflection, and JSON backup/restore.',
};

export default function JournalPage() {
  return <JournalClient />;
}
