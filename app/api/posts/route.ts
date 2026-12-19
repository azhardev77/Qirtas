import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isValidIsoDate } from '@/lib/dates';
import { POST_CATEGORIES } from '@/lib/file-validation';
import { createPostSignedUrl } from '@/lib/storage';
import { createAdminClient } from '@/lib/supabase/admin';
import { readVisitorHashIfPresent } from '@/lib/visitor';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};

const querySchema = z.object({
  category: z.enum(POST_CATEGORIES).optional(),
  date: z
    .string()
    .refine((v) => isValidIsoDate(v))
    .optional(),
  page: z.coerce.number().int().min(1).max(100).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({
    category: params.get('category') || undefined,
    date: params.get('date') || undefined,
    page: params.get('page') || 1,
    limit: params.get('limit') || 20,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_query' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const { category, date, page, limit } = parsed.data;
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  try {
    const admin = createAdminClient();
    let query = admin
      .from('planner_posts')
      .select(
        'id, slug, title, description, category, content_format, post_date, storage_key, cover_storage_key, original_filename, file_size_bytes, page_count, author_credit, likes_count, comments_count, published_at',
        { count: 'exact' },
      )
      .eq('status', 'published')
      .order('post_date', { ascending: false })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (category) query = query.eq('category', category);
    if (date) query = query.eq('post_date', date);

    const { data: rows, count, error } = await query;
    if (error) {
      return NextResponse.json(
        { error: 'db_error' },
        { status: 500, headers: NO_STORE_HEADERS },
      );
    }

    const visitorHash = await readVisitorHashIfPresent().catch(() => null);
    const likedPostIds = new Set<string>();
    if (visitorHash && rows && rows.length > 0) {
      const { data: likes } = await admin
        .from('post_likes')
        .select('post_id')
        .eq('visitor_hash', visitorHash)
        .in(
          'post_id',
          rows.map((r) => r.id),
        );
      for (const like of likes ?? []) {
        likedPostIds.add(like.post_id);
      }
    }

    const posts = await Promise.all(
      (rows ?? []).map(async (row) => {
        const [downloadUrl, coverUrl] = await Promise.all([
          createPostSignedUrl(row.storage_key, row.original_filename, {
            inline: false,
            ttlSeconds: 300,
          }),
          row.cover_storage_key
            ? createPostSignedUrl(row.cover_storage_key, `${row.slug}.png`, {
                inline: true,
                ttlSeconds: 600,
              })
            : Promise.resolve(null),
        ]);

        return {
          id: row.id,
          slug: row.slug,
          title: row.title,
          description: row.description,
          category: row.category,
          contentFormat: row.content_format,
          postDate: row.post_date,
          originalFilename: row.original_filename,
          fileSizeBytes: row.file_size_bytes,
          pageCount: row.page_count,
          authorCredit: row.author_credit,
          likesCount: row.likes_count,
          commentsCount: row.comments_count,
          likedByMe: likedPostIds.has(row.id),
          downloadUrl,
          coverUrl,
        };
      }),
    );

    return NextResponse.json(
      { ok: true, posts, total: count ?? posts.length, page, limit },
      { headers: NO_STORE_HEADERS },
    );
  } catch {
    return NextResponse.json(
      { error: 'unavailable' },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}
