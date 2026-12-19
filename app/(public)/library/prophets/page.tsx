import type { Metadata } from 'next';
import { ProphetsClient } from '@/components/library/ProphetsClient';
import { getProphetsStories } from '@/lib/content';

export const metadata: Metadata = {
  title: "Prophets' Stories Index — Qirtas",
  description:
    "Structured Prophets' stories cards and reader slots pending scholarly review by @Propheticechoes.",
};

export default function ProphetsPage() {
  const stories = getProphetsStories();
  return <ProphetsClient stories={stories} />;
}
