import type { PointerEvent } from 'react';
import type { WarehouseLayoutElement } from '../../lib/api';
import { normalizeAngle, rotatePoint, round, snap, toPlan } from './layout-model';
import { startPlanDrag } from './plan-drag';

interface ElementHandlesProps {
  element: WarehouseLayoutElement;
  metresPerPixel: number;
  onChange: (changes: Partial<WarehouseLayoutElement>, mergeKey: string) => void;
}

const MIN_SIZE = 0.1;
const ROTATION_STEP = 15;

/** Resize and turn handles of the selected element. */
export function ElementHandles({ element, metresPerPixel: mpp, onChange }: ElementHandlesProps) {
  const corner = toPlan(element, { x: element.width / 2, y: element.depth / 2 });
  const knobOffset = { x: 0, y: -element.depth / 2 - 28 * mpp };
  const knob = toPlan(element, knobOffset);
  const edge = toPlan(element, { x: 0, y: -element.depth / 2 });

  function handleResize(event: PointerEvent) {
    if (event.button !== 0) return;
    event.stopPropagation();
    const mergeKey = `resize-${event.timeStamp}`;
    startPlanDrag(event, mpp, {
      onMove: (dx, dy) => {
        const local = rotatePoint({ x: dx, y: dy }, -element.rotation);
        const width = Math.max(MIN_SIZE, snap(element.width + local.x));
        const depth = Math.max(MIN_SIZE, snap(element.depth + local.y));
        // The opposite corner stays put.
        const centre = toPlan(element, {
          x: (width - element.width) / 2,
          y: (depth - element.depth) / 2,
        });
        onChange({ width, depth, x: round(centre.x), y: round(centre.y) }, mergeKey);
      },
    });
  }

  function handleRotate(event: PointerEvent) {
    if (event.button !== 0) return;
    event.stopPropagation();
    const mergeKey = `rotate-${event.timeStamp}`;
    startPlanDrag(event, mpp, {
      onMove: (dx, dy, move) => {
        const angle =
          (Math.atan2(knob.y + dy - element.y, knob.x + dx - element.x) * 180) / Math.PI + 90;
        const step = move.shiftKey ? 1 : ROTATION_STEP;
        onChange({ rotation: normalizeAngle(Math.round(angle / step) * step) }, mergeKey);
      },
    });
  }

  const handle = {
    className: 'fill-app-surface stroke-app-brand',
    strokeWidth: 2,
    vectorEffect: 'non-scaling-stroke' as const,
  };
  return (
    <>
      <line
        x1={edge.x}
        y1={edge.y}
        x2={knob.x}
        y2={knob.y}
        className="stroke-app-brand"
        strokeWidth={1.5}
        vectorEffect="non-scaling-stroke"
        pointerEvents="none"
      />
      <circle
        {...handle}
        cx={knob.x}
        cy={knob.y}
        r={7 * mpp}
        style={{ cursor: 'grab' }}
        onPointerDown={handleRotate}
      />
      <rect
        {...handle}
        x={corner.x - 6 * mpp}
        y={corner.y - 6 * mpp}
        width={12 * mpp}
        height={12 * mpp}
        style={{ cursor: 'nwse-resize' }}
        onPointerDown={handleResize}
      />
    </>
  );
}
