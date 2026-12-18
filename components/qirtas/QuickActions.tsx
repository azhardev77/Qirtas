'use client';

import { DownloadIcon, GridIcon, MailIcon, TabletIcon } from './icons';

type QuickActionsProps = {
  onGetPdf: () => void;
  onOpenResend: () => void;
  onTablets: () => void;
  onModules: () => void;
};

export function QuickActions({
  onGetPdf,
  onOpenResend,
  onTablets,
  onModules,
}: QuickActionsProps) {
  const actions = [
    { label: 'Get PDF', Icon: DownloadIcon, onClick: onGetPdf },
    { label: 'Resend', Icon: MailIcon, onClick: onOpenResend },
    { label: 'Tablets', Icon: TabletIcon, onClick: onTablets },
    { label: 'Modules', Icon: GridIcon, onClick: onModules },
  ];

  return (
    <div className="grid grid-cols-4 gap-2" aria-label="Quick actions">
      {actions.map(({ label, Icon, onClick }) => (
        <button
          key={label}
          type="button"
          onClick={onClick}
          className="group flex flex-col items-center gap-1.5 rounded-2xl py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amberBright"
        >
          <span className="glass-pill flex h-12 w-12 items-center justify-center rounded-full text-ink transition-colors group-hover:border-amberBright/60 group-hover:bg-amberBright group-hover:text-amberInk">
            <Icon className="h-5 w-5" />
          </span>
          <span className="text-[11px] font-medium text-muted group-hover:text-ink">
            {label}
          </span>
        </button>
      ))}
    </div>
  );
}
