import { clsx } from 'clsx';
import { Pencil, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { IconActionButton } from '../../components/ui/icon-action-button';
import { useToast } from '../../components/ui/toast-context';
import { Tooltip } from '../../components/ui/tooltip';
import {
  ApiError,
  type WarehouseMapLocation,
  type WarehouseSlot,
  type WarehouseStorageElement,
} from '../../lib/api';
import { tr } from '../../i18n/tr';
import { AddProductToSlot } from './add-product-to-slot';
import { LocationQuantityModal } from './location-quantity-modal';
import { slotKey } from './layout-model';
import { ShelfFrontView } from './shelf-front-view';
import { slotLabel } from './slot-label';
import {
  useDeleteProductLocationMutation,
  useUpdateProductLocationMutation,
} from './use-warehouse-map';

const strings = tr.crm.warehouseMap;
const metres = (value: number) =>
  new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(value);

interface ShelfPanelProps {
  warehouseId: string;
  element: WarehouseStorageElement;
  locations: WarehouseMapLocation[];
  highlightedKeys: Set<string>;
  selectedSlot: WarehouseSlot | null;
  canEdit: boolean;
  onSelectSlot: (slot: WarehouseSlot) => void;
  onClose: () => void;
}

/** What stands on one shelf, slot by slot. */
export function ShelfPanel({
  warehouseId,
  element,
  locations,
  highlightedKeys,
  selectedSlot,
  canEdit,
  onSelectSlot,
  onClose,
}: ShelfPanelProps) {
  const toast = useToast();
  const deleteMutation = useDeleteProductLocationMutation(warehouseId);
  const updateMutation = useUpdateProductLocationMutation(warehouseId);
  const [editing, setEditing] = useState<WarehouseMapLocation | null>(null);
  /** Amount of a product in all its slots in this warehouse, optionally leaving one out. */
  const placedOf = (productId: string, exceptId?: string) =>
    locations
      .filter((l) => l.productId === productId && l.id !== exceptId)
      .reduce((sum, l) => sum + (l.quantity ?? 0), 0);
  const onElement = locations.filter((location) => location.elementId === element.id);
  const selectedKey = selectedSlot && slotKey(selectedSlot);
  const visible = selectedKey
    ? onElement.filter((location) => slotKey(location) === selectedKey)
    : [...onElement].sort((a, b) => a.level - b.level || a.bay - b.bay);

  function handleRemove(location: WarehouseMapLocation) {
    deleteMutation.mutate(location.id, {
      onSuccess: () => toast.success(strings.panel.removeSuccess),
      onError: (error) =>
        toast.error(error instanceof ApiError ? error.message : tr.common.unexpectedError),
    });
  }

  function handleEdit(quantity: number | null) {
    if (!editing) return;
    updateMutation.mutate(
      { locationId: editing.id, quantity },
      {
        onSuccess: () => {
          setEditing(null);
          toast.success(strings.panel.editSuccess);
        },
        onError: (error) =>
          toast.error(error instanceof ApiError ? error.message : tr.common.unexpectedError),
      },
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-app-text">
            {strings.typeLabels[element.type]} {element.code}
          </h2>
          <p className="text-xs text-app-muted">
            {element.type === 'AREA'
              ? strings.panel.areaDimensions(metres(element.width), metres(element.depth))
              : strings.panel.dimensions(
                  metres(element.width),
                  metres(element.depth),
                  metres(element.height),
                )}
          </p>
        </div>
        <IconActionButton icon={X} iconSize={18} tooltip={strings.panel.close} onClick={onClose} />
      </div>

      <div className="flex flex-col gap-2">
        {element.type !== 'AREA' && (
          <h3 className="text-xs font-semibold text-app-muted">{strings.panel.frontView}</h3>
        )}
        <ShelfFrontView
          element={element}
          locations={onElement}
          highlightedKeys={highlightedKeys}
          selectedSlot={selectedSlot}
          onSelectSlot={onSelectSlot}
        />
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-app-text">
          {selectedSlot ? slotLabel(element, selectedSlot) : strings.panel.allProducts}
        </h3>
        {visible.length === 0 ? (
          <p className="text-sm text-app-muted">{strings.panel.noProducts}</p>
        ) : (
          <ul className="flex max-h-72 flex-col divide-y divide-app-border overflow-y-auto">
            {visible.map((location) => (
              <li key={location.id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p
                    className={clsx(
                      'text-sm font-semibold break-words',
                      highlightedKeys.has(slotKey(location))
                        ? 'text-app-chart-series-6'
                        : 'text-app-text',
                    )}
                  >
                    {location.productName}
                  </p>
                  <p className="text-xs text-app-muted">
                    {[location.sku, selectedSlot ? null : slotLabel(element, location)]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <Tooltip content={strings.panel.quantityTooltip}>
                    <span className="text-sm text-app-text">
                      <span className="font-semibold">
                        {location.quantity === null
                          ? '–'
                          : new Intl.NumberFormat('tr-TR').format(location.quantity)}
                      </span>
                      <span className="text-app-muted">
                        {' / '}
                        {strings.quantity(location.stockQuantity, location.unit)}
                      </span>
                    </span>
                  </Tooltip>
                  {placedOf(location.productId) > location.stockQuantity + 1e-9 && (
                    <p className="text-xs text-app-danger">
                      {strings.panel.overPlaced(
                        strings.quantity(placedOf(location.productId), location.unit),
                        strings.quantity(location.stockQuantity, location.unit),
                      )}
                    </p>
                  )}
                </div>
                {canEdit && (
                  <div className="flex shrink-0 gap-1">
                    <IconActionButton
                      icon={Pencil}
                      iconSize={16}
                      tooltip={strings.panel.editQuantityTooltip}
                      disabled={updateMutation.isPending}
                      onClick={() => setEditing(location)}
                    />
                    <IconActionButton
                      icon={Trash2}
                      iconSize={16}
                      variant="danger"
                      tooltip={strings.panel.removeTooltip}
                      disabled={deleteMutation.isPending}
                      onClick={() => handleRemove(location)}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {canEdit &&
        (selectedSlot ? (
          <AddProductToSlot
            key={slotKey(selectedSlot)}
            warehouseId={warehouseId}
            slot={selectedSlot}
            slotText={slotLabel(element, selectedSlot)}
          />
        ) : (
          <p className="text-xs text-app-muted">{strings.panel.selectSlotHint}</p>
        ))}

      {editing && (
        <LocationQuantityModal
          mode="edit"
          subtitle={`${editing.productName} · ${slotLabel(element, editing)}`}
          unit={editing.unit}
          stock={editing.stockQuantity}
          elsewhere={placedOf(editing.productId, editing.id)}
          initialQuantity={editing.quantity}
          isPending={updateMutation.isPending}
          onSubmit={handleEdit}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
