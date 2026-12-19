'use client';

import Link from 'next/link';
import { BookIcon, ChartIcon, GridIcon, HomeIcon, MailIcon } from './icons';

type NavRailProps = {
  activeSection: string;
  onNavigate: (sectionId: string) => void;
  onOpenResend?: () => void;
};

export function NavRail({
  activeSection,
  onNavigate,
  onOpenResend,
}: NavRailProps) {
  const desktopItems = [
    { id: 'overview', label: 'Overview', Icon: HomeIcon },
    { id: 'rhythm', label: 'Worship Rhythm', Icon: ChartIcon },
    { id: 'spreads', label: 'Spreads', Icon: BookIcon },
    { id: 'modules', label: 'Modules', Icon: GridIcon },
  ] as const;

  const mobileLinks = [
    { href: '/', label: 'Home', Icon: HomeIcon, active: true },
    { href: '/ramadan', label: 'Ramadan', Icon: ChartIcon, active: false },
    { href: '/tahajjud', label: 'Tahajjud', Icon: BookIcon, active: false },
    { href: '/posts', label: 'Posts', Icon: GridIcon, active: false },
    { href: '/journal', label: 'Journal', Icon: MailIcon, active: false },
  ] as const;

  return (
    <>
      {/* Desktop vertical left pill rail */}
      <nav
        aria-label="Primary sections"
        className="glass-pill sticky top-8 hidden w-[64px] shrink-0 flex-col items-center gap-2 rounded-full py-3 lg:flex"
      >
        {desktopItems.map(({ id, label, Icon }) => {
          const isActive = activeSection === id;
          return (
            <button
              key={id}
              type="button"
              aria-label={label}
              aria-current={isActive ? 'location' : undefined}
              onClick={() => onNavigate(id)}
              className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright ${
                isActive
                  ? 'bg-amberBright text-amberInk shadow-[0_0_24px_rgba(249,115,22,0.45)]'
                  : 'text-muted hover:bg-white/10 hover:text-ink'
              }`}
            >
              <Icon className="h-5 w-5" />
            </button>
          );
        })}
        <div className="my-1 h-px w-7 bg-white/15" aria-hidden="true" />
        <Link
          href="/ramadan"
          aria-label="Ramadan Tracker"
          className="flex h-12 w-12 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/10 hover:text-ink"
        >
          <span className="text-[11px] font-bold">R</span>
        </Link>
        <Link
          href="/tahajjud"
          aria-label="Tahajjud Hub"
          className="flex h-12 w-12 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/10 hover:text-ink"
        >
          <span className="text-[11px] font-bold">T</span>
        </Link>
        {onOpenResend ? (
          <button
            type="button"
            aria-label="Resend download link"
            onClick={onOpenResend}
            className="flex h-12 w-12 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/10 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright"
          >
            <MailIcon className="h-5 w-5" />
          </button>
        ) : null}
      </nav>

      {/* Mobile bottom floating pill nav (5 clean routes) */}
      <nav
        aria-label="Mobile navigation"
        className="glass-pill fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-[420px] items-center justify-between rounded-full px-2 py-1.5 lg:hidden"
      >
        {mobileLinks.map(({ href, label, Icon, active }) => (
          <Link
            key={href}
            href={href}
            aria-label={label}
            aria-current={active ? 'page' : undefined}
            className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright ${
              active
                ? 'bg-amberBright text-amberInk shadow-[0_0_18px_rgba(249,115,22,0.45)]'
                : 'text-muted hover:bg-white/10 hover:text-ink'
            }`}
          >
            <Icon className="h-5 w-5" />
          </Link>
        ))}
      </nav>
    </>
  );
}
