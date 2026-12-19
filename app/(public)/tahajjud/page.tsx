import type { Metadata } from 'next';
import { TahajjudHubClient } from '@/components/trackers/TahajjudHubClient';

export const metadata: Metadata = {
  title: 'Tahajjud Hub & Last-Third Calculator — Qirtas',
  description:
    'Separate dedicated Tahajjud guide with adhan last-third night calculator, editable du’a slots, and 30-night device tracker.',
};

export default function TahajjudPage() {
  return <TahajjudHubClient />;
}
