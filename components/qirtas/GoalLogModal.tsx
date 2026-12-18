'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  exportProgressJson,
  importProgressJson,
  type QirtasProgress,
} from '@/lib/progress-store';
import { CloseIcon } from './icons';

type GoalLogModalProps = {
  open: boolean;
  progress: QirtasProgress;
  onClose: () => void;
  onSave: (next: QirtasProgress) => void;
  onReset: () => void;
};

export function GoalLogModal({
  open,
  progress,
  onClose,
  onSave,
  onReset,
}: GoalLogModalProps) {
  const [salahToday, setSalahToday] = useState(progress.salahToday);
  const [juzCompleted, setJuzCompleted] = useState(progress.juzCompleted);
  const [importText, setImportText] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setSalahToday(progress.salahToday);
    setJuzCompleted(progress.juzCompleted);
    setNotice('');
    setError('');
  }, [open, progress]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const updatedWeek = progress.week.map((entry, idx) =>
      idx === progress.week.length - 1
        ? { ...entry, salah: salahToday }
        : entry,
    );
    onSave({
      ...progress,
      salahToday,
      juzCompleted,
      week: updatedWeek,
    });
    onClose();
  }

  function handleExport() {
    const json = exportProgressJson(progress);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'qirtas-progress.json';
    a.click();
    URL.revokeObjectURL(url);
    setNotice('Exported qirtas-progress.json from this device.');
    setError('');
  }

  function handleImport() {
    try {
      const imported = importProgressJson(importText);
      onSave(imported);
      setImportText('');
      setNotice('Imported progress into localStorage.');
      setError('');
    } catch {
      setError('Invalid JSON format. Please paste a valid Qirtas export.');
      setNotice('');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="goal-modal-title"
        className="glass-shell w-full max-w-[440px] rounded-[24px] p-6"
      >
        <div className="flex items-center justify-between gap-2">
          <h2
            id="goal-modal-title"
            className="font-display text-2xl font-semibold text-ink"
          >
            Log Device Progress
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close goal log modal"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-1 text-xs text-muted">
          Saved only in this browser&apos;s localStorage — never uploaded.
        </p>

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="goal-salah-input"
              className="flex items-center justify-between text-sm font-medium text-ink"
            >
              <span>Daily Salah completed</span>
              <span className="tabular-nums text-amberBright">
                {salahToday} / 5
              </span>
            </label>
            <input
              id="goal-salah-input"
              type="range"
              min={0}
              max={5}
              step={1}
              value={salahToday}
              onChange={(e) => setSalahToday(Number(e.target.value))}
              className="mt-2 h-2 w-full cursor-pointer accent-amberBright"
            />
          </div>

          <div>
            <label
              htmlFor="goal-juz-input"
              className="flex items-center justify-between text-sm font-medium text-ink"
            >
              <span>Quran Juz completed</span>
              <span className="tabular-nums text-statusTeal">
                {juzCompleted} / 30
              </span>
            </label>
            <input
              id="goal-juz-input"
              type="range"
              min={0}
              max={30}
              step={1}
              value={juzCompleted}
              onChange={(e) => setJuzCompleted(Number(e.target.value))}
              className="mt-2 h-2 w-full cursor-pointer accent-statusTeal"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-full bg-amberBright px-5 text-sm font-semibold text-amberInk transition-colors hover:bg-amberGlow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright"
            >
              Save Progress
            </button>
            <button
              type="button"
              onClick={() => {
                onReset();
                setSalahToday(0);
                setJuzCompleted(0);
                setNotice('Progress reset to zero on this device.');
                setError('');
              }}
              className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-white/15 px-4 text-xs font-medium text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
            >
              Reset
            </button>
          </div>
        </form>

        <div className="mt-5 border-t border-white/10 pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted">
              Backup &amp; Restore JSON
            </span>
            <button
              type="button"
              onClick={handleExport}
              className="rounded-full border border-white/15 px-3 py-1.5 text-xs font-medium text-ink hover:border-amberBright/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
            >
              Export JSON
            </button>
          </div>

          <label htmlFor="goal-import-json" className="sr-only">
            Paste exported progress JSON
          </label>
          <textarea
            id="goal-import-json"
            rows={2}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder="Paste exported JSON here to restore..."
            className="mt-2 w-full rounded-xl border border-white/15 bg-black/30 p-2.5 text-xs text-ink placeholder:text-muted/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
          />
          <button
            type="button"
            onClick={handleImport}
            disabled={!importText.trim()}
            className="mt-2 min-h-[38px] rounded-full border border-white/15 px-4 text-xs font-medium text-ink hover:border-amberBright/60 disabled:opacity-50"
          >
            Import JSON
          </button>

          {notice ? (
            <p role="status" className="mt-2 text-xs text-statusMint">
              {notice}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="mt-2 text-xs text-amberBright">
              {error}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
