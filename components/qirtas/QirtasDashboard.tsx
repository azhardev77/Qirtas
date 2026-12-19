'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  createDefaultProgress,
  loadProgress,
  resetProgress,
  saveProgress,
  type QirtasProgress,
} from '@/lib/progress-store';
import {
  AUTHOR_CREDIT_DISPLAY,
  SADAQAH_JARIYAH_NOTICE,
} from '@/lib/file-validation';
import { FaqAccordion } from './FaqAccordion';
import { GlassShell } from './GlassShell';
import { GoalLogModal } from './GoalLogModal';
import { GoalsBento } from './GoalsBento';
import { ArrowRightIcon, GeometricStarIcon, InfoIcon, MenuIcon } from './icons';
import { ModulesAccordion } from './ModulesAccordion';
import { NavRail } from './NavRail';
import { PlannerHeroCard } from './PlannerHeroCard';
import { QuickActions } from './QuickActions';
import { ResendDrawer } from './ResendDrawer';
import { RhythmChart } from './RhythmChart';
import { SpreadShowcase } from './SpreadShowcase';
import { SubscribeForm } from './SubscribeForm';
import { TopStatsBar } from './TopStatsBar';

const TABLET_APPS = [
  'GoodNotes 6',
  'Notability',
  'Samsung Notes',
  'Xodo',
  'Kilonotes',
  'Apple Books',
];

export type DailyReminderProp = {
  day: number;
  title: string;
  reminder: string;
  verified: boolean;
};

