import type { WarehouseSpace } from '../../lib/api';
import { tr } from '../../i18n/tr';
import { boundsOf } from './layout-model';

interface PlanSpacesProps {
  spaces: WarehouseSpace[];
  metresPerPixel: number;
  /** Drawn faintly behind a space being drawn. */
  faint?: boolean;
}

/** The floor and outer walls of every space, each named above it when there are several. */
export function PlanSpaces({ spaces, metresPerPixel: mpp, faint }: PlanSpacesProps) {
  const showNames = spaces.length > 1;
  return (
    <g opacity={faint ? 0.45 : undefined} pointerEvents={faint ? 'none' : undefined}>
      {spaces.map((space, i) => (
        <polygon
          key={i}
          points={space.outline.map((p) => `${p.x},${p.y}`).join(' ')}
          className="fill-app-surface stroke-app-text"
          strokeWidth={5}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {showNames &&
        spaces.map((space, i) => {
          if (space.outline.length === 0) return null;
          const bounds = boundsOf(space.outline);
          return (
            <text
              key={i}
              x={bounds.minX}
              y={bounds.minY - 22 * mpp}
              fontSize={13 * mpp}
              fontWeight={700}
              pointerEvents="none"
              className="fill-app-muted"
            >
              {space.name.trim() || tr.crm.warehouseMap.editor.spaces.defaultName(i + 1)}
            </text>
          );
        })}
    </g>
  );
}
