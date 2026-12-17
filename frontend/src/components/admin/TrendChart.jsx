import { useEffect, useRef, useState } from 'react';

function niceCeil(value) {
  if (value <= 0) return 4;
  const exp = Math.floor(Math.log10(value));
  const base = 10 ** exp;
  const candidates = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  const n = value / base;
  return (candidates.find((c) => c >= n) ?? 10) * base;
}

/**
 * Lightweight responsive bar chart drawn with plain SVG (no chart library).
 * data: [{ [valueKey]: number, [labelKey]: string }]
 */
export default function TrendChart({
  data = [],
  valueKey = 'revenue',
  labelKey = 'period',
  height = 250,
  formatValue = (v) => String(v),
  formatTick = (v) => String(v),
  formatLabel = (p) => String(p),
  emptyLabel = 'Nothing to chart for this period yet.',
  ariaLabel = 'Sales chart',
  barColor = '#b4552d',
}) {
  const wrapRef = useRef(null);
  const [width, setWidth] = useState(720);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const update = () => setWidth(Math.max(300, Math.round(el.clientWidth || 720)));
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const compact = width < 520;
  const pad = { top: 16, right: 10, bottom: 32, left: compact ? 46 : 56 };
  const innerW = Math.max(50, width - pad.left - pad.right);
  const innerH = Math.max(40, height - pad.top - pad.bottom);

  const values = data.map((d) => Math.max(0, Number(d[valueKey]) || 0));
  const maxValue = values.reduce((m, v) => Math.max(m, v), 0);
  const yMax = niceCeil(maxValue);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    value: yMax * t,
    y: pad.top + innerH - innerH * t,
  }));

  const n = data.length;
  const slot = n ? innerW / n : innerW;
  const barW = Math.max(3, Math.min(30, slot * 0.58));

  // Choose which x-axis labels to print so they never collide.
  const maxLabels = compact ? 4 : 8;
  const step = Math.max(1, Math.ceil(n / maxLabels));
  const labelIdx = [];
  for (let i = 0; i < n; i += step) labelIdx.push(i);
  if (n > 0) {
    const last = n - 1;
    if (labelIdx[labelIdx.length - 1] !== last) {
      if (last - labelIdx[labelIdx.length - 1] < step) labelIdx.pop();
      labelIdx.push(last);
    }
  }

  // Rough pixel width of a label at 11px, used to keep the last label inside the frame.
  const lastIsEdge = n > 0 && labelIdx[labelIdx.length - 1] === n - 1;

  return (
    <div ref={wrapRef} className="w-full">
      <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={ariaLabel}>
        {/* Horizontal grid + y-axis ticks */}
        {ticks.map((t) => (
          <g key={t.value}>
            <line
              x1={pad.left}
              x2={pad.left + innerW}
              y1={t.y}
              y2={t.y}
              stroke={t.value === 0 ? '#d2ccc1' : '#e9e5de'}
              strokeWidth="1"
              strokeDasharray={t.value === 0 ? undefined : '3 4'}
            />
            <text x={pad.left - 8} y={t.y + 3.5} textAnchor="end" fontSize="11" fill="#7b756b">
              {formatTick(t.value)}
            </text>
          </g>
        ))}

        {/* Bars */}
        {n > 0 &&
          data.map((d, i) => {
            const value = values[i];
            const h = value > 0 ? Math.max(2, (value / yMax) * innerH) : 0;
            const x = pad.left + slot * i + (slot - barW) / 2;
            const y = pad.top + innerH - h;
            return (
              <g key={`${d[labelKey] ?? i}-${i}`}>
                <title>{`${formatLabel(d[labelKey])}: ${formatValue(value)}`}</title>
                <rect x={pad.left + slot * i} y={pad.top} width={slot} height={innerH} fill="transparent" />
                {h > 0 && (
                  <rect x={x} y={y} width={barW} height={h} rx={Math.min(3, barW / 2)} fill={barColor} opacity="0.92" />
                )}
              </g>
            );
          })}

        {/* X-axis labels */}
        {labelIdx.map((i) => {
          const cx = pad.left + slot * i + slot / 2;
          const isLast = lastIsEdge && i === n - 1;
          const anchor = isLast && cx + 30 > pad.left + innerW ? 'end' : labelIdx.length > 1 && i === 0 && cx - 20 < pad.left ? 'start' : 'middle';
          const x = anchor === 'end' ? Math.min(cx + barW / 2 + 4, pad.left + innerW) : anchor === 'start' ? Math.max(pad.left, cx - barW / 2) : cx;
          return (
            <text key={i} x={x} y={height - 10} textAnchor={anchor} fontSize="11" fill="#7b756b">
              {formatLabel(data[i][labelKey])}
            </text>
          );
        })}

        {maxValue === 0 && (
          <text
            x={pad.left + innerW / 2}
            y={pad.top + innerH / 2 + 4}
            textAnchor="middle"
            fontSize="13"
            fill="#7b756b"
          >
            {emptyLabel}
          </text>
        )}
      </svg>
    </div>
  );
}
