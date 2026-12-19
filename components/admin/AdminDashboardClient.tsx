'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { formatPostDate } from '@/lib/dates';
import {
  FEEDBACK_TOPIC_LABELS,
  type FeedbackTopic,
} from '@/lib/feedback-topics';
import {
  CONTENT_FORMAT_LABELS,
  MAX_POST_PDF_BYTES,
  POST_CATEGORIES,
  POST_CATEGORY_LABELS,
  type ContentFormat,
  type PostCategory,
  type PostStatus,
} from '@/lib/file-validation';
import { createBrowserSupabaseClient } from '@/lib/supabase/browser';

type AdminPost = {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: PostCategory;
  content_format: ContentFormat;
  post_date: string;
  original_filename: string;
  file_size_bytes: number;
  page_count: number | null;
  status: PostStatus;
  likes_count: number;
  comments_count: number;
};

type AdminComment = {
  id: string;
  post_id: string;
  display_name: string;
  body: string;
  status: string;
  created_at: string;
  planner_posts: { title: string; slug: string; post_date: string } | null;
};

type AdminFeedback = {
  id: string;
  name: string;
  email: string | null;
  topic: FeedbackTopic;
  message: string;
  status: 'new' | 'read' | 'archived';
  created_at: string;
  updated_at: string;
};

