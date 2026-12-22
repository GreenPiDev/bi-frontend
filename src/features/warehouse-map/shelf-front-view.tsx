import { clsx } from 'clsx';
import type { WarehouseMapLocation, WarehouseSlot, WarehouseStorageElement } from '../../lib/api';
import { tr } from '../../i18n/tr';
import { slotKey } from './layout-model';

const strings = tr.crm.warehouseMap.panel;

interface ShelfFrontViewProps {
  element: WarehouseStorageElement;
  /** Products standing on this element. */
  locations: WarehouseMapLocation[];
  highlightedKeys: Set<string>;
  selectedSlot: WarehouseSlot | null;
  onSelectSlot: (slot: WarehouseSlot) => void;
}

const range = (count: number) => Array.from({ length: count }, (_, i) => i + 1);

/** The shelf as seen by someone standing in front of it: top level first, bay 1 on the left. */
export function ShelfFrontView({
  element,
  locations,
  highlightedKeys,
  selectedSlot,
  onSelectSlot,
}: ShelfFrontViewProps) {
  const counts = new Map<string, number>();
  for (const location of locations) {
    const key = slotKey(location);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const hasLevels = element.type !== 'AREA';

  return (
    <div className="overflow-x-auto">
      <div
        className="grid min-w-full gap-1"
        style={{
          gridTemplateColumns: `${hasLevels ? 'auto ' : ''}repeat(${element.bays}, minmax(2.25rem, 1fr))`,
        }}
      >
        {range(element.levels)
          .reverse()
          .flatMap((level) => [
            ...(hasLevels
              ? [
                  <span
                    key={`label-${level}`}
                    className="flex items-center pr-1 text-xs whitespace-nowrap text-app-muted"
                  >
                    {strings.levelShort(level)}
                  </span>,
                ]
              : []),
            ...range(element.bays).map((bay) => {
              const slot = { elementId: element.id, level, bay };
              const key = slotKey(slot);
              const count = counts.get(key) ?? 0;
              const isHighlighted = highlightedKeys.has(key);
              const isSelected = selectedSlot !== null && slotKey(selectedSlot) === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={strings.cellAria(level, bay, count)}
                  onClick={() => onSelectSlot(slot)}
                  className={clsx(
                    'flex h-9 cursor-pointer items-center justify-center rounded border text-xs font-semibold transition-colors',
                    isSelected ? 'border-app-brand ring-2 ring-app-brand/40' : 'border-app-border',
                    isHighlighted
                      ? 'bg-app-chart-series-6 text-white motion-safe:animate-pulse'
                      : count > 0
                        ? 'bg-app-chart-series-1/20 text-app-text hover:bg-app-chart-series-1/30'
                        : 'bg-app-bg text-app-muted hover:bg-app-bg-muted',
                  )}
                >
                  {count > 0 ? count : ''}
                </button>
              );
            }),
          ])}
        {hasLevels && <span />}
        {range(element.bays).map((bay) => (
          <span key={bay} className="text-center text-xs text-app-muted">
            {bay}
          </span>
        ))}
      </div>
    </div>
  );
}
