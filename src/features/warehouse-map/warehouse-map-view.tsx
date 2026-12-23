import { clsx } from 'clsx';
import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import type {
  WarehouseLayoutModel,
  WarehouseMap,
  WarehouseMapLocation,
  WarehouseSlot,
} from '../../lib/api';
import { tr } from '../../i18n/tr';
import { boundsOf, elementCorners, isStorage, slotKey } from './layout-model';
import { PlanCanvas } from './plan-canvas';
import { startPlanDrag } from './plan-drag';
import { PlanElement } from './plan-element';
import { PlanSpaces } from './plan-spaces';
import { ShelfPanel } from './shelf-panel';
import { StorageHoverCard } from './storage-hover-card';
import { slotLabel } from './slot-label';

const WarehouseScene3d = lazy(() => import('./warehouse-scene-3d'));
const strings = tr.crm.warehouseMap;

interface Selection {
  elementId: string;
  slot: WarehouseSlot | null;
}

interface Hover {
  elementId: string;
  /** Set when the pointer is on one slot's box (3D); null: the whole element. */
  slot: WarehouseSlot | null;
  clientX: number;
  clientY: number;
}

interface WarehouseMapViewProps {
  map: WarehouseMap & { model: WarehouseLayoutModel };
  mode: '2d' | '3d';
  /** The product being looked for. */
  productId: string | null;
  productName: string | null;
  canEdit: boolean;
}

/**
 * The plan or 3D model with the contents of the selected shelf beside it. Mount with a key of
 * warehouse + product: a new search starts from a clean selection.
 */
