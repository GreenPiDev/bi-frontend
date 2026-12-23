import type { Point } from './layout-model';

export const RULER_PX = 22;
const LABEL_STEPS = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500];
const TICK_STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];
const number = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });

interface PlanRulersProps {
  /** Plan point in the middle of the canvas and metres per screen pixel. */
  view: { cx: number; cy: number; scale: number };
  size: { width: number; height: number };
  /** Plan point under the pointer, marked on both rulers. */
  pointer: Point | null;
}

/** Multiples of `step` between `from` and `to`, as integers to avoid float drift. */
function multiples(from: number, to: number, step: number): number[] {
  const first = Math.ceil(from / step);
  const last = Math.floor(to / step);
  return Array.from({ length: Math.max(last - first + 1, 0) }, (_, i) => first + i);
}

/** Tape-measure strips along the top and left edges of the plan, in metres. */
export function PlanRulers({ view, size, pointer }: PlanRulersProps) {
  const { scale } = view;
  const left = view.cx - (size.width * scale) / 2;
  const top = view.cy - (size.height * scale) / 2;
  const labelStep = LABEL_STEPS.find((step) => step / scale >= 60) ?? 1000;
  const tickStep = TICK_STEPS.find((step) => step / scale >= 6) ?? labelStep;
  const toX = (x: number) => (x - left) / scale;
  const toY = (y: number) => (y - top) / scale;
  const tickLength = (value: number) => {
    if (Math.abs(value / labelStep - Math.round(value / labelStep)) < 1e-6) return RULER_PX - 4;
    if (Math.abs(value / (tickStep * 5) - Math.round(value / (tickStep * 5))) < 1e-6) return 9;
    return 5;
  };
  const isLabel = (value: number) =>
    Math.abs(value / labelStep - Math.round(value / labelStep)) < 1e-6;
  const xTicks = multiples(left + RULER_PX * scale, left + size.width * scale, tickStep);
  const yTicks = multiples(top + RULER_PX * scale, top + size.height * scale, tickStep);

  return (
    <svg
      aria-hidden
      className="pointer-events-none absolute inset-0 h-full w-full text-app-muted select-none"
    >
      <rect x={0} y={0} width={size.width} height={RULER_PX} className="fill-app-surface/95" />
      <rect x={0} y={0} width={RULER_PX} height={size.height} className="fill-app-surface/95" />
      <line x1={0} x2={size.width} y1={RULER_PX} y2={RULER_PX} className="stroke-app-border" />
      <line x1={RULER_PX} x2={RULER_PX} y1={0} y2={size.height} className="stroke-app-border" />

      {xTicks.map((i) => {
        const value = i * tickStep;
        const x = toX(value);
        return (
          <g key={`x${i}`}>
            <line
              x1={x}
              x2={x}
              y1={RULER_PX}
              y2={RULER_PX - tickLength(value)}
              stroke="currentColor"
              strokeOpacity={0.7}
            />
            {isLabel(value) && (
              <text x={x + 3} y={10} fontSize={10} fill="currentColor">
                {number.format(value)} m
              </text>
            )}
          </g>
        );
      })}
      {yTicks.map((i) => {
        const value = i * tickStep;
        const y = toY(value);
        return (
          <g key={`y${i}`}>
            <line
              x1={RULER_PX}
              x2={RULER_PX - tickLength(value)}
              y1={y}
              y2={y}
              stroke="currentColor"
              strokeOpacity={0.7}
            />
            {isLabel(value) && (
              <text
                x={10}
                y={y - 3}
                fontSize={10}
                fill="currentColor"
                transform={`rotate(-90 10 ${y - 3})`}
              >
                {number.format(value)} m
              </text>
            )}
          </g>
        );
      })}

      {pointer && (
        <>
          <line
            x1={toX(pointer.x)}
            x2={toX(pointer.x)}
            y1={0}
            y2={RULER_PX}
            className="stroke-app-brand"
            strokeWidth={1.5}
          />
          <line
            x1={0}
            x2={RULER_PX}
            y1={toY(pointer.y)}
            y2={toY(pointer.y)}
            className="stroke-app-brand"
            strokeWidth={1.5}
          />
        </>
      )}
      <rect x={0} y={0} width={RULER_PX} height={RULER_PX} className="fill-app-surface" />
    </svg>
  );
}
