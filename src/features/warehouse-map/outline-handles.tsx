import type { PointerEvent } from 'react';
import type { LayoutUpdate } from './use-layout-history';
import { round, snapToGuides, type Point } from './layout-model';
import { startPlanDrag } from './plan-drag';
import { PlanLengthLabel } from './plan-length-label';

/** `space`: which space's walls; `index`: wall (corner → corner + 1) or corner number. */
export type EditorSelection =
  | { kind: 'element'; id: string }
  | { kind: 'wall'; space: number; index: number }
  | { kind: 'corner'; space: number; index: number }
  | null;

interface OutlineHandlesProps {
  space: number;
  outline: Point[];
  metresPerPixel: number;
  selection: EditorSelection;
  onSelect: (selection: EditorSelection) => void;
  onChange: (update: LayoutUpdate, mergeKey: string) => void;
}

/** Draggable corners, "add a corner" dots and clickable walls of the outline. */
export function OutlineHandles({
  space,
  outline,
  metresPerPixel: mpp,
  selection,
  onSelect,
  onChange,
}: OutlineHandlesProps) {
  const n = outline.length;

  /** `inserted`: the dragged corner is new, placed after corner `index - 1`. */
  function dragCorner(event: PointerEvent, index: number, from: Point, inserted: boolean) {
    if (event.button !== 0) return;
    event.stopPropagation();
    const mergeKey = `corner-${event.timeStamp}`;
    const guides = inserted
      ? [outline[index - 1], outline[index % n]]
      : [outline[(index + n - 1) % n], outline[(index + 1) % n]];
    startPlanDrag(event, mpp, {
      onMove: (dx, dy) => {
        const moved = snapToGuides({ x: from.x + dx, y: from.y + dy }, guides, 8 * mpp);
        const next = inserted ? outline.toSpliced(index, 0, moved) : outline.with(index, moved);
        onChange(
          (model) => ({
            ...model,
            spaces: model.spaces.with(space, { ...model.spaces[space], outline: next }),
          }),
          mergeKey,
        );
        onSelect({ kind: 'corner', space, index });
      },
      onEnd: (moved) => {
        if (!moved && !inserted) onSelect({ kind: 'corner', space, index });
      },
    });
  }

  return (
    <>
      {outline.map((a, i) => {
        const b = outline[(i + 1) % n];
        const middle = { x: round((a.x + b.x) / 2), y: round((a.y + b.y) / 2) };
        const isSelected =
          selection?.kind === 'wall' && selection.space === space && selection.index === i;
        return (
          <g key={i}>
            <line
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              className={
                isSelected
                  ? 'cursor-pointer stroke-app-brand'
                  : 'cursor-pointer stroke-transparent hover:stroke-app-brand/50'
              }
              strokeWidth={isSelected ? 7 : 14}
              vectorEffect="non-scaling-stroke"
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                event.stopPropagation();
                onSelect({ kind: 'wall', space, index: i });
              }}
            />
            <PlanLengthLabel from={a} to={b} metresPerPixel={mpp} />
            {Math.hypot(b.x - a.x, b.y - a.y) > 60 * mpp && (
              <circle
                cx={middle.x}
                cy={middle.y}
                r={5 * mpp}
                className="cursor-move fill-app-brand/40 hover:fill-app-brand"
                onPointerDown={(event) => dragCorner(event, i + 1, middle, true)}
              />
            )}
          </g>
        );
      })}
      {outline.map((corner, i) => (
        <circle
          key={i}
          cx={corner.x}
          cy={corner.y}
          r={7 * mpp}
          className={
            selection?.kind === 'corner' && selection.space === space && selection.index === i
              ? 'cursor-move fill-app-brand stroke-app-brand'
              : 'cursor-move fill-app-surface stroke-app-brand'
          }
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
          onPointerDown={(event) => dragCorner(event, i, corner, false)}
        />
      ))}
    </>
  );
}
