export function TopStatsBar() {
  const stats = [
    { value: '105', label: 'Pages' },
    { value: '53', label: 'Weeks' },
    { value: '30', label: 'Days' },
  ];

  return (
    <div
      className="grid grid-cols-3 gap-2 sm:gap-3"
      aria-label="Planner edition dimensions"
    >
      {stats.map((stat) => (
        <div
          key={stat.label}
          className="glass-card flex flex-col items-start justify-center rounded-[22px] px-3.5 py-3 sm:px-5 sm:py-4"
        >
          <span className="font-body text-xl font-semibold tabular-nums text-ink sm:text-2xl">
            {stat.value}
          </span>
          <span className="text-xs font-medium text-muted sm:text-sm">
            {stat.label}
          </span>
        </div>
      ))}
    </div>
  );
}
