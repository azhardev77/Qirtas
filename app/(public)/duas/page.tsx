import type { Metadata } from 'next';
import { DuasClient } from '@/components/library/DuasClient';
import { getDuas } from '@/lib/content';

export const metadata: Metadata = {
  title: "Du'as & Dhikr Library — Qirtas",
  description:
    'Searchable morning/evening, travel, food, hardship, Ramadan, and general du’a slots.',
};

export default function DuasPage() {
  return <DuasClient duas={getDuas()} />;
}