export function WarehouseMapView({
  map,
  mode,
  productId,
  productName,
  canEdit,
}: WarehouseMapViewProps) {
  const { model, locations } = map;
  // undefined = nothing chosen by hand yet, so the first place of the product is shown.
  const [chosen, setChosen] = useState<Selection | null | undefined>(undefined);
  const [chosenFocus, setChosenFocus] = useState<WarehouseSlot | null>(null);
  const [hover, setHover] = useState<Hover | null>(null);

  const highlighted = useMemo(
    () => (productId ? locations.filter((location) => location.productId === productId) : []),
    [locations, productId],
  );
  const highlightedKeys = useMemo(() => new Set(highlighted.map(slotKey)), [highlighted]);
  const bounds = useMemo(
    () =>
      boundsOf([
        ...model.spaces.flatMap((space) => space.outline),
        ...model.elements.flatMap(elementCorners),
      ]),
    [model],
  );
  const storageById = useMemo(
    () => new Map(model.elements.filter(isStorage).map((element) => [element.id, element])),
    [model],
  );

  const locationsByElement = useMemo(() => {
    const groups = new Map<string, WarehouseMapLocation[]>();
    for (const location of locations) {
      groups.set(location.elementId, [...(groups.get(location.elementId) ?? []), location]);
    }
    return groups;
  }, [locations]);

  // Only elements that hold products get a card; dragging (a pressed button) hides it.
  const handleHover = useCallback(
    (target: { elementId: string; slot: WarehouseSlot | null } | null, x: number, y: number) =>
      setHover(
        target && locationsByElement.has(target.elementId)
          ? { ...target, clientX: x, clientY: y }
          : null,
      ),
    [locationsByElement],
  );
  const hoveredElement = hover ? storageById.get(hover.elementId) : undefined;
  const hoveredLocations = useMemo(() => {
    const onElement = hover ? locationsByElement.get(hover.elementId) : undefined;
    const slot = hover?.slot;
    return slot ? onElement?.filter((l) => slotKey(l) === slotKey(slot)) : onElement;
  }, [hover, locationsByElement]);

  const firstPlace = highlighted.at(0) ?? null;
  const focus = chosenFocus ?? firstPlace;
  const selected = useMemo<Selection | null>(
    () =>
      chosen !== undefined
        ? chosen
        : firstPlace && { elementId: firstPlace.elementId, slot: firstPlace },
    [chosen, firstPlace],
  );
  const selectedElement = selected ? storageById.get(selected.elementId) : undefined;

  const selectSlot = useCallback(
    (slot: WarehouseSlot) => setChosen({ elementId: slot.elementId, slot }),
    [],
  );

  const foundName = firstPlace?.productName ?? productName ?? strings.thisProduct;

  return (
    <div className="flex flex-col gap-3">
      {productId && (
        <div
          role="status"
          className={clsx(
            'flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm text-app-text',
            firstPlace
              ? 'border-app-chart-series-6 bg-app-chart-series-6/10'
              : 'border-app-border bg-app-bg-elevated',
          )}
        >
          {firstPlace ? (
            <>
              <span className="font-semibold">{strings.foundAt(foundName)}</span>
              {highlighted.map((location) => {
                const element = storageById.get(location.elementId);
                return (
                  element && (
                    <button
                      key={location.id}
                      type="button"
                      onClick={() => {
                        selectSlot(location);
                        // A fresh object makes the 3D camera fly even to the same slot again.
                        setChosenFocus({ ...location });
                      }}
                      className="cursor-pointer rounded-full bg-app-chart-series-6 px-3 py-1 text-xs font-semibold text-white"
                    >
                      {slotLabel(element, location)}
                    </button>
                  )
                );
              })}
            </>
          ) : (
            <span>
              {strings.notInThisWarehouse(foundName)} {canEdit && strings.placeHint}
            </span>
          )}
        </div>
      )}

      {hoveredElement && hoveredLocations && hoveredLocations.length > 0 && hover && (
        <StorageHoverCard
          element={hoveredElement}
          locations={hoveredLocations}
          slot={hover.slot}
          clientX={hover.clientX}
          clientY={hover.clientY}
        />
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="h-[60vh] min-h-96">
          {mode === '2d' ? (
            <PlanCanvas
              bounds={bounds}
              className="h-full"
              onBackgroundClick={() => setChosen(null)}
            >
              {(metresPerPixel) => (
                <>
                  <PlanSpaces spaces={model.spaces} metresPerPixel={metresPerPixel} />
                  {model.elements.map((element) => (
                    <PlanElement
                      key={element.id}
                      element={element}
                      metresPerPixel={metresPerPixel}
                      isSelected={element.id === selected?.elementId}
                      highlighted={highlighted.filter((l) => l.elementId === element.id)}
                      {...(isStorage(element)
                        ? {
                            onActivate: () => setChosen({ elementId: element.id, slot: null }),
                            onPointerMove: (event) =>
                              handleHover(
                                event.buttons === 0 ? { elementId: element.id, slot: null } : null,
                                event.clientX,
                                event.clientY,
                              ),
                            onPointerLeave: () => setHover(null),
                            onPointerDown: (event) => {
                              if (event.button !== 0) return;
                              event.stopPropagation();
                              setHover(null);
                              startPlanDrag(event, metresPerPixel, {
                                onMove: () => {},
                                onEnd: (moved) => {
                                  if (!moved) setChosen({ elementId: element.id, slot: null });
                                },
                              });
                            },
                          }
                        : {})}
                    />
                  ))}
                </>
              )}
            </PlanCanvas>
          ) : (
            <div className="h-full overflow-hidden rounded-lg border border-app-border bg-app-bg-elevated">
              <Suspense
                fallback={<p className="p-6 text-sm text-app-muted">{tr.common.loading}</p>}
              >
                <WarehouseScene3d
                  model={model}
                  occupied={locations}
                  highlighted={highlighted}
                  selected={selected}
                  focus={focus}
                  onSelect={selectSlot}
                  onHover={handleHover}
                />
              </Suspense>
            </div>
          )}
        </div>
        <aside className="rounded-lg border border-app-border bg-app-surface p-4">
          {selectedElement ? (
            <ShelfPanel
              warehouseId={map.warehouseId}
              element={selectedElement}
              locations={locations}
              highlightedKeys={highlightedKeys}
              selectedSlot={selected?.slot ?? null}
              canEdit={canEdit}
              onSelectSlot={selectSlot}
              onClose={() => setChosen(null)}
            />
          ) : (
            <p className="text-sm text-app-muted">{strings.panel.empty}</p>
          )}
        </aside>
      </div>
    </div>
  );
}
