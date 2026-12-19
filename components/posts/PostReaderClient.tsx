'use client';

import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import { GeometricStarIcon } from '@/components/qirtas/icons';
import { parseCsv } from '@/lib/csv.mjs';
import { formatPostDate } from '@/lib/dates';
import {
  AUTHOR_CREDIT_DISPLAY,
  CONTENT_FORMAT_LABELS,
  POST_CATEGORY_LABELS,
  SADAQAH_JARIYAH_NOTICE,
  type ContentFormat,
  type PostCategory,
} from '@/lib/file-validation';
import { InlinePdfViewer } from './InlinePdfViewer';

type PostDetail = {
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
  inlineUrl: string;
  downloadUrl: string;
  coverUrl: string | null;
};

type ApprovedComment = {
  id: string;
  displayName: string;
  body: string;
  createdAt: string;
};

function InlineImageViewer({
  inlineUrl,
  alt,
}: {
  inlineUrl: string;
  alt: string;
}) {
  const [zoomed, setZoomed] = useState(false);
  return (
    <div className="glass-card overflow-hidden rounded-[22px] p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-xs text-muted">Image Viewer</span>
        <button
          type="button"
          onClick={() => setZoomed((v) => !v)}
          className="min-h-[38px] rounded-full border border-white/20 bg-black/30 px-4 text-xs font-medium text-ink hover:border-amberBright/60"
        >
          {zoomed ? 'Fit Width' : 'Zoom 150%'}
        </button>
      </div>
      <div className="overflow-auto rounded-xl bg-black/35 p-2 text-center">
        {/* Dynamic signed URL from local/Supabase storage */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={inlineUrl}
          alt={alt}
          className={`mx-auto rounded-lg transition-transform ${
            zoomed ? 'w-[150%] max-w-none' : 'max-h-[75vh] w-auto max-w-full'
          }`}
        />
      </div>
    </div>
  );
}

function InlineTextViewer({
  inlineUrl,
  isMarkdown,
}: {
  inlineUrl: string;
  isMarkdown: boolean;
}) {
  const [content, setContent] = useState<string | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let active = true;
    fetch(inlineUrl, { cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error('failed');
        return res.text();
      })
      .then((text) => {
        if (active) setContent(text);
      })
      .catch(() => {
        if (active) setErr('Could not load text content inline.');
      });
    return () => {
      active = false;
    };
  }, [inlineUrl]);

  if (err) {
    return (
      <div className="glass-card rounded-[22px] p-6 text-sm text-amberBright">
        {err}
      </div>
    );
  }
  if (content === null) {
    return (
      <div className="glass-card rounded-[22px] p-6 text-sm text-muted">
        Loading note...
      </div>
    );
  }

  // Strictly plain escaped React nodes — ZERO dangerouslySetInnerHTML / raw HTML
  const lines = content.split(/\r?\n/);
  return (
    <div
      data-testid="inline-text-viewer"
      className="glass-card rounded-[22px] p-5 sm:p-6"
    >
      {isMarkdown ? (
        <div className="space-y-2.5 text-sm leading-relaxed text-ink/95">
          {lines.map((line, i) => {
            const trimmed = line.trim();
            if (!trimmed) return <div key={i} className="h-2" />;
            if (trimmed.startsWith('### ')) {
              return (
                <h4
                  key={i}
                  className="pt-2 font-display text-xl font-semibold text-ink"
                >
                  {trimmed.slice(4)}
                </h4>
              );
            }
            if (trimmed.startsWith('## ')) {
              return (
                <h3
                  key={i}
                  className="pt-2 font-display text-2xl font-semibold text-ink"
                >
                  {trimmed.slice(3)}
                </h3>
              );
            }
            if (trimmed.startsWith('# ')) {
              return (
                <h2
                  key={i}
                  className="pt-1 font-display text-3xl font-semibold text-ink"
                >
                  {trimmed.slice(2)}
                </h2>
              );
            }
            if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
              return (
                <p key={i} className="pl-4">
                  • {trimmed.slice(2)}
                </p>
              );
            }
            return <p key={i}>{line}</p>;
          })}
        </div>
      ) : (
        <pre className="whitespace-pre-wrap break-words font-body text-sm leading-relaxed text-ink/95">
          {content}
        </pre>
      )}
    </div>
  );
}

