'use client';

interface DayData {
  date: string;
  blocksReviewed: number;
}

interface StudyChartProps {
  days: DayData[];
}

const DAY_ABBR = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const BAR_AREA = 148; // px available for the tallest bar

export function StudyChart({ days }: StudyChartProps) {
  const max = Math.max(...days.map((d) => d.blocksReviewed), 1);

  function label(dateStr: string, isLast: boolean) {
    if (isLast) return 'hoje';
    const [y, m, d] = dateStr.split('-').map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    return DAY_ABBR[dow];
  }

  return (
    <div className="flex h-[180px] items-end justify-between gap-3">
      {days.map((d, i) => {
        const isLast = i === days.length - 1;
        const height = d.blocksReviewed > 0 ? Math.max((d.blocksReviewed / max) * BAR_AREA, 6) : 2;
        return (
          <div key={d.date} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
            <span className="tnum text-xs font-semibold text-[var(--muted)]">{d.blocksReviewed}</span>
            <div
              className="w-full max-w-[44px] rounded-t-[7px] transition-[height] duration-500 ease-out"
              style={{
                height: `${height}px`,
                background: isLast ? 'var(--accent)' : 'var(--success)',
              }}
            />
            <span className="text-xs text-[var(--faint)]">{label(d.date, isLast)}</span>
          </div>
        );
      })}
    </div>
  );
}
