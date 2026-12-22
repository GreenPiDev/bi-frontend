import { distance, type Point } from './layout-model';

const formatter = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });

/** Length of a wall, written at its middle. */
export function PlanLengthLabel({
  from,
  to,
  metresPerPixel: mpp,
}: {
  from: Point;
  to: Point;
  metresPerPixel: number;
}) {
  const length = distance(from, to);
  if (length < 30 * mpp) return null;
  // Beside the wall, on the outside of a clockwise outline.
  const offset = 16 * mpp;
  const x = (from.x + to.x) / 2 + ((to.y - from.y) / length) * offset;
  const y = (from.y + to.y) / 2 - ((to.x - from.x) / length) * offset;
  return (
    <text
      x={x}
      y={y}
      fontSize={12 * mpp}
      textAnchor="middle"
      dominantBaseline="central"
      pointerEvents="none"
      className="fill-app-text stroke-app-bg-elevated font-semibold [paint-order:stroke]"
      strokeWidth={4 * mpp}
    >
      {formatter.format(length)} m
    </text>
  );
}
