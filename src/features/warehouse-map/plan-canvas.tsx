import { clsx } from 'clsx';
import { Maximize, Minus, Plus } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { IconActionButton } from '../../components/ui/icon-action-button';
import { tr } from '../../i18n/tr';
import type { Bounds, Point } from './layout-model';
import { startPlanDrag } from './plan-drag';
import { PlanRulers, RULER_PX } from './plan-rulers';

const MIN_SCALE = 0.002;
const MAX_SCALE = 0.5;
const FIT_PADDING_PX = 56;
const strings = tr.crm.warehouseMap;

interface View {
  /** Plan point in the middle of the canvas. */
  cx: number;
  cy: number;
  /** Metres per screen pixel. */
  scale: number;
}

function fitView(bounds: Bounds, size: { width: number; height: number }): View {
  const width = Math.max(size.width - 2 * FIT_PADDING_PX, 50);
  const height = Math.max(size.height - 2 * FIT_PADDING_PX, 50);
  return {
    cx: (bounds.minX + bounds.maxX) / 2,
    cy: (bounds.minY + bounds.maxY) / 2,
    scale: clampScale(
      Math.max((bounds.maxX - bounds.minX) / width, (bounds.maxY - bounds.minY) / height),
    ),
  };
}

/** Widens the bounds up and left so the fitted plan does not hide under the rulers. */
function withRulerRoom(bounds: Bounds, size: { width: number; height: number }): Bounds {
  const scaleX = (bounds.maxX - bounds.minX) / Math.max(size.width - 2 * FIT_PADDING_PX, 50);
  const scaleY = (bounds.maxY - bounds.minY) / Math.max(size.height - 2 * FIT_PADDING_PX, 50);
  const room = RULER_PX * Math.max(scaleX, scaleY);
  return { ...bounds, minX: bounds.minX - room, minY: bounds.minY - room };
}

