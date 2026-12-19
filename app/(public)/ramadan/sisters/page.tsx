import type { Metadata } from 'next';
import { SistersGuideClient } from '@/components/trackers/SistersGuideClient';

export const metadata: Metadata = {
  title: 'Behnon ke liye Page — Qirtas',
  description:
    'Respectful worship alternatives and private missed-fasts log saved on this device.',
};

export default function SistersPage() {
  return <SistersGuideClient />;
}
