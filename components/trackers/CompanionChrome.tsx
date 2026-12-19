'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  BookIcon,
  ChartIcon,
  GeometricStarIcon,
  GridIcon,
  HomeIcon,
  MailIcon,
} from '@/components/qirtas/icons';
import {
  AUTHOR_CREDIT_DISPLAY,
  SADAQAH_JARIYAH_NOTICE,
} from '@/lib/file-validation';

type RouteKey = 'home' | 'ramadan' | 'tahajjud' | 'posts' | 'journal';

type CompanionChromeProps = {
  active: RouteKey;
  children: ReactNode;
};

const NAV_LINKS: Array<{
  key: RouteKey;
  href: string;
  label: string;
  Icon: typeof HomeIcon;
}> = [
  { key: 'home', href: '/', label: 'Home', Icon: HomeIcon },
  { key: 'ramadan', href: '/ramadan', label: 'Ramadan', Icon: ChartIcon },
  { key: 'tahajjud', href: '/tahajjud', label: 'Tahajjud', Icon: BookIcon },
  { key: 'posts', href: '/posts', label: 'Posts', Icon: GridIcon },
  { key: 'journal', href: '/journal', label: 'Journal', Icon: MailIcon },
];

export function CompanionChrome({ active, children }: CompanionChromeProps) {
  return (
    <div className="min-h-screen w-full overflow-x-hidden px-3 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pt-6 lg:pb-10 lg:pt-8">
      <div className="mx-auto flex w-full max-w-[1160px] items-start gap-4 lg:gap-5">
        {/* Desktop left rail */}
        <nav
          aria-label="Primary navigation"
          className="glass-pill sticky top-8 hidden w-[64px] shrink-0 flex-col items-center gap-2 rounded-full py-3 lg:flex"
        >
          {NAV_LINKS.map(({ key, href, label, Icon }) => {
            const isActive = active === key;
            return (
              <Link
                key={key}
                href={href}
                aria-label={label}
                aria-current={isActive ? 'page' : undefined}
                className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright ${
                  isActive
                    ? 'bg-amberBright text-amberInk shadow-[0_0_24px_rgba(249,115,22,0.45)]'
                    : 'text-muted hover:bg-white/10 hover:text-ink'
                }`}
              >
                <Icon className="h-5 w-5" />
              </Link>
            );
          })}
        </nav>

        <main className="glass-shell w-full min-w-0 flex-1 rounded-[28px] p-4 sm:p-6 lg:p-8">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <Link
              href="/"
              className="flex items-center gap-2 font-display text-2xl font-semibold text-ink hover:text-amberBright"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-black/25 text-gold">
                <GeometricStarIcon className="h-5 w-5" />
              </span>
              Qirtas
            </Link>
            <span className="rounded-full border border-white/15 bg-black/30 px-3 py-1 text-xs font-medium text-muted">
              Data sirf is device par save hota hai
            </span>
          </header>

          {children}

          <footer className="mt-10 border-t border-white/10 pt-5 text-xs text-muted">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="font-medium text-ink">{AUTHOR_CREDIT_DISPLAY}</p>
                <p>{SADAQAH_JARIYAH_NOTICE}</p>
              </div>
              <nav aria-label="Legal" className="flex gap-4">
                <Link
                  href="/privacy"
                  className="hover:text-ink hover:underline"
                >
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

      {/* Mobile bottom pill nav (5 routes max) */}
      <nav
        aria-label="Mobile navigation"
        className="glass-pill fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-[420px] items-center justify-between rounded-full px-2 py-1.5 lg:hidden"
      >
        {NAV_LINKS.map(({ key, href, label, Icon }) => {
          const isActive = active === key;
          return (
            <Link
              key={key}
              href={href}
              aria-label={label}
              aria-current={isActive ? 'page' : undefined}
              className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright ${
                isActive
                  ? 'bg-amberBright text-amberInk shadow-[0_0_18px_rgba(249,115,22,0.45)]'
                  : 'text-muted hover:bg-white/10 hover:text-ink'
              }`}
            >
              <Icon className="h-5 w-5" />
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