function clampScale(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

/** Smallest round step whose grid lines stay readably far apart. */
function gridStep(scale: number): number {
  return [0.5, 1, 2, 5, 10, 20].find((step) => step / scale >= 24) ?? 50;
}

function Grid({ view, size }: { view: View; size: { width: number; height: number } }) {
  const step = gridStep(view.scale);
  const left = view.cx - (size.width * view.scale) / 2;
  const top = view.cy - (size.height * view.scale) / 2;
  const lines = (from: number, length: number) => {
    const first = Math.ceil(from / step);
    const count = Math.floor((from + length) / step) - first + 1;
    return Array.from({ length: Math.max(count, 0) }, (_, i) => first + i);
  };
  const bottom = top + size.height * view.scale;
  const right = left + size.width * view.scale;
  const stroke = (index: number) => ({
    className: 'stroke-app-border',
    strokeOpacity: index % 5 === 0 ? 1 : 0.5,
    strokeWidth: 1,
    vectorEffect: 'non-scaling-stroke' as const,
  });
  return (
    <g pointerEvents="none">
      {lines(left, right - left).map((i) => (
        <line key={`x${i}`} x1={i * step} x2={i * step} y1={top} y2={bottom} {...stroke(i)} />
      ))}
      {lines(top, bottom - top).map((i) => (
        <line key={`y${i}`} y1={i * step} y2={i * step} x1={left} x2={right} {...stroke(i)} />
      ))}
    </g>
  );
}

interface PlanCanvasProps {
  /** What to show until the user zooms or pans. */
  bounds: Bounds;
  className?: string;
  crosshair?: boolean;
  /** A click (not a pan) that no child claimed. */
  onBackgroundClick?: (point: Point, metresPerPixel: number) => void;
  onHover?: (point: Point, metresPerPixel: number) => void;
  /** Tape-measure strips along the top and left edges, for drawing to size. */
  rulers?: boolean;
  /** Children draw in metres; `metresPerPixel` keeps text and strokes constant on screen. */
  children: (metresPerPixel: number) => ReactNode;
}

/** Zoomable, pannable drawing surface for a warehouse plan. */
export function PlanCanvas({
  bounds,
  className,
  crosshair,
  onBackgroundClick,
  onHover,
  rulers,
  children,
}: PlanCanvasProps) {
  const [pointer, setPointer] = useState<Point | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ width: 800, height: 520 });
  // null = keep fitting the whole plan; set as soon as the user touches the canvas, so the
  // plan does not move under the pointer while it is being edited.
  const [ownView, setOwnView] = useState<View | null>(null);
  const view = ownView ?? fitView(rulers ? withRulerRoom(bounds, size) : bounds, size);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setSize({ width, height });
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  const zoomAt = useCallback(
    (factor: number, offsetX = 0, offsetY = 0) => {
      setOwnView((previous) => {
        const current = previous ?? fitView(bounds, size);
        const scale = clampScale(current.scale * factor);
        // The plan point under the pointer stays where it is.
        return {
          cx: current.cx + offsetX * (current.scale - scale),
          cy: current.cy + offsetY * (current.scale - scale),
          scale,
        };
      });
    },
    [bounds, size],
  );

  // React attaches wheel listeners as passive; preventing the page scroll needs a real one.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    function handleWheel(event: WheelEvent) {
      event.preventDefault();
      const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
      zoomAt(
        Math.exp(Math.max(-100, Math.min(100, event.deltaY)) * 0.002),
        event.clientX - rect.left - rect.width / 2,
        event.clientY - rect.top - rect.height / 2,
      );
    }
    svg.addEventListener('wheel', handleWheel, { passive: false });
    return () => svg.removeEventListener('wheel', handleWheel);
  }, [zoomAt]);

  function pointAt(clientX: number, clientY: number, rect: DOMRect): Point {
    return {
      x: view.cx + (clientX - rect.left - rect.width / 2) * view.scale,
      y: view.cy + (clientY - rect.top - rect.height / 2) * view.scale,
    };
  }

  function handlePointerDown(event: ReactPointerEvent<SVGSVGElement>) {
    if (event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const point = pointAt(event.clientX, event.clientY, rect);
    startPlanDrag(event, view.scale, {
      onMove: (dx, dy) => setOwnView({ ...view, cx: view.cx - dx, cy: view.cy - dy }),
      onEnd: (moved) => {
        if (!moved) onBackgroundClick?.(point, view.scale);
      },
    });
  }

  return (
    <div
      className={clsx(
        'relative overflow-hidden rounded-lg border border-app-border bg-app-bg-elevated',
        className,
      )}
    >
      <svg
        ref={svgRef}
        role="group"
        aria-label={strings.planAria}
        className={clsx(
          'h-full w-full touch-none select-none',
          crosshair ? 'cursor-crosshair' : 'cursor-grab',
        )}
        viewBox={[
          view.cx - (size.width * view.scale) / 2,
          view.cy - (size.height * view.scale) / 2,
          size.width * view.scale,
          size.height * view.scale,
        ].join(' ')}
        onPointerDownCapture={() => setOwnView(view)}
        onPointerDown={handlePointerDown}
        onPointerMove={
          onHover || rulers
            ? (event) => {
                const point = pointAt(
                  event.clientX,
                  event.clientY,
                  event.currentTarget.getBoundingClientRect(),
                );
                if (rulers) setPointer(point);
                onHover?.(point, view.scale);
              }
            : undefined
        }
        onPointerLeave={rulers ? () => setPointer(null) : undefined}
      >
        <Grid view={view} size={size} />
        {children(view.scale)}
      </svg>
      {rulers && <PlanRulers view={view} size={size} pointer={pointer} />}
      <div className="absolute right-2 bottom-2 flex flex-col rounded-lg border border-app-border bg-app-surface">
        <IconActionButton
          icon={Plus}
          iconSize={16}
          tooltip={strings.zoomIn}
          onClick={() => zoomAt(0.8)}
        />
        <IconActionButton
          icon={Minus}
          iconSize={16}
          tooltip={strings.zoomOut}
          onClick={() => zoomAt(1.25)}
        />
        <IconActionButton
          icon={Maximize}
          iconSize={16}
          tooltip={strings.zoomFit}
          onClick={() => setOwnView(null)}
        />
      </div>
    </div>
  );
}
