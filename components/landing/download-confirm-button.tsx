'use client';

import { useState } from 'react';

type DownloadConfirmButtonProps = {
  token: string;
};

type DownloadResponse =
  | {
      ok: true;
      url: string;
      filename: string;
      expiresInSeconds: number;
      remainingDownloads: number;
    }
  | { error: string };

const ERROR_MESSAGES: Record<string, string> = {
  invalid_token: 'This download link is invalid or could not be found.',
  token_expired: 'This download link has expired. Please request a fresh link.',
  token_exhausted:
    'This download link has reached its maximum number of downloads.',
  rate_limited: 'Too many requests. Please wait a moment and try again.',
  download_unavailable:
    'Downloads are temporarily unavailable. Please try again shortly.',
};

export function DownloadConfirmButton({ token }: DownloadConfirmButtonProps) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    'idle',
  );
  const [message, setMessage] = useState<string>('');
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);

  async function handleConfirm() {
    setStatus('loading');
    setMessage('');
    setDownloadUrl(null);

    try {
      const response = await fetch('/api/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const data = (await response.json()) as DownloadResponse;

      if (!response.ok || !('ok' in data) || !data.ok) {
        const code = 'error' in data ? data.error : 'download_unavailable';
        setStatus('error');
        setMessage(ERROR_MESSAGES[code] ?? ERROR_MESSAGES.download_unavailable);
        return;
      }

      setStatus('ready');
      setDownloadUrl(data.url);
      setMessage(
        `Link ready (${data.remainingDownloads} download${data.remainingDownloads === 1 ? '' : 's'} remaining).`,
      );
      window.location.assign(data.url);
    } catch {
      setStatus('error');
      setMessage(ERROR_MESSAGES.download_unavailable);
    }
  }

  return (
    <div className="mt-8 flex flex-col items-center gap-4">
      <button
        type="button"
        onClick={handleConfirm}
        disabled={status === 'loading'}
        className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-amberBright px-8 py-3 font-body text-sm font-semibold text-amberInk transition-colors hover:bg-amberGlow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright disabled:cursor-not-allowed disabled:opacity-60"
      >
        {status === 'loading' ? 'Preparing download...' : 'Download Planner'}
      </button>

      {status === 'ready' && downloadUrl ? (
        <p className="text-sm text-muted">
          {message}{' '}
          <a
            href={downloadUrl}
            className="text-statusMint underline underline-offset-4 hover:text-ink"
          >
            Click here if it did not start.
          </a>
        </p>
      ) : null}

      {status === 'error' && message ? (
        <p role="alert" className="text-sm text-amberBright">
          {message}
        </p>
      ) : null}
    </div>
  );
}
