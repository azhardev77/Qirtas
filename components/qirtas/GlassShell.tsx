import type { ReactNode } from 'react';

type GlassShellProps = {
  children: ReactNode;
};

export function GlassShell({ children }: GlassShellProps) {
  return (
    <div className="min-h-screen w-full overflow-x-hidden px-3 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pt-6 lg:pb-10 lg:pt-8">
      <div className="mx-auto flex w-full max-w-[1200px] items-start gap-4 lg:gap-5">
        {children}
      </div>
    </div>
  );
}