export function QirtasDashboard({
  dailyReminder,
  emailEnabled = true,
}: {
  dailyReminder?: DailyReminderProp;
  emailEnabled?: boolean;
}) {
  const [progress, setProgress] = useState<QirtasProgress>(() =>
    createDefaultProgress(),
  );
  const [activeSection, setActiveSection] = useState('overview');
  const [resendOpen, setResendOpen] = useState(false);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setProgress(loadProgress());
  }, []);

  function navigateTo(sectionId: string) {
    setActiveSection(sectionId);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function handleSaveProgress(next: QirtasProgress) {
    setProgress(saveProgress(next));
  }

  function handleResetProgress() {
    setProgress(resetProgress());
  }

  return (
    <GlassShell>
      <NavRail
        activeSection={activeSection}
        onNavigate={navigateTo}
        onOpenResend={emailEnabled ? () => setResendOpen(true) : undefined}
      />

      <main className="glass-shell w-full min-w-0 flex-1 rounded-[28px] p-4 sm:p-6 lg:p-7">
        {/* Top bento layout: CSS grid order puts Hero + Form high on mobile */}
        <div
          id="overview"
          className="grid scroll-mt-8 grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5"
        >
          {/* Header (Row 1 mobile, Top-left desktop) */}
          <header className="order-1 flex flex-col gap-3 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-black/25 text-gold">
                  <GeometricStarIcon className="h-5 w-5" />
                </span>
                <span className="font-display text-2xl font-semibold tracking-wide text-ink">
                  Qirtas
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/25 px-3 py-1 text-xs font-medium text-ink">
                  <span
                    className="h-2 w-2 rounded-full bg-statusMint"
                    aria-hidden="true"
                  />
                  Free Edition
                </span>

                <div className="relative">
                  <button
                    type="button"
                    aria-label="Edition details"
                    aria-expanded={infoOpen}
                    onClick={() => {
                      setInfoOpen((v) => !v);
                      setMenuOpen(false);
                    }}
                    className="glass-pill flex h-10 w-10 items-center justify-center rounded-full text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
                  >
                    <InfoIcon className="h-4 w-4" />
                  </button>
                  {infoOpen ? (
                    <div
                      role="dialog"
                      aria-label="Edition info"
                      className="glass-shell absolute right-0 top-12 z-30 w-60 rounded-2xl p-3.5 text-xs leading-relaxed text-muted"
                    >
                      <p className="font-semibold text-ink">
                        2026–2027 Free Edition
                      </p>
                      <p className="mt-1">
                        105-page hyperlinked PDF combining dated 2026–2027 pages
                        and undated reusable templates. Personal-use license.
                      </p>
                    </div>
                  ) : null}
                </div>

                <div className="relative">
                  <button
                    type="button"
                    aria-label="Open menu"
                    aria-expanded={menuOpen}
                    onClick={() => {
                      setMenuOpen((v) => !v);
                      setInfoOpen(false);
                    }}
                    className="glass-pill flex h-10 w-10 items-center justify-center rounded-full text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
                  >
                    <MenuIcon className="h-4 w-4" />
                  </button>
                  {menuOpen ? (
                    <div
                      role="menu"
                      className="glass-shell absolute right-0 top-12 z-30 flex w-48 flex-col rounded-2xl p-1.5 text-sm"
                    >
                      <Link
                        href="/posts"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="rounded-xl px-3 py-2 text-ink hover:bg-white/10"
                      >
                        Free PDF Library
                      </Link>
                      <Link
                        href="/library"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="rounded-xl px-3 py-2 text-ink hover:bg-white/10"
                      >
                        Explore Library
                      </Link>
                      <Link
                        href="/ramadan"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="rounded-xl px-3 py-2 text-ink hover:bg-white/10"
                      >
                        Ramadan Tracker
                      </Link>
                      <Link
                        href="/journal"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="rounded-xl px-3 py-2 text-ink hover:bg-white/10"
                      >
                        Shukr &amp; Tawbah Journal
                      </Link>
                      <Link
                        href="/tahajjud"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="rounded-xl px-3 py-2 text-ink hover:bg-white/10"
                      >
                        Tahajjud Hub
                      </Link>
                      {emailEnabled ? (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            setResendOpen(true);
                          }}
                          className="rounded-xl px-3 py-2 text-left text-ink hover:bg-white/10"
                        >
                          Resend Link
                        </button>
                      ) : null}
                      <Link
                        href="/contact"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="rounded-xl px-3 py-2 text-ink hover:bg-white/10"
                      >
                        Contact &amp; Feedback
                      </Link>
                      <Link
                        href="/privacy"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="rounded-xl px-3 py-2 text-ink hover:bg-white/10"
                      >
                        Privacy Policy
                      </Link>
                      <Link
                        href="/terms"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="rounded-xl px-3 py-2 text-ink hover:bg-white/10"
                      >
                        Terms of Use
                      </Link>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            <p lang="ar" dir="rtl" className="font-arabic text-xl text-gold">
              بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
            </p>

            <h1 className="font-display text-4xl font-semibold leading-[1.08] tracking-tight text-ink sm:text-5xl">
              Turn Every Day Into an Act of Ibadah.
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-muted sm:text-base">
              A free 105-page hyperlinked Digital Islamic Planner and Ramadan
              Companion for 2026–2027, paired with undated templates. No email
              needed to read or download. {AUTHOR_CREDIT_DISPLAY}.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/posts"
                className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-amberBright px-6 text-sm font-semibold text-amberInk transition-colors hover:bg-amberGlow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright"
              >
                Start now
              </Link>
              <Link
                href="/ramadan"
                className="glass-pill inline-flex min-h-[48px] items-center justify-center rounded-full px-5 text-sm font-medium text-ink transition-colors hover:border-amberBright/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright"
              >
                Open tracker
              </Link>
              <Link
                href="/tahajjud"
                className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-white/15 px-5 text-sm font-medium text-muted transition-colors hover:border-amberBright/60 hover:text-ink"
              >
                Tahajjud Hub →
              </Link>
            </div>
          </header>

          {/* Right Rail: Stacked Planner Card + Direct CTA + Optional Subscribe Form */}
          <div className="order-2 flex flex-col gap-4 lg:col-span-4 lg:row-span-4">
            <PlannerHeroCard />
            <Link
              href="/posts"
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-amberBright px-6 text-sm font-semibold text-amberInk transition-colors hover:bg-amberGlow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright"
            >
              <span>Start now — Read &amp; Download Free</span>
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
            <div className="order-3 lg:order-none">
              <QuickActions
                onOpenTracker={() => navigateTo('rhythm')}
                onModules={() => navigateTo('modules')}
              />
            </div>
            {emailEnabled ? <SubscribeForm /> : null}
            <button
              type="button"
              onClick={() => navigateTo('modules')}
              className="glass-pill inline-flex min-h-[48px] w-full items-center justify-between rounded-full px-5 text-sm font-medium text-ink transition-colors hover:border-amberBright/60 hover:text-amberBright focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright"
            >
              <span>Explore all 16 modules</span>
              <ArrowRightIcon className="h-4 w-4" />
            </button>
          </div>

          {/* 3-Stat Pill Bar (Order 4 mobile, Center column desktop) */}
          <div className="order-4 lg:col-span-8">
            <TopStatsBar />
            {dailyReminder ? (
              <div className="glass-card mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[20px] px-4 py-3.5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-gold">
                      Daily Reminder • Day {dailyReminder.day}
                    </span>
                    {!dailyReminder.verified ? (
                      <span className="rounded-full border border-amberBright/45 bg-amberBright/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-gold">
                        Pending review
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-sm font-semibold text-ink">
                    {dailyReminder.title}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {dailyReminder.reminder}
                  </p>
                </div>
                <Link
                  href="/library"
                  className="inline-flex min-h-[42px] shrink-0 items-center rounded-full border border-white/15 bg-black/30 px-4 text-xs font-medium text-ink hover:border-amberBright/60"
                >
                  Open Library →
                </Link>
              </div>
            ) : null}
          </div>

          {/* Goals + Donut (Order 5 mobile, bottom center desktop) */}
          <div className="order-5 lg:order-6 lg:col-span-8">
            <GoalsBento
              progress={progress}
              onOpenLogModal={() => setGoalModalOpen(true)}
            />
          </div>

          {/* Worship Rhythm Chart (Order 6 mobile, mid center desktop) */}
          <div className="order-6 lg:order-5 lg:col-span-8">
            <RhythmChart week={progress.week} />
          </div>
        </div>

        {/* Tablet & App Compatibility Strip */}
        <section
          id="tablets"
          aria-labelledby="tablets-heading"
          className="mt-10 scroll-mt-8"
        >
          <div className="glass-card rounded-[22px] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="tablets-heading"
                className="font-body text-sm font-semibold text-ink sm:text-base"
              >
                Built for Your Tablet &amp; PDF App
              </h2>
              <span className="text-xs text-muted">
                iPad • Android Tablets • Desktop
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {TABLET_APPS.map((app) => (
                <span
                  key={app}
                  className="glass-pill rounded-full px-3.5 py-2 text-xs font-medium text-ink"
                >
                  {app}
                </span>
              ))}
            </div>
          </div>
        </section>

        <SpreadShowcase />
        <ModulesAccordion />
        <FaqAccordion />

        {/* Minimal Glass Footer */}
        <footer className="mt-12 border-t border-white/10 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-muted">
            <div className="space-y-1">
              <p className="flex items-center gap-2 font-medium text-ink">
                <GeometricStarIcon className="h-4 w-4 text-gold" />
                <span>{AUTHOR_CREDIT_DISPLAY}</span>
              </p>
              <p>{SADAQAH_JARIYAH_NOTICE}</p>
            </div>
            <nav
              aria-label="Legal and support"
              className="flex flex-wrap items-center gap-4"
            >
              <Link
                href="/posts"
                className="text-muted underline-offset-4 hover:text-ink hover:underline"
              >
                Free PDFs
              </Link>
              <Link
                href="/library"
                className="text-muted underline-offset-4 hover:text-ink hover:underline"
              >
                Library
              </Link>
              <Link
                href="/contact"
                className="text-muted underline-offset-4 hover:text-ink hover:underline"
              >
                Contact
              </Link>
              {emailEnabled ? (
                <button
                  type="button"
                  onClick={() => setResendOpen(true)}
                  className="text-muted underline-offset-4 hover:text-ink hover:underline"
                >
                  Resend Link
                </button>
              ) : null}
              <Link
                href="/privacy"
                className="text-muted underline-offset-4 hover:text-ink hover:underline"
              >
                Privacy
              </Link>
              <Link
                href="/terms"
                className="text-muted underline-offset-4 hover:text-ink hover:underline"
              >
                Terms
              </Link>
            </nav>
          </div>
        </footer>
      </main>

      {emailEnabled ? (
        <ResendDrawer open={resendOpen} onClose={() => setResendOpen(false)} />
      ) : null}
      <GoalLogModal
        open={goalModalOpen}
        progress={progress}
        onClose={() => setGoalModalOpen(false)}
        onSave={handleSaveProgress}
        onReset={handleResetProgress}
      />
    </GlassShell>
  );
}
