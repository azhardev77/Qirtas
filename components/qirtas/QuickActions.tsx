'use client';

import Link from 'next/link';
import { BookIcon, ChartIcon, DownloadIcon, GridIcon } from './icons';

type QuickActionsProps = {
  onOpenTracker: () => void;
  onModules: () => void;
};

export function QuickActions({ onOpenTracker, onModules }: QuickActionsProps) {
  return (
    <div className="grid grid-cols-4 gap-2" aria-label="Quick actions">
      <Link
        href="/posts"
        className="group flex flex-col items-center gap-1.5 rounded-2xl py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright"
      >
        <span className="glass-pill flex h-12 w-12 items-center justify-center rounded-full text-ink transition-colors group-hover:border-amberBright/60 group-hover:bg-amberBright group-hover:text-amberInk">
          <DownloadIcon className="h-5 w-5" />
        </span>
        <span className="text-[11px] font-medium text-muted group-hover:text-ink">
          Start now
        </span>
      </Link>

      <Link
        href="/posts?category=tahajjud_planner"
        className="group flex flex-col items-center gap-1.5 rounded-2xl py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright"
      >
        <span className="glass-pill flex h-12 w-12 items-center justify-center rounded-full text-ink transition-colors group-hover:border-amberBright/60 group-hover:bg-amberBright group-hover:text-amberInk">
          <BookIcon className="h-5 w-5" />
        </span>
        <span className="text-[11px] font-medium text-muted group-hover:text-ink">
          Tahajjud
        </span>
      </Link>

      <button
        type="button"
        onClick={onOpenTracker}
        className="group flex flex-col items-center gap-1.5 rounded-2xl py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright"
      >
        <span className="glass-pill flex h-12 w-12 items-center justify-center rounded-full text-ink transition-colors group-hover:border-amberBright/60 group-hover:bg-amberBright group-hover:text-amberInk">
          <ChartIcon className="h-5 w-5" />
        </span>
        <span className="text-[11px] font-medium text-muted group-hover:text-ink">
          Tracker
        </span>
      </button>

      <button
        type="button"
        onClick={onModules}
        className="group flex flex-col items-center gap-1.5 rounded-2xl py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright"
      >
        <span className="glass-pill flex h-12 w-12 items-center justify-center rounded-full text-ink transition-colors group-hover:border-amberBright/60 group-hover:bg-amberBright group-hover:text-amberInk">
          <GridIcon className="h-5 w-5" />
        </span>
        <span className="text-[11px] font-medium text-muted group-hover:text-ink">
          Modules
        </span>
      </button>
    </div>
  );
}
