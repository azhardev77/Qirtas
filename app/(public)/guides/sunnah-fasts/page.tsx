import type { Metadata } from 'next';
import { SunnahFastsClient } from '@/components/trackers/SunnahFastsClient';
import { getGuides } from '@/lib/content';

export const metadata: Metadata = {
  title: 'Sunnah Roze Guide & Tracker — Qirtas',
  description:
    'Local-first tracker for Shawwal ke 6, Arafah, Ashura, and Monday–Thursday voluntary fasts.',
};

export default function SunnahFastsPage() {
  return <SunnahFastsClient guide={getGuides().sunnah_fasts} />;
}
