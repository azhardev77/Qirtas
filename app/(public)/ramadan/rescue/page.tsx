import type { Metadata } from 'next';
import { RescueGuideClient } from '@/components/trackers/RescueGuideClient';

export const metadata: Metadata = {
  title: 'Ramadan Rescue Page — Qirtas',
  description:
    'Calm 5-minute Ramadan reset checklist for days that do not go to plan.',
};

export default function RescuePage() {
  return <RescueGuideClient />;
}
