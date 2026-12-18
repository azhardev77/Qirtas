import type { Metadata } from 'next';
import { PostReaderClient } from '@/components/posts/PostReaderClient';

export const metadata: Metadata = {
  title: 'PDF Reader — Qirtas',
  description:
    'Read Qirtas clickable Islamic planners inline with hyperlinks or download free. Written by @Propheticechoes.',
};

export const dynamic = 'force-dynamic';

export default async function PostDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <PostReaderClient slug={slug} />;
}
