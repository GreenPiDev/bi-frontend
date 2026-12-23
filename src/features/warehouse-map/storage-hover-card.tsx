import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { WarehouseMapLocation, WarehouseSlot, WarehouseStorageElement } from '../../lib/api';
import { slotLabel } from './slot-label';
import { tr } from '../../i18n/tr';

const strings = tr.crm.warehouseMap.hoverCard;
const OFFSET_PX = 16;
const MAX_ROWS = 12;

interface StorageHoverCardProps {
  element: WarehouseStorageElement;
  /** Products of this element, or of `slot` only when it is given. */
  locations: WarehouseMapLocation[];
  /** One slot's box is hovered (3D): the card names it instead of each row's place. */
  slot?: WarehouseSlot | null;
  /** Pointer position in viewport pixels. */
  clientX: number;
  clientY: number;
}

/** Floating list of what is stored in a shelf, cabinet or area, shown on hover. */
export function StorageHoverCard({
  element,
  locations,
  slot,
  clientX,
  clientY,
}: StorageHoverCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  useLayoutEffect(() => {
    const card = cardRef.current;
    if (card) setSize({ width: card.offsetWidth, height: card.offsetHeight });
  }, [element.id, locations, slot]);

  const sorted = [...locations].sort((a, b) => a.level - b.level || a.bay - b.bay);
  const shown = sorted.slice(0, MAX_ROWS);
  const left =
    size && clientX + OFFSET_PX + size.width > window.innerWidth
      ? clientX - OFFSET_PX - size.width
      : clientX + OFFSET_PX;
  const top =
    size && clientY + OFFSET_PX + size.height > window.innerHeight
      ? Math.max(8, clientY - OFFSET_PX - size.height)
      : clientY + OFFSET_PX;

  return createPortal(
    <div
      ref={cardRef}
      role="tooltip"
      className="pointer-events-none fixed z-[110] w-80 rounded-lg border border-app-border bg-app-surface p-3 text-sm text-app-text shadow-lg"
      style={{ left, top, visibility: size ? 'visible' : 'hidden' }}
    >
      <p className="font-semibold">
        {tr.crm.warehouseMap.typeLabels[element.type]}{' '}
        {slot ? slotLabel(element, slot) : element.code}
      </p>
      <p className="mb-2 text-xs text-app-muted">{strings.count(locations.length)}</p>
      <ul className="flex flex-col divide-y divide-app-border">
        {shown.map((location) => (
          <li key={location.id} className="flex items-start justify-between gap-3 py-1.5">
            <span className="min-w-0">
              <span className="block truncate font-medium">{location.productName}</span>
              {location.sku && (
                <span className="block truncate text-xs text-app-muted">{location.sku}</span>
              )}
            </span>
            <span className="flex shrink-0 flex-col items-end gap-0.5">
              {location.quantity !== null && (
                <span className="font-semibold whitespace-nowrap">
                  {tr.crm.warehouseMap.quantity(location.quantity, location.unit)}
                </span>
              )}
              {!slot && (
                <span className="rounded bg-app-bg px-1.5 py-0.5 text-xs whitespace-nowrap text-app-muted">
                  {element.type === 'AREA'
                    ? strings.areaPlace(location.bay)
                    : strings.place(location.level, location.bay)}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
      {sorted.length > shown.length && (
        <p className="mt-1 text-xs text-app-muted">{strings.more(sorted.length - shown.length)}</p>
      )}
    </div>,
    document.body,
  );
}
