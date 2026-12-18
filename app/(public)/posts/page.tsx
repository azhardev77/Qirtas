import type { Metadata } from 'next';
import { PostFeedClient } from '@/components/posts/PostFeedClient';

export const metadata: Metadata = {
  title: 'Free PDF Library — Qirtas',
  description:
    'Read and download Qirtas Ramadan & Tahajjud clickable PDF planners completely free — no email required. Written by @Propheticechoes.',
};

export const dynamic = 'force-dynamic';

export default async function PostsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; date?: string }>;
}) {
  const sp = await searchParams;
  return (
    <PostFeedClient
      initialCategory={sp.category ?? ''}
      initialDate={sp.date ?? ''}
    />
  );
}
