'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { CompanionChrome } from '@/components/trackers/CompanionChrome';
import {
  FEEDBACK_TOPICS,
  FEEDBACK_TOPIC_LABELS,
  type FeedbackTopic,
} from '@/lib/feedback-topics';
import {
  AUTHOR_CREDIT_DISPLAY,
  SADAQAH_JARIYAH_NOTICE,
} from '@/lib/file-validation';

export function ContactFormClient() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState<FeedbackTopic>('feedback');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSuccessMsg('');
    setErrorMsg('');

    const trimmedName = name.trim();
    const trimmedMessage = message.trim();
    if (!trimmedName || trimmedName.length > 80) {
      setErrorMsg('Please enter your name (1–80 characters).');
      return;
    }
    if (trimmedMessage.length < 5 || trimmedMessage.length > 2000) {
      setErrorMsg('Message should be between 5 and 2000 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          email: email.trim() || undefined,
          topic,
          message: trimmedMessage,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        if (res.status === 429) {
          setErrorMsg(
            'Bahut jaldi messages bheje gaye. Thodi der baad dobara koshish karein.',
          );
        } else if (data.error === 'plain_text_only') {
          setErrorMsg(
            data.message ??
              'Please keep your message in plain text without links or HTML tags.',
          );
        } else if (data.error === 'invalid_input') {
          setErrorMsg('Please check your email format and message length.');
        } else {
          setErrorMsg(
            'Message bhejne mein masla aaya. Please try again shortly.',
          );
        }
        return;
      }

      setName('');
      setEmail('');
      setTopic('feedback');
      setMessage('');
      setSuccessMsg(
        data.message ?? 'Shukriya! Aapka message receive ho gaya hai.',
      );
    } catch {
      setErrorMsg('Network issue. Please try again shortly.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <CompanionChrome active="home">
      <section className="mt-6 max-w-2xl">
        <Link
          href="/library"
          className="text-xs text-muted underline underline-offset-4 hover:text-ink"
        >
          ← Back to Library
        </Link>
        <h1 className="mt-3 font-display text-3xl font-semibold text-ink sm:text-5xl">
          Contact &amp; Feedback
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Send content corrections, suggestions, bug reports, or du&apos;a
          requests. Messages are reviewed privately by @Propheticechoes and are
          never displayed publicly.
        </p>

        <div className="glass-card mt-5 rounded-[22px] p-5 sm:p-6">
          {successMsg ? (
            <p
              role="status"
              className="mb-4 rounded-xl border border-statusMint/35 bg-statusMint/10 px-4 py-3 text-sm text-statusMint"
            >
              {successMsg}
            </p>
          ) : null}
          {errorMsg ? (
            <p
              role="alert"
              className="mb-4 rounded-xl border border-amberBright/45 bg-amberBright/15 px-4 py-3 text-sm text-gold"
            >
              {errorMsg}
            </p>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="contact-name"
                  className="block text-xs font-medium text-muted"
                >
                  Name (required)
                </label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  minLength={1}
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name or initials"
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-white/15 bg-black/35 px-3.5 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-email"
                  className="block text-xs font-medium text-muted"
                >
                  Email (optional)
                </label>
                <input
                  id="contact-email"
                  type="email"
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-white/15 bg-black/35 px-3.5 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="contact-topic"
                className="block text-xs font-medium text-muted"
              >
                Topic
              </label>
              <select
                id="contact-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value as FeedbackTopic)}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-white/15 bg-[#1C1916] px-3.5 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
              >
                {FEEDBACK_TOPICS.map((t) => (
                  <option key={t} value={t}>
                    {FEEDBACK_TOPIC_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="contact-message"
                className="block text-xs font-medium text-muted"
              >
                Message (required, 5–2000 characters)
              </label>
              <textarea
                id="contact-message"
                required
                minLength={5}
                maxLength={2000}
                rows={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Share a correction, idea, or note..."
                className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/35 p-3.5 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs text-muted">
                Private review only — no public posting.
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-amberBright px-7 text-sm font-semibold text-amberInk transition-colors hover:bg-amberGlow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright disabled:opacity-60"
              >
                {submitting ? 'Sending...' : 'Send Message'}
              </button>
            </div>
          </form>
        </div>

        <div className="mt-5 rounded-[20px] border border-white/10 bg-black/25 p-4 text-xs leading-relaxed text-muted">
          <p className="font-semibold text-ink">{AUTHOR_CREDIT_DISPLAY}</p>
          <p className="mt-1">{SADAQAH_JARIYAH_NOTICE}</p>
        </div>
      </section>
    </CompanionChrome>
  );
}
