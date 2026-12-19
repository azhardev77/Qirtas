import { NextResponse } from 'next/server';
import { createPostSignedUrl } from '@/lib/storage';
import { createAdminClient } from '@/lib/supabase/admin';
import { readVisitorHashIfPresent } from '@/lib/visitor';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return NextResponse.json(
      { error: 'invalid_slug' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const admin = createAdminClient();
    const { data: post, error } = await admin
      .from('planner_posts')
      .select(
        'id, slug, title, description, category, content_format, post_date, storage_key, cover_storage_key, original_filename, file_size_bytes, page_count, author_credit, likes_count, comments_count, published_at',
      )
      .eq('slug', slug)
      .eq('status', 'published')
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: 'db_error' },
        { status: 500, headers: NO_STORE_HEADERS },
      );
    }

    if (!post) {
      return NextResponse.json(
        { error: 'not_found' },
        { status: 404, headers: NO_STORE_HEADERS },
      );
    }

    const visitorHash = await readVisitorHashIfPresent().catch(() => null);
    let likedByMe = false;
    if (visitorHash) {
      const { data: like } = await admin
        .from('post_likes')
        .select('id')
        .eq('post_id', post.id)
        .eq('visitor_hash', visitorHash)
        .maybeSingle();
      likedByMe = Boolean(like);
    }

    const { data: comments, error: commentsErr } = await admin
      .from('post_comments')
      .select('id, display_name, body, created_at')
      .eq('post_id', post.id)
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(100);

    if (commentsErr) {
      return NextResponse.json(
        { error: 'db_error' },
        { status: 500, headers: NO_STORE_HEADERS },
      );
    }

    const [inlineUrl, downloadUrl, coverUrl] = await Promise.all([
      createPostSignedUrl(post.storage_key, post.original_filename, {
        inline: true,
        ttlSeconds: 600,
      }),
      createPostSignedUrl(post.storage_key, post.original_filename, {
        inline: false,
        ttlSeconds: 300,
      }),
      post.cover_storage_key
        ? createPostSignedUrl(post.cover_storage_key, `${post.slug}.png`, {
            inline: true,
            ttlSeconds: 600,
          })
        : Promise.resolve(null),
    ]);

    return NextResponse.json(
      {
        ok: true,
        post: {
          id: post.id,
          slug: post.slug,
          title: post.title,
          description: post.description,
          category: post.category,
          contentFormat: post.content_format,
          postDate: post.post_date,
          originalFilename: post.original_filename,
          fileSizeBytes: post.file_size_bytes,
          pageCount: post.page_count,
          authorCredit: post.author_credit,
          likesCount: post.likes_count,
          commentsCount: post.comments_count,
          likedByMe,
          inlineUrl,
          downloadUrl,
          coverUrl,
        },
        comments: (comments ?? []).map((c) => ({
          id: c.id,
          displayName: c.display_name,
          body: c.body,
          createdAt: c.created_at,
        })),
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch {
    return NextResponse.json(
      { error: 'unavailable' },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}
