import { clsx } from 'clsx';
import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { ConfirmModal } from '../components/ui/confirm-modal';
import { CircleIconButton } from '../components/ui/circle-icon-button';
import { PageHelp } from '../components/ui/page-help';
import { Select } from '../components/ui/select';
import { useToast } from '../components/ui/toast-context';
import { hasPermission } from '../features/auth/permissions';
import { useMeQuery } from '../features/auth/use-auth';
import { useWarehousesQuery } from '../features/crm/use-warehouses';
import {
  ProductLocationSearch,
  type PickedProduct,
} from '../features/warehouse-map/product-location-search';
import {
  useDeleteWarehouseLayoutMutation,
  useWarehouseMapQuery,
} from '../features/warehouse-map/use-warehouse-map';
import { WarehouseMapView } from '../features/warehouse-map/warehouse-map-view';
import { WarehouseProductsTable } from '../features/warehouse-map/warehouse-products-table';
import { ApiError } from '../lib/api';
import { tr } from '../i18n/tr';

const strings = tr.crm.warehouseMap;
const MODES = [
  { key: '2d', label: strings.view2d },
  { key: '3d', label: strings.view3d },
] as const;

/** /envanter?tab=warehouseMap&warehouse=<id>&product=<id> */
export function WarehouseMapContent() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [mode, setMode] = useState<'2d' | '3d'>('2d');
  const [picked, setPicked] = useState<PickedProduct | null>(null);
  const [searchText, setSearchText] = useState('');
  const meQuery = useMeQuery();
  const canEdit = hasPermission(meQuery.data?.permissions, 'warehouses', 'UPDATE');

  const warehousesQuery = useWarehousesQuery({ pageSize: 100 });
  const warehouses = warehousesQuery.data?.data ?? [];
  const warehouseId =
    searchParams.get('warehouse') ?? (warehouses.find((w) => w.isDefault) ?? warehouses.at(0))?.id;
  const productId = searchParams.get('product');
  const mapQuery = useWarehouseMapQuery(warehouseId);
  const map = mapQuery.data;
  const model = map?.model;
  const toast = useToast();
  const [isDeleting, setIsDeleting] = useState(false);
  const deleteMutation = useDeleteWarehouseLayoutMutation(warehouseId ?? '');

  function handleDelete() {
    deleteMutation.mutate(undefined, {
      onSuccess: () => {
        setIsDeleting(false);
        toast.success(strings.deleteSuccess);
      },
      onError: (error) =>
        toast.error(error instanceof ApiError ? error.message : tr.common.unexpectedError),
    });
  }

  function updateParams(changes: { warehouse?: string; product?: string | null }) {
    const next = new URLSearchParams(searchParams);
    if (changes.warehouse) next.set('warehouse', changes.warehouse);
    if (changes.product) next.set('product', changes.product);
    else if (changes.product === null) next.delete('product');
    setSearchParams(next, { replace: true });
  }

  function handlePick(product: PickedProduct) {
    setPicked(product);
    updateParams({ warehouse: product.warehouseId, product: product.productId });
  }

  const openEditor = () => navigate(`/depolar/${warehouseId}/kroki`);

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-app-text">{strings.title}</h1>
            <PageHelp text={tr.help.warehouseMap} />
          </div>
          <p className="mt-1 text-sm text-app-muted">{strings.subtitle}</p>
        </div>
        {canEdit && model && (
          <div className="flex items-center gap-2">
            <CircleIconButton icon={Pencil} tooltip={strings.editButton} onClick={openEditor} />
            <CircleIconButton
              icon={Trash2}
              variant="danger"
              tooltip={strings.deleteButton}
              onClick={() => setIsDeleting(true)}
            />
          </div>
        )}
      </div>

      <div className="my-6 flex flex-col gap-4 sm:flex-row sm:items-end">
        <ProductLocationSearch onPick={handlePick} onTextChange={setSearchText} />
        <div className="sm:w-56">
          <Select
            label={strings.warehouseLabel}
            name="warehouse"
            value={warehouseId ?? ''}
            options={warehouses.map((w) => ({ value: w.id, label: w.name }))}
            onChange={(event) => updateParams({ warehouse: event.target.value })}
          />
        </div>
        <div
          role="group"
          aria-label={strings.viewLabel}
          className="flex self-start rounded-lg border border-app-border bg-app-surface p-1 sm:self-auto"
        >
          {MODES.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={mode === key}
              onClick={() => setMode(key)}
              className={clsx(
                'cursor-pointer rounded-md px-3 py-1.5 text-sm font-semibold transition-colors',
                mode === key ? 'bg-app-brand text-white' : 'text-app-muted hover:text-app-text',
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {productId && (
          <Button type="button" variant="secondary" onClick={() => updateParams({ product: null })}>
            {strings.clearSearch}
          </Button>
        )}
      </div>

      {warehousesQuery.isSuccess && !warehouseId ? (
        <p className="text-sm text-app-muted">{strings.noWarehouses}</p>
      ) : mapQuery.isError || warehousesQuery.isError ? (
        <div className="flex items-center gap-3">
          <p className="text-sm text-app-danger">{strings.loadError}</p>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              void warehousesQuery.refetch();
              if (warehouseId) void mapQuery.refetch();
            }}
          >
            {strings.retry}
          </Button>
        </div>
      ) : !map ? (
        <div role="status" className="h-[60vh] min-h-96 animate-pulse rounded-lg bg-app-bg-muted">
          <span className="sr-only">{strings.loading}</span>
        </div>
      ) : model ? (
        <>
          <WarehouseMapView
            key={`${map.warehouseId}:${productId ?? ''}`}
            map={{ ...map, model }}
            mode={mode}
            productId={productId}
            productName={picked?.productId === productId ? picked.productName : null}
            canEdit={canEdit}
          />
          <WarehouseProductsTable
            warehouseId={map.warehouseId}
            model={model}
            searchText={searchText}
            onShow={(id, name) => {
              setPicked({ productId: id, productName: name, warehouseId: map.warehouseId });
              updateParams({ product: id });
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-app-border bg-app-surface px-6 py-16 text-center">
          <h2 className="text-base font-bold text-app-text">{strings.emptyTitle}</h2>
          <p className="text-sm text-app-muted">
            {canEdit ? strings.emptyMessage : strings.emptyNoPermission}
          </p>
          {canEdit && (
            <Button type="button" onClick={openEditor}>
              {strings.createButton}
            </Button>
          )}
        </div>
      )}

      {isDeleting && map && (
        <ConfirmModal
          title={strings.deleteTitle}
          message={strings.deleteMessage(map.warehouseName, map.locations.length)}
          confirmLabel={strings.deleteButton}
          isPending={deleteMutation.isPending}
          onConfirm={handleDelete}
          onCancel={() => setIsDeleting(false)}
        />
      )}
    </>
  );
}