type AdminDashboardClientProps = {
  adminEmail: string | null;
  defaultPostDate: string;
  storageDriver?: 'local' | 'r2' | 'supabase';
};

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function AdminDashboardClient({
  adminEmail,
  defaultPostDate,
  storageDriver = 'local',
}: AdminDashboardClientProps) {
  const router = useRouter();
  const [posts, setPosts] = useState<AdminPost[]>([]);
  const [comments, setComments] = useState<AdminComment[]>([]);
  const [commentFilter, setCommentFilter] = useState<
    'pending' | 'approved' | 'all'
  >('pending');
  const [feedbackItems, setFeedbackItems] = useState<AdminFeedback[]>([]);
  const [feedbackFilter, setFeedbackFilter] = useState<
    'new' | 'read' | 'archived' | 'all'
  >('new');
  const [confirmDeleteFeedbackId, setConfirmDeleteFeedbackId] = useState<
    string | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Upload form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<PostCategory>('daily_pdf');
  const [postDate, setPostDate] = useState(defaultPostDate);
  const [publishNow, setPublishNow] = useState(true);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDate, setEditDate] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [postsRes, commentsRes, feedbackRes] = await Promise.all([
        fetch('/api/admin/posts', { cache: 'no-store' }),
        fetch(`/api/admin/comments?status=${commentFilter}`, {
          cache: 'no-store',
        }),
        fetch(`/api/admin/feedback?status=${feedbackFilter}`, {
          cache: 'no-store',
        }),
      ]);
      if (
        postsRes.status === 401 ||
        postsRes.status === 403 ||
        feedbackRes.status === 401 ||
        feedbackRes.status === 403
      ) {
        router.replace('/admin/login');
        return;
      }
      const postsJson = (await postsRes.json()) as {
        ok?: boolean;
        posts?: AdminPost[];
      };
      const commentsJson = (await commentsRes.json()) as {
        ok?: boolean;
        comments?: AdminComment[];
      };
      const feedbackJson = (await feedbackRes.json()) as {
        ok?: boolean;
        messages?: AdminFeedback[];
      };
      if (postsJson.ok && postsJson.posts) setPosts(postsJson.posts);
      if (commentsJson.ok && commentsJson.comments) {
        setComments(commentsJson.comments);
      }
      if (feedbackJson.ok && feedbackJson.messages) {
        setFeedbackItems(feedbackJson.messages);
      }
    } catch {
      setError('Failed to load admin data.');
    } finally {
      setLoading(false);
    }
  }, [commentFilter, feedbackFilter, router]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function uploadDirectToSupabase(file: File, isCover: boolean) {
    const targetRes = await fetch('/api/admin/posts/upload-target', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: file.name,
        fileSizeBytes: file.size,
        postDate,
        isCover,
      }),
    });
    const targetData = (await targetRes.json()) as {
      ok?: boolean;
      error?: string;
      details?: string;
      storageKey?: string;
      token?: string;
      bucket?: string;
      contentType?: string;
    };
    if (
      !targetRes.ok ||
      !targetData.ok ||
      !targetData.storageKey ||
      !targetData.token ||
      !targetData.bucket
    ) {
      throw new Error(
        targetData.details ??
          targetData.error ??
          'Could not prepare direct upload URL.',
      );
    }

    const supabase = createBrowserSupabaseClient();
    const { error: uploadErr } = await supabase.storage
      .from(targetData.bucket)
      .uploadToSignedUrl(targetData.storageKey, targetData.token, file, {
        contentType: targetData.contentType || file.type || undefined,
      });
    if (uploadErr) {
      throw new Error(`Storage upload failed: ${uploadErr.message}`);
    }
    return targetData.storageKey;
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    setNotice('');
    setError('');

    if (!pdfFile) {
      setError('Please choose a file to upload.');
      return;
    }
    if (pdfFile.size > MAX_POST_PDF_BYTES) {
      setError('File exceeds the 35 MB limit.');
      return;
    }

    setUploading(true);
    try {
      let res: Response;
      if (storageDriver === 'supabase') {
        const storageKey = await uploadDirectToSupabase(pdfFile, false);
        const coverStorageKey = coverFile
          ? await uploadDirectToSupabase(coverFile, true)
          : null;
        res = await fetch('/api/admin/posts/finalize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            storageKey,
            coverStorageKey,
            originalFilename: pdfFile.name,
            title,
            description,
            category,
            postDate,
            status: publishNow ? 'published' : 'draft',
          }),
        });
      } else {
        const fd = new FormData();
        fd.set('title', title);
        fd.set('description', description);
        fd.set('category', category);
        fd.set('postDate', postDate);
        fd.set('status', publishNow ? 'published' : 'draft');
        fd.set('file', pdfFile);
        if (coverFile) fd.set('cover', coverFile);
        res = await fetch('/api/admin/posts', { method: 'POST', body: fd });
      }

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        details?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.details ?? data.error ?? 'Upload failed.');
        return;
      }

      setTitle('');
      setDescription('');
      setPdfFile(null);
      setCoverFile(null);
      setPostDate(defaultPostDate);
      formEl.reset();
      setNotice('File uploaded and saved successfully.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function handleStatusToggle(post: AdminPost, status: PostStatus) {
    setError('');
    setNotice('');
    const res = await fetch(`/api/admin/posts/${post.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      setError('Failed to update post status.');
      return;
    }
    setNotice(`Updated "${post.title}" to ${status}.`);
    await loadData();
  }

  async function handleSaveEdit(postId: string) {
    setError('');
    setNotice('');
    const res = await fetch(`/api/admin/posts/${postId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: editTitle, postDate: editDate }),
    });
    if (!res.ok) {
      setError('Failed to save post edits.');
      return;
    }
    setEditingId(null);
    setNotice('Post updated.');
    await loadData();
  }

  async function handleDelete(post: AdminPost) {
    setError('');
    setNotice('');
    const res = await fetch(`/api/admin/posts/${post.id}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      setError('Failed to delete post.');
      return;
    }
    setNotice(`Deleted "${post.title}".`);
    await loadData();
  }

  async function handleModerate(
    commentId: string,
    status: 'approved' | 'rejected' | 'hidden',
  ) {
    setError('');
    setNotice('');
    const res = await fetch(`/api/admin/comments/${commentId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      setError('Failed to moderate comment.');
      return;
    }
    setNotice(`Comment marked as ${status}.`);
    await loadData();
  }

  async function handleFeedbackStatus(
    feedbackId: string,
    status: 'new' | 'read' | 'archived',
  ) {
    setError('');
    setNotice('');
    const res = await fetch(`/api/admin/feedback/${feedbackId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.status === 401 || res.status === 403) {
      router.replace('/admin/login');
      return;
    }
    if (!res.ok) {
      setError('Failed to update feedback status.');
      return;
    }
    setNotice(`Feedback marked as ${status}.`);
    await loadData();
  }

  async function handleDeleteFeedback(feedbackId: string) {
    setError('');
    setNotice('');
    const res = await fetch(`/api/admin/feedback/${feedbackId}`, {
      method: 'DELETE',
    });
    if (res.status === 401 || res.status === 403) {
      router.replace('/admin/login');
      return;
    }
    if (!res.ok) {
      setError('Failed to delete feedback.');
      return;
    }
    setConfirmDeleteFeedbackId(null);
    setNotice('Feedback permanently deleted.');
    await loadData();
  }

  async function handleSignOut() {
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut();
    router.replace('/admin/login');
    router.refresh();
  }

  return (
    <main className="mx-auto w-full max-w-[1160px] px-4 py-6 sm:px-6 sm:py-10">
      <div className="glass-shell rounded-[28px] p-5 sm:p-8">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-muted">
              Qirtas Admin Console • aal2 MFA Verified
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold text-ink">
              Planner Uploads &amp; Moderation
            </h1>
            {adminEmail ? (
              <p className="mt-0.5 text-xs text-muted">{adminEmail}</p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/posts"
              className="inline-flex min-h-[44px] items-center rounded-full border border-white/15 px-4 text-xs font-medium text-ink hover:border-amberBright/60"
            >
              View Public Feed
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex min-h-[44px] items-center rounded-full border border-white/15 px-4 text-xs font-medium text-muted hover:text-ink"
            >
              Sign out
            </button>
          </div>
        </header>

        {notice ? (
          <p
            role="status"
            className="mt-4 rounded-xl border border-statusMint/30 bg-statusMint/10 px-4 py-2.5 text-xs text-statusMint"
          >
            {notice}
          </p>
        ) : null}
        {error ? (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-amberBright/40 bg-amberBright/10 px-4 py-2.5 text-xs text-amberBright"
          >
            {error}
          </p>
        ) : null}

        {/* Upload Form */}
        <section
          aria-labelledby="upload-pdf-heading"
          className="glass-card mt-6 rounded-[22px] p-5"
        >
          <h2
            id="upload-pdf-heading"
            className="font-display text-2xl font-semibold text-ink"
          >
            Upload Date-Wise File
          </h2>
          <p className="mt-1 text-xs text-muted">
            Safe formats: PDF (35 MB), PNG/JPG/WebP (10 MB), TXT/MD/CSV (2 MB).
            Stored by IST date (default: {defaultPostDate}).
          </p>
          <p className="mt-1 text-xs text-gold">
            Word/Excel/PPT file ko Export → PDF (ya table ke liye CSV) karke
            upload karein taaki formatting har phone par sahi dikhe.
          </p>

          <form
            onSubmit={handleUpload}
            className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2"
          >
            <div>
              <label
                htmlFor="post-title"
                className="block text-xs font-medium text-muted"
              >
                Title
              </label>
              <input
                id="post-title"
                type="text"
                required
                minLength={3}
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Daily Ramadan Sheet — Day 1"
                className="mt-1.5 min-h-[46px] w-full rounded-xl border border-white/15 bg-black/35 px-3 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="post-date"
                  className="block text-xs font-medium text-muted"
                >
                  Post date (IST)
                </label>
                <input
                  id="post-date"
                  type="date"
                  required
                  value={postDate}
                  onChange={(e) => setPostDate(e.target.value)}
                  className="mt-1.5 min-h-[46px] w-full rounded-xl border border-white/15 bg-black/35 px-3 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
                />
              </div>

              <div>
                <label
                  htmlFor="post-category"
                  className="block text-xs font-medium text-muted"
                >
                  Category
                </label>
                <select
                  id="post-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as PostCategory)}
                  className="mt-1.5 min-h-[46px] w-full rounded-xl border border-white/15 bg-[#1C1916] px-3 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
                >
                  {POST_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {POST_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="post-description"
                className="block text-xs font-medium text-muted"
              >
                Description
              </label>
              <textarea
                id="post-description"
                rows={2}
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short summary for readers..."
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/35 p-3 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
              />
            </div>

            <div>
              <label
                htmlFor="post-pdf-file"
                className="block text-xs font-medium text-muted"
              >
                File (PDF / Image / TXT / MD / CSV)
              </label>
              <input
                id="post-pdf-file"
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md,.csv"
                required
                onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
                className="mt-1.5 block w-full text-xs text-muted file:mr-3 file:rounded-full file:border-0 file:bg-amberBright file:px-4 file:py-2 file:text-xs file:font-semibold file:text-amberInk"
              />
            </div>

            <div>
              <label
                htmlFor="post-cover-file"
                className="block text-xs font-medium text-muted"
              >
                Cover thumbnail (optional PNG/JPEG/WebP, max 3 MB)
              </label>
              <input
                id="post-cover-file"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)}
                className="mt-1.5 block w-full text-xs text-muted file:mr-3 file:rounded-full file:border file:border-white/15 file:bg-white/10 file:px-4 file:py-2 file:text-xs file:font-medium file:text-ink"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 md:col-span-2">
              <label className="inline-flex items-center gap-2 text-xs text-ink">
                <input
                  type="checkbox"
                  checked={publishNow}
                  onChange={(e) => setPublishNow(e.target.checked)}
                  className="h-4 w-4 accent-amberBright"
                />
                Publish immediately to /posts
              </label>

              <button
                type="submit"
                disabled={uploading}
                className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-amberBright px-7 text-sm font-semibold text-amberInk transition-colors hover:bg-amberGlow disabled:opacity-60"
              >
                {uploading ? 'Uploading...' : 'Upload PDF'}
              </button>
            </div>
          </form>
        </section>

        {/* Uploaded PDFs Table */}
        <section
          aria-labelledby="posts-table-heading"
          className="glass-card mt-6 rounded-[22px] p-5"
        >
          <h2
            id="posts-table-heading"
            className="font-display text-2xl font-semibold text-ink"
          >
            Uploaded PDFs ({posts.length})
          </h2>

          {loading ? (
            <p className="mt-3 text-xs text-muted">Loading...</p>
          ) : posts.length === 0 ? (
            <p className="mt-3 text-xs text-muted">No posts uploaded yet.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-white/15 text-muted">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Title &amp; File</th>
                    <th className="py-2 pr-3">Category</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Stats</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {posts.map((post) => (
                    <tr
                      key={post.id}
                      className="border-b border-white/10 align-top"
                    >
                      <td className="whitespace-nowrap py-3 pr-3 tabular-nums text-ink">
                        {editingId === post.id ? (
                          <input
                            type="date"
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            className="rounded-lg border border-white/15 bg-black/40 px-2 py-1 text-xs text-ink"
                          />
                        ) : (
                          formatPostDate(post.post_date)
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        {editingId === post.id ? (
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="w-full rounded-lg border border-white/15 bg-black/40 px-2 py-1 text-xs text-ink"
                          />
                        ) : (
                          <>
                            <p className="font-semibold text-ink">
                              {post.title}
                            </p>
                            <p className="mt-0.5 text-muted">
                              <span className="mr-1.5 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-gold">
                                {CONTENT_FORMAT_LABELS[post.content_format] ??
                                  'PDF'}
                              </span>
                              {post.original_filename} •{' '}
                              {formatBytes(post.file_size_bytes)}
                              {post.page_count ? ` • ${post.page_count}p` : ''}
                            </p>
                          </>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-muted">
                        {POST_CATEGORY_LABELS[post.category]}
                      </td>
                      <td className="py-3 pr-3">
                        <span className="rounded-full border border-white/15 bg-black/30 px-2.5 py-0.5 capitalize text-ink">
                          {post.status}
                        </span>
                      </td>
                      <td className="whitespace-nowrap py-3 pr-3 tabular-nums text-muted">
                        {post.likes_count} likes • {post.comments_count}{' '}
                        approved
                      </td>
                      <td className="whitespace-nowrap py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {editingId === post.id ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleSaveEdit(post.id)}
                                className="rounded-full bg-amberBright px-3 py-1 font-semibold text-amberInk"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="rounded-full border border-white/15 px-3 py-1 text-muted"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              {post.status === 'published' ? (
                                <Link
                                  href={`/posts/${post.slug}`}
                                  className="rounded-full border border-white/15 px-2.5 py-1 text-ink hover:border-amberBright/60"
                                >
                                  View
                                </Link>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(post.id);
                                  setEditTitle(post.title);
                                  setEditDate(post.post_date);
                                }}
                                className="rounded-full border border-white/15 px-2.5 py-1 text-muted hover:text-ink"
                              >
                                Edit
                              </button>
                              {post.status !== 'published' ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleStatusToggle(post, 'published')
                                  }
                                  className="rounded-full bg-amberBright px-2.5 py-1 font-semibold text-amberInk"
                                >
                                  Publish
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleStatusToggle(post, 'archived')
                                  }
                                  className="rounded-full border border-white/15 px-2.5 py-1 text-muted hover:text-ink"
                                >
                                  Archive
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDelete(post)}
                                className="rounded-full border border-amberBright/40 px-2.5 py-1 text-amberBright hover:bg-amberBright/15"
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Comment Moderation Queue */}
        <section
          aria-labelledby="comments-mod-heading"
          className="glass-card mt-6 rounded-[22px] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="comments-mod-heading"
              className="font-display text-2xl font-semibold text-ink"
            >
              Comment Moderation
            </h2>
            <div className="flex gap-1.5">
              {(['pending', 'approved', 'all'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setCommentFilter(tab)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium capitalize ${
                    commentFilter === tab
                      ? 'bg-amberBright text-amberInk'
                      : 'border border-white/15 text-muted hover:text-ink'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {comments.length === 0 ? (
            <p className="mt-3 text-xs text-muted">
              No comments in this queue.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {comments.map((c) => (
                <article
                  key={c.id}
                  className="rounded-2xl border border-white/10 bg-black/25 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-ink">
                      {c.display_name}{' '}
                      <span className="font-normal text-muted">
                        on {c.planner_posts?.title ?? 'Post'} • {c.status}
                      </span>
                    </p>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleModerate(c.id, 'approved')}
                        className="rounded-full bg-amberBright px-3 py-1 text-xs font-semibold text-amberInk"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleModerate(c.id, 'rejected')}
                        className="rounded-full border border-white/15 px-3 py-1 text-xs text-muted hover:text-ink"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => handleModerate(c.id, 'hidden')}
                        className="rounded-full border border-amberBright/40 px-3 py-1 text-xs text-amberBright"
                      >
                        Hide
                      </button>
                    </div>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-ink/90">
                    {c.body}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Feedback Inbox */}
        <section
          aria-labelledby="feedback-inbox-heading"
          className="glass-card mt-6 rounded-[22px] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="feedback-inbox-heading"
              className="font-display text-2xl font-semibold text-ink"
            >
              Feedback Inbox
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {(['new', 'read', 'archived', 'all'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFeedbackFilter(tab)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium capitalize ${
                    feedbackFilter === tab
                      ? 'bg-amberBright text-amberInk'
                      : 'border border-white/15 text-muted hover:text-ink'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {feedbackItems.length === 0 ? (
            <p className="mt-3 text-xs text-muted">
              No feedback messages in this filter.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {feedbackItems.map((item) => (
                <article
                  key={item.id}
                  className="rounded-2xl border border-white/10 bg-black/25 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs">
                      <p className="font-semibold text-ink">
                        {item.name}{' '}
                        <span className="font-normal text-muted">
                          • {FEEDBACK_TOPIC_LABELS[item.topic]} • {item.status}
                        </span>
                      </p>
                      {item.email ? (
                        <p className="mt-0.5 text-muted">{item.email}</p>
                      ) : (
                        <p className="mt-0.5 text-muted">
                          Anonymous (no email)
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {item.status !== 'read' ? (
                        <button
                          type="button"
                          onClick={() => handleFeedbackStatus(item.id, 'read')}
                          className="rounded-full bg-amberBright px-3 py-1 text-xs font-semibold text-amberInk"
                        >
                          Mark Read
                        </button>
                      ) : null}
                      {item.status !== 'archived' ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleFeedbackStatus(item.id, 'archived')
                          }
                          className="rounded-full border border-white/15 px-3 py-1 text-xs text-muted hover:text-ink"
                        >
                          Archive
                        </button>
                      ) : null}
                      {item.status !== 'new' ? (
                        <button
                          type="button"
                          onClick={() => handleFeedbackStatus(item.id, 'new')}
                          className="rounded-full border border-amberBright/40 px-3 py-1 text-xs text-amberBright"
                        >
                          Reopen
                        </button>
                      ) : null}
                      {confirmDeleteFeedbackId === item.id ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleDeleteFeedback(item.id)}
                            className="rounded-full bg-amberBright px-3 py-1 text-xs font-semibold text-amberInk"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFeedbackId(null)}
                            className="rounded-full border border-white/15 px-3 py-1 text-xs text-muted hover:text-ink"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteFeedbackId(item.id)}
                          className="rounded-full border border-amberBright/40 px-3 py-1 text-xs text-amberBright hover:bg-amberBright/15"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-ink/90">
                    {item.message}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
