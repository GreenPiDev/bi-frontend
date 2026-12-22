import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/button';
import { useToast } from '../../components/ui/toast-context';
import type { WarehouseLayoutModel } from '../../lib/api';
import { tr } from '../../i18n/tr';
import { boundsOf, distance, isSimplePolygon, snapToGuides, type Point } from './layout-model';
import { PlanCanvas } from './plan-canvas';
import { isKeyForOthers } from './plan-drag';
import { PlanElement } from './plan-element';
import { PlanLengthLabel } from './plan-length-label';

const strings = tr.crm.warehouseMap.editor.drawing;
const CLOSE_DISTANCE_PX = 14;
const GUIDE_TOLERANCE_PX = 8;
const EMPTY_BOUNDS = { minX: 0, minY: 0, maxX: 30, maxY: 18 };

interface OutlineDrawingProps {
  /** Existing plan, shown faintly while its walls are redrawn. */
  model: WarehouseLayoutModel;
  onFinish: (outline: Point[]) => void;
  onCancel: () => void;
}

/** Corner-by-corner drawing of the outer walls. */
export function OutlineDrawing({ model, onFinish, onCancel }: OutlineDrawingProps) {
  const toast = useToast();
  const [points, setPoints] = useState<Point[]>([]);
  const [cursor, setCursor] = useState<Point | null>(null);
  const [bounds] = useState(() =>
    model.outline.length > 0 ? boundsOf(model.outline) : EMPTY_BOUNDS,
  );
  const last = points.at(-1);

  function finish(corners: Point[]) {
    if (isSimplePolygon(corners)) onFinish(corners);
    else toast.error(strings.crossing);
  }

  const snapped = (raw: Point, metresPerPixel: number) =>
    snapToGuides(
      raw,
      [last, points.at(0)].filter((p) => p !== undefined),
      GUIDE_TOLERANCE_PX * metresPerPixel,
    );

  function handleClick(raw: Point, metresPerPixel: number) {
    const first = points.at(0);
    if (first && points.length >= 3 && distance(raw, first) <= CLOSE_DISTANCE_PX * metresPerPixel) {
      finish(points);
      return;
    }
    const point = snapped(raw, metresPerPixel);
    if (last && distance(point, last) < 0.05) return;
    setPoints([...points, point]);
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (isKeyForOthers(event)) return;
      if (event.key === 'Escape') onCancel();
      // On a focused button, Enter already means "press it".
      if (event.target instanceof HTMLButtonElement) return;
      if (event.key === 'Backspace') {
        event.preventDefault();
        setPoints((current) => current.slice(0, -1));
      }
      if (event.key === 'Enter' && points.length >= 3) finish(points);
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  return (
    <div className="mt-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-64 flex-1 text-sm text-app-muted">{strings.hint}</p>
        <Button type="button" disabled={points.length < 3} onClick={() => finish(points)}>
          {strings.finish}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={points.length === 0}
          onClick={() => setPoints(points.slice(0, -1))}
        >
          {strings.undoPoint}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          {strings.cancel}
        </Button>
      </div>
      <PlanCanvas
        bounds={bounds}
        crosshair
        className="h-[70vh] min-h-96"
        onBackgroundClick={handleClick}
        onHover={(raw, metresPerPixel) => setCursor(snapped(raw, metresPerPixel))}
      >
        {(mpp) => (
          <>
            <g pointerEvents="none" opacity={0.35}>
              {model.elements.map((element) => (
                <PlanElement key={element.id} element={element} metresPerPixel={mpp} />
              ))}
            </g>
            <g pointerEvents="none">
              <polyline
                points={points.map((p) => `${p.x},${p.y}`).join(' ')}
                className="fill-app-brand/10 stroke-app-text"
                strokeWidth={4}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
              {points.slice(1).map((point, i) => (
                <PlanLengthLabel key={i} from={points[i]} to={point} metresPerPixel={mpp} />
              ))}
              {last && cursor && (
                <>
                  <line
                    x1={last.x}
                    y1={last.y}
                    x2={cursor.x}
                    y2={cursor.y}
                    className="stroke-app-brand"
                    strokeWidth={2}
                    strokeDasharray="6 4"
                    vectorEffect="non-scaling-stroke"
                  />
                  <PlanLengthLabel from={last} to={cursor} metresPerPixel={mpp} />
                </>
              )}
              {points.map((point, i) => (
                <circle
                  key={i}
                  cx={point.x}
                  cy={point.y}
                  r={(i === 0 ? 8 : 5) * mpp}
                  className="fill-app-surface stroke-app-brand"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {cursor && (
                <circle cx={cursor.x} cy={cursor.y} r={3 * mpp} className="fill-app-brand" />
              )}
            </g>
          </>
        )}
      </PlanCanvas>
    </div>
  );
}