function InlineCsvViewer({ inlineUrl }: { inlineUrl: string }) {
  const [parsed, setParsed] = useState<{
    headers: string[];
    records: Array<Record<string, string>>;
  } | null>(null);
  const [query, setQuery] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    let active = true;
    fetch(inlineUrl, { cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error('failed');
        return res.text();
      })
      .then((text) => {
        if (active) setParsed(parseCsv(text));
      })
      .catch(() => {
        if (active) setErr('Could not parse this CSV table inline.');
      });
    return () => {
      active = false;
    };
  }, [inlineUrl]);

  const filtered = useMemo(() => {
    if (!parsed) return [];
    const q = query.trim().toLowerCase();
    if (!q) return parsed.records;
    return parsed.records.filter((row) =>
      Object.values(row).some((v) => v.toLowerCase().includes(q)),
    );
  }, [parsed, query]);

  if (err) {
    return (
      <div className="glass-card rounded-[22px] p-6 text-sm text-amberBright">
        {err}
      </div>
    );
  }
  if (!parsed) {
    return (
      <div className="glass-card rounded-[22px] p-6 text-sm text-muted">
        Loading table...
      </div>
    );
  }

  return (
    <div
      data-testid="inline-csv-viewer"
      className="glass-card rounded-[22px] p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <label htmlFor="csv-search" className="sr-only">
            Search table rows
          </label>
          <input
            id="csv-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search rows..."
            className="min-h-[42px] w-full min-w-[220px] rounded-full border border-white/15 bg-black/35 px-4 text-xs text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
          />
        </div>
        <span className="text-xs tabular-nums text-muted">
          Showing {filtered.length} of {parsed.records.length} rows
        </span>
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-white/10">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="bg-black/40 text-gold">
            <tr>
              {parsed.headers.map((h) => (
                <th key={h} className="whitespace-nowrap px-3.5 py-2.5">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((row, idx) => (
              <tr key={idx} className="border-t border-white/10">
                {parsed.headers.map((h) => (
                  <td key={h} className="px-3.5 py-2.5 text-ink/90">
                    {row[h]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function PostReaderClient({ slug }: { slug: string }) {
  const [post, setPost] = useState<PostDetail | null>(null);
  const [comments, setComments] = useState<ApprovedComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [displayName, setDisplayName] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [commentNotice, setCommentNotice] = useState('');
  const [commentError, setCommentError] = useState('');

  const loadPost = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/posts/${slug}`, { cache: 'no-store' });
      if (res.status === 404) {
        setError('This post was not found or is not published.');
        return;
      }
      if (!res.ok) {
        setError('Could not load this post right now.');
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        post?: PostDetail;
        comments?: ApprovedComment[];
      };
      if (data.ok && data.post) {
        setPost(data.post);
        setComments(data.comments ?? []);
      }
    } catch {
      setError('Network error while loading this post.');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void loadPost();
  }, [loadPost]);

  async function handleToggleLike() {
    if (!post) return;
    const res = await fetch(`/api/posts/${post.slug}/like`, { method: 'POST' });
    if (!res.ok) return;
    const data = (await res.json()) as {
      ok?: boolean;
      liked?: boolean;
      likesCount?: number;
    };
    if (!data.ok) return;
    setPost((prev) =>
      prev
        ? {
            ...prev,
            likedByMe: Boolean(data.liked),
            likesCount: data.likesCount ?? prev.likesCount,
          }
        : prev,
    );
  }

  async function handleCommentSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!post) return;
    setSubmitting(true);
    setCommentNotice('');
    setCommentError('');
    try {
      const res = await fetch(`/api/posts/${post.slug}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName, body }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        if (data.error === 'plain_text_only') {
          setCommentError('Please write plain text only (no links or HTML).');
        } else if (data.error === 'rate_limited') {
          setCommentError(
            'Too many comments submitted recently. Please wait a few minutes.',
          );
        } else {
          setCommentError('Please check your name and comment and try again.');
        }
        return;
      }

      setDisplayName('');
      setBody('');
      setCommentNotice(
        data.message ?? 'Shukriya! Aapka comment review ke baad show hoga.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  const formatLabel = post
    ? (CONTENT_FORMAT_LABELS[post.contentFormat] ?? 'PDF')
    : 'PDF';

  return (
    <div className="min-h-screen w-full px-3 py-6 sm:px-6 lg:py-10">
      <main className="glass-shell mx-auto w-full max-w-[1100px] rounded-[28px] p-5 sm:p-8">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <Link
            href="/"
            className="flex items-center gap-2 font-display text-2xl font-semibold text-ink hover:text-amberBright"
          >
            <GeometricStarIcon className="h-5 w-5 text-gold" />
            Qirtas
          </Link>
          <Link
            href="/posts"
            className="inline-flex min-h-[42px] items-center rounded-full border border-white/15 px-4 text-xs font-medium text-ink hover:border-amberBright/60"
          >
            ← All Free Posts
          </Link>
        </header>

        {loading ? (
          <p className="py-16 text-center text-sm text-muted">
            Loading post...
          </p>
        ) : error || !post ? (
          <div className="glass-card mt-8 rounded-[22px] p-8 text-center">
            <p className="text-sm text-amberBright">
              {error || 'Post not found.'}
            </p>
            <Link
              href="/posts"
              className="mt-4 inline-flex min-h-[44px] items-center rounded-full bg-amberBright px-5 text-xs font-semibold text-amberInk"
            >
              Browse Free Library
            </Link>
          </div>
        ) : (
          <>
            <section className="mt-6">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full border border-white/15 bg-black/30 px-3 py-1 font-medium text-ink">
                  {POST_CATEGORY_LABELS[post.category]}
                </span>
                <span className="rounded-full border border-amberBright/45 bg-amberBright/15 px-3 py-1 font-semibold uppercase text-gold">
                  {formatLabel}
                </span>
                <span className="tabular-nums text-muted">
                  {formatPostDate(post.postDate)}
                </span>
                <span className="font-medium text-gold">
                  {AUTHOR_CREDIT_DISPLAY}
                </span>
              </div>

              <h1 className="mt-3 font-display text-3xl font-semibold text-ink sm:text-5xl">
                {post.title}
              </h1>
              <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
                {post.description}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <a
                  href={post.downloadUrl}
                  download={post.originalFilename}
                  className="inline-flex min-h-[48px] items-center rounded-full bg-amberBright px-6 text-sm font-semibold text-amberInk hover:bg-amberGlow"
                >
                  Download Free {formatLabel}
                </a>
                <button
                  type="button"
                  data-testid="reader-like-button"
                  aria-pressed={post.likedByMe}
                  onClick={handleToggleLike}
                  className={`inline-flex min-h-[48px] items-center gap-2 rounded-full border px-5 text-sm font-medium transition-colors ${
                    post.likedByMe
                      ? 'border-amberBright/60 bg-amberBright/20 text-amberBright'
                      : 'border-white/20 bg-black/25 text-ink hover:border-amberBright/60'
                  }`}
                >
                  <span aria-hidden="true">{post.likedByMe ? '♥' : '♡'}</span>
                  <span
                    data-testid="reader-like-count"
                    className="tabular-nums"
                  >
                    {post.likesCount}
                  </span>
                  <span>{post.likedByMe ? 'Liked' : 'Like'}</span>
                </button>
              </div>
            </section>

            <section className="mt-6" aria-label="Inline post viewer">
              {post.contentFormat === 'image' ? (
                <InlineImageViewer
                  inlineUrl={post.inlineUrl}
                  alt={post.title}
                />
              ) : post.contentFormat === 'text' ? (
                <InlineTextViewer
                  inlineUrl={post.inlineUrl}
                  isMarkdown={post.originalFilename
                    .toLowerCase()
                    .endsWith('.md')}
                />
              ) : post.contentFormat === 'csv' ? (
                <InlineCsvViewer inlineUrl={post.inlineUrl} />
              ) : (
                <InlinePdfViewer
                  inlineUrl={post.inlineUrl}
                  downloadUrl={post.downloadUrl}
                  filename={post.originalFilename}
                  initialPageCount={post.pageCount}
                />
              )}
            </section>

            <p className="mt-4 rounded-2xl border border-white/10 bg-black/25 px-4 py-3 text-center text-xs text-muted">
              <strong className="text-ink">{AUTHOR_CREDIT_DISPLAY}</strong> —{' '}
              {SADAQAH_JARIYAH_NOTICE}
            </p>

            {/* Comments Section */}
            <section
              id="comments"
              aria-labelledby="comments-heading"
              className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12"
            >
              <div className="lg:col-span-5">
                <form
                  onSubmit={handleCommentSubmit}
                  className="glass-card rounded-[22px] p-5"
                >
                  <h2
                    id="comments-heading"
                    className="font-display text-2xl font-semibold text-ink"
                  >
                    Leave a Comment
                  </h2>
                  <p className="mt-1 text-xs text-muted">
                    Plain text only. Comments are reviewed before appearing
                    publicly.
                  </p>

                  <label
                    htmlFor="comment-name"
                    className="mt-4 block text-xs font-medium text-muted"
                  >
                    Display name
                  </label>
                  <input
                    id="comment-name"
                    type="text"
                    required
                    minLength={1}
                    maxLength={50}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your first name or nickname"
                    className="mt-1.5 min-h-[46px] w-full rounded-xl border border-white/15 bg-black/35 px-3 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
                  />

                  <label
                    htmlFor="comment-body"
                    className="mt-3 block text-xs font-medium text-muted"
                  >
                    Comment
                  </label>
                  <textarea
                    id="comment-body"
                    rows={4}
                    required
                    minLength={2}
                    maxLength={600}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Share a kind note, du'a, or feedback..."
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/35 p-3 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
                  />

                  <button
                    type="submit"
                    disabled={submitting}
                    className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-amberBright px-6 text-sm font-semibold text-amberInk hover:bg-amberGlow disabled:opacity-60"
                  >
                    {submitting ? 'Submitting...' : 'Submit Comment'}
                  </button>

                  {commentNotice ? (
                    <p
                      role="status"
                      className="mt-3 text-xs leading-relaxed text-statusMint"
                    >
                      {commentNotice}
                    </p>
                  ) : null}
                  {commentError ? (
                    <p role="alert" className="mt-3 text-xs text-amberBright">
                      {commentError}
                    </p>
                  ) : null}
                </form>
              </div>

              <div className="lg:col-span-7">
                <div className="glass-card rounded-[22px] p-5">
                  <h3 className="font-display text-2xl font-semibold text-ink">
                    Approved Comments ({comments.length})
                  </h3>

                  {comments.length === 0 ? (
                    <p className="mt-3 text-sm text-muted">
                      No approved comments yet. Be the first to leave a kind
                      note.
                    </p>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {comments.map((c) => (
                        <article
                          key={c.id}
                          className="rounded-2xl border border-white/10 bg-black/25 p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-ink">
                              {c.displayName}
                            </span>
                            <span className="text-muted">
                              {new Date(c.createdAt).toLocaleDateString(
                                'en-IN',
                                {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                },
                              )}
                            </span>
                          </div>
                          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink/90">
                            {c.body}
                          </p>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>
          </>
        )}

        <footer className="mt-10 border-t border-white/10 pt-5 text-xs text-muted">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{AUTHOR_CREDIT_DISPLAY}</span>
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
