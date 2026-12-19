'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { GeometricStarIcon } from '@/components/qirtas/icons';
import { formatPostDate } from '@/lib/dates';
import {
  AUTHOR_CREDIT_DISPLAY,
  CONTENT_FORMAT_LABELS,
  POST_CATEGORIES,
  POST_CATEGORY_LABELS,
  SADAQAH_JARIYAH_NOTICE,
  type ContentFormat,
  type PostCategory,
} from '@/lib/file-validation';

export type PublicPostItem = {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: PostCategory;
  contentFormat: ContentFormat;
  postDate: string;
  originalFilename: string;
  fileSizeBytes: number;
  pageCount: number | null;
  authorCredit: string;
  likesCount: number;
  commentsCount: number;
  likedByMe: boolean;
  downloadUrl: string;
  coverUrl: string | null;
};

type PostFeedClientProps = {
  initialCategory?: string;
  initialDate?: string;
};

const FILTER_OPTIONS: Array<{ value: '' | PostCategory; label: string }> = [
  { value: '', label: 'All' },
  { value: 'ramadan_planner', label: 'Ramadan Planner' },
  { value: 'tahajjud_planner', label: 'Tahajjud Planner' },
  { value: 'daily_pdf', label: 'Daily PDF' },
  { value: 'guide', label: 'Guides' },
];

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function PostFeedClient({
  initialCategory = '',
  initialDate = '',
}: PostFeedClientProps) {
  const router = useRouter();
  const safeInitCat = (POST_CATEGORIES as readonly string[]).includes(
    initialCategory,
  )
    ? initialCategory
    : '';
  const [category, setCategory] = useState(safeInitCat);
  const [date, setDate] = useState(initialDate);
  const [posts, setPosts] = useState<PublicPostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchPosts = useCallback(async (cat: string, dt: string) => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (cat) qs.set('category', cat);
      if (dt) qs.set('date', dt);
      const res = await fetch(`/api/posts?${qs.toString()}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        setError('Could not load free PDF posts right now.');
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        posts?: PublicPostItem[];
      };
      if (data.ok && data.posts) setPosts(data.posts);
    } catch {
      setError('Network error while loading posts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPosts(category, date);
    const qs = new URLSearchParams();
    if (category) qs.set('category', category);
    if (date) qs.set('date', date);
    const target = qs.toString() ? `/posts?${qs.toString()}` : '/posts';
    router.replace(target, { scroll: false });
  }, [category, date, fetchPosts, router]);

  async function handleToggleLike(slug: string) {
    const res = await fetch(`/api/posts/${slug}/like`, { method: 'POST' });
    if (!res.ok) return;
    const data = (await res.json()) as {
      ok?: boolean;
      liked?: boolean;
      likesCount?: number;
    };
    if (!data.ok) return;
    setPosts((prev) =>
      prev.map((p) =>
        p.slug === slug
          ? {
              ...p,
              likedByMe: Boolean(data.liked),
              likesCount: data.likesCount ?? p.likesCount,
            }
          : p,
      ),
    );
  }

  return (
    <div className="min-h-screen w-full px-3 py-6 sm:px-6 lg:py-10">
      <main className="glass-shell mx-auto w-full max-w-[1160px] rounded-[28px] p-5 sm:p-8">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex items-center gap-2 font-display text-2xl font-semibold text-ink hover:text-amberBright"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-black/25 text-gold">
                <GeometricStarIcon className="h-5 w-5" />
              </span>
              Qirtas
            </Link>
            <span className="glass-pill rounded-full px-3 py-1 text-xs font-medium text-ink">
              Free Library • No Email Required
            </span>
          </div>

          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-full border border-white/15 px-4 text-xs font-medium text-ink hover:border-amberBright/60"
          >
            ← Back to Dashboard
          </Link>
        </header>

        <section className="mt-6">
          <h1 className="font-display text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
            Free Clickable PDFs &amp; Daily Planners
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            Read inline with clickable hyperlinks or download directly — no
            signup wall, no payment. {AUTHOR_CREDIT_DISPLAY}.
          </p>

          {/* Filters */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label="Filter by category"
            >
              {FILTER_OPTIONS.map((opt) => {
                const active = category === opt.value;
                return (
                  <button
                    key={opt.value || 'all'}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCategory(opt.value)}
                    className={`min-h-[40px] rounded-full px-4 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-amberBright text-amberInk'
                        : 'border border-white/15 bg-black/25 text-muted hover:text-ink'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="feed-date-filter" className="sr-only">
                Filter by post date
              </label>
              <input
                id="feed-date-filter"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="min-h-[40px] rounded-full border border-white/15 bg-black/30 px-3.5 text-xs text-ink [color-scheme:dark] focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
              />
              {date ? (
                <button
                  type="button"
                  onClick={() => setDate('')}
                  className="min-h-[40px] rounded-full border border-white/15 px-3 text-xs text-muted hover:text-ink"
                >
                  Clear date
                </button>
              ) : null}
            </div>
          </div>
        </section>

        {error ? (
          <p role="alert" className="mt-6 text-sm text-amberBright">
            {error}
          </p>
        ) : null}

        {loading ? (
          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
            {[1, 2].map((idx) => (
              <div
                key={idx}
                className="glass-card h-72 animate-pulse rounded-[22px] p-5"
              />
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="glass-card mt-8 rounded-[22px] p-8 text-center">
            <p className="text-sm text-muted">
              No published PDFs matched this filter yet.
            </p>
          </div>
        ) : (
          <section
            aria-label="Published planner posts"
            className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2"
          >
            {posts.map((post) => (
              <article
                key={post.id}
                data-testid={`post-card-${post.slug}`}
                className="glass-card flex flex-col overflow-hidden rounded-[22px]"
              >
                <div className="flex flex-col sm:flex-row">
                  <Link
                    href={`/posts/${post.slug}`}
                    className="flex aspect-[210/297] w-full shrink-0 items-center justify-center bg-black/35 sm:aspect-auto sm:w-48"
                  >
                    {post.coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={post.coverUrl}
                        alt={`${post.title} cover thumbnail`}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <div className="flex h-44 items-center justify-center p-4 text-center text-xs text-muted sm:h-full">
                        {CONTENT_FORMAT_LABELS[post.contentFormat] ?? 'PDF'}{' '}
                        File
                      </div>
                    )}
                  </Link>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="rounded-full border border-white/15 bg-black/30 px-2.5 py-0.5 font-medium text-ink">
                          {POST_CATEGORY_LABELS[post.category]}
                        </span>
                        <span className="rounded-full border border-amberBright/45 bg-amberBright/15 px-2.5 py-0.5 font-semibold uppercase text-gold">
                          {CONTENT_FORMAT_LABELS[post.contentFormat] ?? 'PDF'}
                        </span>
                        <span className="tabular-nums text-muted">
                          {formatPostDate(post.postDate)}
                        </span>
                      </div>

                      <h2 className="mt-2.5 font-display text-2xl font-semibold leading-snug text-ink">
                        <Link
                          href={`/posts/${post.slug}`}
                          className="hover:text-amberBright"
                        >
                          {post.title}
                        </Link>
                      </h2>
                      <p className="mt-1 text-xs font-medium text-gold">
                        {AUTHOR_CREDIT_DISPLAY}
                      </p>
                      <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-muted">
                        {post.description}
                      </p>
                      <p className="mt-2 text-[11px] tabular-nums text-muted">
                        {post.pageCount ? `${post.pageCount} pages • ` : ''}
                        {formatBytes(post.fileSizeBytes)}
                      </p>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <Link
                        href={`/posts/${post.slug}`}
                        className="inline-flex min-h-[44px] items-center rounded-full bg-amberBright px-5 text-xs font-semibold text-amberInk hover:bg-amberGlow"
                      >
                        Open{' '}
                        {post.contentFormat === 'csv'
                          ? 'Table'
                          : post.contentFormat === 'text'
                            ? 'Note'
                            : post.contentFormat === 'image'
                              ? 'Image'
                              : 'PDF'}
                      </Link>
                      <a
                        href={post.downloadUrl}
                        download={post.originalFilename}
                        className="inline-flex min-h-[44px] items-center rounded-full border border-white/20 px-4 text-xs font-medium text-ink hover:border-amberBright/60"
                      >
                        Download Free{' '}
                        {CONTENT_FORMAT_LABELS[post.contentFormat] ?? 'PDF'}
                      </a>
                    </div>

                    <div className="mt-3 flex items-center gap-4 border-t border-white/10 pt-3 text-xs text-muted">
                      <button
                        type="button"
                        aria-pressed={post.likedByMe}
                        onClick={() => handleToggleLike(post.slug)}
                        className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 transition-colors ${
                          post.likedByMe
                            ? 'bg-amberBright/20 text-amberBright'
                            : 'hover:bg-white/10 hover:text-ink'
                        }`}
                      >
                        <span aria-hidden="true">
                          {post.likedByMe ? '♥' : '♡'}
                        </span>
                        <span className="tabular-nums">
                          {post.likesCount} Likes
                        </span>
                      </button>

                      <Link
                        href={`/posts/${post.slug}#comments`}
                        className="tabular-nums hover:text-ink"
                      >
                        {post.commentsCount} Comments
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </section>
        )}

        <footer className="mt-10 border-t border-white/10 pt-5 text-xs text-muted">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>
              <strong className="text-ink">{AUTHOR_CREDIT_DISPLAY}</strong> —{' '}
              {SADAQAH_JARIYAH_NOTICE}
            </p>
            <nav className="flex gap-4">
              <Link href="/privacy" className="hover:text-ink hover:underline">
                Privacy
              </Link>
              <Link href="/terms" className="hover:text-ink hover:underline">
                Terms
              </Link>
            </nav>
          </div>
        </footer>
      </main>
    </div>
  );
}
