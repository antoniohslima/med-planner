'use client';

interface DayData {
  date: string;
  blocksReviewed: number;
}

interface StudyChartProps {
  days: DayData[];
}

const DAY_ABBR = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function StudyChart({ days }: StudyChartProps) {
  const W = 320;
  const H = 90;
  const padX = 24;
  const padY = 12;
  const innerW = W - padX * 2;
  const innerH = H - padY * 2;

  const max = Math.max(...days.map((d) => d.blocksReviewed), 1);

  const pts = days.map((d, i) => {
    const x = padX + (i / (days.length - 1)) * innerW;
    const y = padY + innerH - (d.blocksReviewed / max) * innerH;
    return { x, y, ...d };
  });

  const polyline = pts.map((p) => `${p.x},${p.y}`).join(' ');

  // fill area
  const areaPath = [
    `M ${pts[0].x},${H - padY}`,
    ...pts.map((p) => `L ${p.x},${p.y}`),
    `L ${pts[pts.length - 1].x},${H - padY}`,
    'Z',
  ].join(' ');

  function formatLabel(dateStr: string) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    return DAY_ABBR[dow];
  }

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full overflow-visible"
        aria-label="Gráfico de blocos revisados nos últimos 7 dias"
      >
        {/* Area fill */}
        <path d={areaPath} fill="var(--accent)" opacity="0.08" />

        {/* Grid line at top */}
        <line
          x1={padX}
          y1={padY}
          x2={W - padX}
          y2={padY}
          stroke="var(--border)"
          strokeWidth="1"
        />
        <line
          x1={padX}
          y1={H - padY}
          x2={W - padX}
          y2={H - padY}
          stroke="var(--border)"
          strokeWidth="1"
        />

        {/* Line */}
        <polyline
          points={polyline}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Points + labels */}
        {pts.map((p) => (
          <g key={p.date}>
            <circle
              cx={p.x}
              cy={p.y}
              r="3.5"
              fill={p.blocksReviewed > 0 ? 'var(--accent)' : 'var(--border-strong)'}
              stroke="var(--surface)"
              strokeWidth="1.5"
            />
          </g>
        ))}
      </svg>

      {/* X-axis labels */}
      <div className="flex justify-between px-0 text-[10px] text-[var(--faint)]" style={{ paddingLeft: `${padX - 8}px`, paddingRight: `${padX - 8}px` }}>
        {days.map((d) => (
          <span key={d.date} className="text-center">
            {formatLabel(d.date)}
          </span>
        ))}
      </div>
    </div>
  );
}
