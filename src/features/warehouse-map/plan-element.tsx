import { clsx } from 'clsx';
import type { KeyboardEvent, PointerEvent } from 'react';
import type { WarehouseLayoutElement, WarehouseSlot } from '../../lib/api';
import { tr } from '../../i18n/tr';
import { isStorage } from './layout-model';

const SHAPE_CLASSES: Record<WarehouseLayoutElement['type'], string> = {
  SHELF: 'fill-app-chart-series-1/25 stroke-app-chart-series-1',
  CABINET: 'fill-app-chart-series-7/25 stroke-app-chart-series-7',
  AREA: 'fill-app-chart-series-4/15 stroke-app-chart-series-4',
  WALL: 'fill-app-muted stroke-app-muted',
  COLUMN: 'fill-app-muted stroke-app-muted',
  DOOR: 'fill-app-success/60 stroke-app-success',
};

interface PlanElementProps {
  element: WarehouseLayoutElement;
  metresPerPixel: number;
  isSelected?: boolean;
  /** Draws the element as misplaced. */
  isInvalid?: boolean;
  /** Slots of this element to light up (levels share one spot on the plan). */
  highlighted?: WarehouseSlot[];
  onPointerDown?: (event: PointerEvent<SVGGElement>) => void;
  /** Keyboard activation; also makes the element focusable. */
  onActivate?: () => void;
}

/** One shelf, cabinet, wall… seen from above. */
export function PlanElement({
  element,
  metresPerPixel: mpp,
  isSelected,
  isInvalid,
  highlighted = [],
  onPointerDown,
  onActivate,
}: PlanElementProps) {
  const { width, depth, x, y, rotation } = element;
  const storage = isStorage(element) ? element : null;
  const label = storage?.code ?? '';
  const fontSize = Math.min(13 * mpp, Math.max(width, depth) * 0.6);
  const bayWidth = storage ? width / storage.bays : width;
  const highlightedBays = [...new Set(highlighted.map((slot) => slot.bay))];
  const halo = 6 * mpp;
  const line = { vectorEffect: 'non-scaling-stroke' as const };

  function handleKeyDown(event: KeyboardEvent<SVGGElement>) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onActivate?.();
  }

  return (
    <g
      onPointerDown={onPointerDown}
      className={clsx(
        'outline-none [&:focus-visible>g>rect:first-child]:stroke-app-text',
        onPointerDown && 'cursor-pointer',
      )}
      {...(onActivate
        ? {
            role: 'button',
            tabIndex: 0,
            'aria-pressed': Boolean(isSelected),
            'aria-label': `${tr.crm.warehouseMap.typeLabels[element.type]} ${label}`.trim(),
            onKeyDown: handleKeyDown,
          }
        : {})}
    >
      <g transform={`translate(${x} ${y}) rotate(${rotation})`}>
        <rect
          x={-width / 2}
          y={-depth / 2}
          width={width}
          height={depth}
          className={clsx(
            isInvalid ? 'fill-app-danger/20 stroke-app-danger' : SHAPE_CLASSES[element.type],
          )}
          strokeWidth={isSelected ? 3 : 1.5}
          strokeDasharray={element.type === 'AREA' ? '6 4' : undefined}
          {...line}
        />
        {storage &&
          Array.from({ length: storage.bays - 1 }, (_, i) => (
            <line
              key={i}
              x1={-width / 2 + (i + 1) * bayWidth}
              x2={-width / 2 + (i + 1) * bayWidth}
              y1={-depth / 2}
              y2={depth / 2}
              className={SHAPE_CLASSES[element.type]}
              strokeWidth={1}
              strokeOpacity={0.6}
              {...line}
            />
          ))}
        {(element.type === 'SHELF' || element.type === 'CABINET') && (
          <line
            x1={-width / 2}
            x2={width / 2}
            y1={depth / 2}
            y2={depth / 2}
            className={SHAPE_CLASSES[element.type]}
            strokeWidth={4}
            {...line}
          />
        )}
        {highlightedBays.map((bay) => (
          <rect
            key={bay}
            x={-width / 2 + (bay - 1) * bayWidth}
            y={-depth / 2}
            width={bayWidth}
            height={depth}
            className="fill-app-chart-series-6 motion-safe:animate-pulse"
          />
        ))}
        {highlightedBays.length > 0 && (
          <rect
            x={-width / 2 - halo}
            y={-depth / 2 - halo}
            width={width + 2 * halo}
            height={depth + 2 * halo}
            rx={halo}
            fill="none"
            pointerEvents="none"
            className="stroke-app-chart-series-6 motion-safe:animate-pulse"
            strokeWidth={4}
            {...line}
          />
        )}
      </g>
      {label && (
        <text
          x={x}
          y={y}
          fontSize={fontSize}
          textAnchor="middle"
          dominantBaseline="central"
          pointerEvents="none"
          className="fill-app-text stroke-app-surface font-semibold [paint-order:stroke]"
          strokeWidth={3 * mpp}
          strokeOpacity={0.8}
        >
          {label}
        </text>
      )}
    </g>
  );
}

/** The warehouse floor with its outer walls. */
export function PlanFloor({ outline }: { outline: { x: number; y: number }[] }) {
  return (
    <polygon
      points={outline.map((p) => `${p.x},${p.y}`).join(' ')}
      className="fill-app-surface stroke-app-text"
      strokeWidth={5}
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
    />
  );
}
