'use client';

import {
  BookIcon,
  ChartIcon,
  GridIcon,
  HelpIcon,
  HomeIcon,
  MailIcon,
} from './icons';

type NavRailProps = {
  activeSection: string;
  onNavigate: (sectionId: string) => void;
  onOpenResend: () => void;
};

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', Icon: HomeIcon },
  { id: 'rhythm', label: 'Worship Rhythm', Icon: ChartIcon },
  { id: 'spreads', label: 'Spreads', Icon: BookIcon },
  { id: 'modules', label: 'Modules', Icon: GridIcon },
  { id: 'faq', label: 'FAQ', Icon: HelpIcon },
] as const;

export function NavRail({
  activeSection,
  onNavigate,
  onOpenResend,
}: NavRailProps) {
  return (
    <>
      {/* Desktop vertical left pill rail */}
      <nav
        aria-label="Primary sections"
        className="glass-pill sticky top-8 hidden w-[64px] shrink-0 flex-col items-center gap-2 rounded-full py-3 lg:flex"
      >
        {NAV_ITEMS.map(({ id, label, Icon }) => {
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
        <button
          type="button"
          aria-label="Resend download link"
          onClick={onOpenResend}
          className="flex h-12 w-12 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/10 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright"
        >
          <MailIcon className="h-5 w-5" />
        </button>
      </nav>

      {/* Mobile bottom floating pill nav */}
      <nav
        aria-label="Mobile sections"
        className="glass-pill fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-[420px] items-center justify-between rounded-full px-2 py-1.5 lg:hidden"
      >
        {NAV_ITEMS.slice(0, 4).map(({ id, label, Icon }) => {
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
                  ? 'bg-amberBright text-amberInk shadow-[0_0_18px_rgba(249,115,22,0.45)]'
                  : 'text-muted hover:bg-white/10 hover:text-ink'
              }`}
            >
              <Icon className="h-5 w-5" />
            </button>
          );
        })}
        <button
          type="button"
          aria-label="Resend download link"
          onClick={onOpenResend}
          className="flex h-12 w-12 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/10 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright"
        >
          <MailIcon className="h-5 w-5" />
        </button>
      </nav>
    </>
  );
}
