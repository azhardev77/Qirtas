'use client';

import { useEffect, useState } from 'react';
import guides from '@/data/content/guides.json';
import { getTodayIST } from '@/lib/dates';
import {
  createDefaultCompanionState,
  createDefaultProgress,
  exportFullBackupJson,
  importFullBackupJson,
  loadCompanionState,
  loadProgress,
  saveCompanionState,
  type QirtasCompanionState,
  type QirtasProgress,
} from '@/lib/progress-store';
import { CompanionChrome } from './CompanionChrome';

export function JournalClient() {
  const [todayDate, setTodayDate] = useState('2026-12-19');
  const [progress, setProgress] = useState<QirtasProgress>(() =>
    createDefaultProgress(),
  );
  const [state, setState] = useState<QirtasCompanionState>(() =>
    createDefaultCompanionState(),
  );
  const [shukrText, setShukrText] = useState('');
  const [tawbahPrompt, setTawbahPrompt] = useState(guides.tawbahPrompts[0]);
  const [tawbahNote, setTawbahNote] = useState('');
  const [importText, setImportText] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setTodayDate(getTodayIST());
    setProgress(loadProgress());
    setState(loadCompanionState());
  }, []);

  function update(
    updater: (prev: QirtasCompanionState) => QirtasCompanionState,
  ) {
    setState((prev) => saveCompanionState(updater(prev)));
  }

  function handleExport() {
    const json = exportFullBackupJson(progress, state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qirtas-backup-${todayDate}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice('Exported full local backup JSON.');
    setError('');
  }

  function handleImport() {
    try {
      const restored = importFullBackupJson(importText);
      setProgress(restored.progress);
      setState(restored.companion);
      setImportText('');
      setNotice('Backup restored into this browser’s localStorage.');
      setError('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Invalid backup JSON format.',
      );
      setNotice('');
    }
  }

  return (
    <CompanionChrome active="journal">
      <section className="mt-6">
        <h1 className="font-display text-3xl font-semibold text-ink sm:text-5xl">
          Shukr &amp; Tawbah Journal
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Data sirf is device par save hota hai. Never uploaded to any server.
        </p>

        <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Gratitude (Shukr) */}
          <section className="glass-card rounded-[22px] p-5">
            <h2 className="font-display text-2xl font-semibold text-ink">
              Gratitude (Shukr)
            </h2>
            <label
              htmlFor="shukr-input"
              className="mt-2 block text-xs text-muted"
            >
              Alhamdulillah — write today&apos;s gratitude note
            </label>
            <textarea
              id="shukr-input"
              rows={3}
              value={shukrText}
              onChange={(e) => setShukrText(e.target.value)}
              placeholder="Three small blessings today..."
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/35 p-3 text-sm text-ink"
            />
            <button
              type="button"
              onClick={() => {
                if (!shukrText.trim()) return;
                update((prev) => ({
                  ...prev,
                  shukrEntries: [
                    {
                      id: `shk-${Date.now()}`,
                      date: todayDate,
                      text: shukrText.trim(),
                    },
                    ...prev.shukrEntries,
                  ],
                }));
                setShukrText('');
                setNotice('Saved Shukr note locally.');
              }}
              className="mt-3 min-h-[48px] rounded-full bg-amberBright px-6 text-sm font-semibold text-amberInk hover:bg-amberGlow"
            >
              Save Shukr Note
            </button>

            <ul className="mt-4 space-y-2">
              {state.shukrEntries.map((entry) => (
                <li
                  key={entry.id}
                  data-testid="shukr-entry"
                  className="rounded-xl border border-white/10 bg-black/25 p-3 text-xs text-ink"
                >
                  <p className="text-muted">{entry.date}</p>
                  <p className="mt-1 whitespace-pre-wrap">{entry.text}</p>
                </li>
              ))}
            </ul>
          </section>

          {/* Tawbah & Self-Reflection */}
          <section className="glass-card rounded-[22px] p-5">
            <h2 className="font-display text-2xl font-semibold text-ink">
              Tawbah &amp; Muhasabah
            </h2>
            <label
              htmlFor="tawbah-prompt"
              className="mt-2 block text-xs text-muted"
            >
              Reflection prompt
            </label>
            <select
              id="tawbah-prompt"
              value={tawbahPrompt}
              onChange={(e) => setTawbahPrompt(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#1C1916] px-3 text-xs text-ink"
            >
              {guides.tawbahPrompts.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <textarea
              id="tawbah-note"
              rows={3}
              aria-label="Private Tawbah reflection note"
              value={tawbahNote}
              onChange={(e) => setTawbahNote(e.target.value)}
              placeholder="Write privately — stays strictly on this device..."
              className="mt-2.5 w-full rounded-xl border border-white/15 bg-black/35 p-3 text-sm text-ink"
            />
            <button
              type="button"
              onClick={() => {
                if (!tawbahNote.trim()) return;
                update((prev) => ({
                  ...prev,
                  tawbahEntries: [
                    {
                      id: `twb-${Date.now()}`,
                      date: todayDate,
                      prompt: tawbahPrompt,
                      note: tawbahNote.trim(),
                    },
                    ...prev.tawbahEntries,
                  ],
                }));
                setTawbahNote('');
                setNotice('Saved private reflection locally.');
              }}
              className="mt-3 min-h-[48px] rounded-full border border-white/20 bg-black/30 px-6 text-sm font-semibold text-ink hover:border-amberBright/60"
            >
              Save Reflection
            </button>

            <ul className="mt-4 space-y-2">
              {state.tawbahEntries.map((entry) => (
                <li
                  key={entry.id}
                  className="rounded-xl border border-white/10 bg-black/25 p-3 text-xs text-ink"
                >
                  <p className="text-muted">
                    {entry.date} • {entry.prompt}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap">{entry.note}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Local JSON Backup */}
        <section className="glass-card mt-6 rounded-[22px] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold text-ink">
                Device Backup &amp; Restore
              </h2>
              <p className="mt-1 text-xs text-muted">
                Export or import all Qirtas tracker slices (max 256 KB JSON).
              </p>
            </div>
            <button
              type="button"
              onClick={handleExport}
              className="min-h-[48px] rounded-full bg-amberBright px-5 text-xs font-semibold text-amberInk hover:bg-amberGlow"
            >
              Export Backup JSON
            </button>
          </div>

          <label htmlFor="journal-import-json" className="sr-only">
            Paste backup JSON to import
          </label>
          <textarea
            id="journal-import-json"
            rows={3}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder='Paste exported "qirtas-backup-v1" JSON here...'
            className="mt-3 w-full rounded-xl border border-white/15 bg-black/35 p-3 text-xs text-ink"
          />
          <button
            type="button"
            onClick={handleImport}
            disabled={!importText.trim()}
            className="mt-2 min-h-[44px] rounded-full border border-white/20 px-5 text-xs font-medium text-ink hover:border-amberBright/60 disabled:opacity-50"
          >
            Import Backup JSON
          </button>

          {notice ? (
            <p role="status" className="mt-3 text-xs text-statusMint">
              {notice}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="mt-3 text-xs text-amberBright">
              {error}
            </p>
          ) : null}
        </section>
      </section>
    </CompanionChrome>
  );
}
