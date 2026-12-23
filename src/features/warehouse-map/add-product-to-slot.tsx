import { useState } from 'react';
import { AsyncAutocomplete } from '../../components/ui/async-autocomplete';
import { useToast } from '../../components/ui/toast-context';
import { ApiError, type ProductLocationSearchResult, type WarehouseSlot } from '../../lib/api';
import { useDebouncedValue } from '../../lib/use-debounced-value';
import { tr } from '../../i18n/tr';
import { LocationQuantityModal } from './location-quantity-modal';
import {
  useCreateProductLocationMutation,
  useProductLocationSearchQuery,
} from './use-warehouse-map';

const strings = tr.crm.warehouseMap.panel;

interface AddProductToSlotProps {
  warehouseId: string;
  slot: WarehouseSlot;
  /** "R1 · 2. kat · 1. göz", for the quantity dialog. */
  slotText: string;
}

/** Picking a product asks how much of it goes into the slot. */
export function AddProductToSlot({ warehouseId, slot, slotText }: AddProductToSlotProps) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<ProductLocationSearchResult | null>(null);
  const q = useDebouncedValue(text.trim());
  const searchQuery = useProductLocationSearchQuery(q);
  const createMutation = useCreateProductLocationMutation(warehouseId);
  const products = q ? (searchQuery.data ?? []) : [];

  const here = picked?.warehouses.find((w) => w.warehouseId === warehouseId);
  const stock = here?.quantity ?? 0;
  const elsewhere = here?.locations.reduce((sum, l) => sum + (l.quantity ?? 0), 0) ?? 0;

  function handleSubmit(quantity: number | null) {
    if (!picked) return;
    createMutation.mutate(
      { productId: picked.productId, ...slot, quantity },
      {
        onSuccess: () => {
          setText('');
          setPicked(null);
          toast.success(strings.addSuccess);
        },
        onError: (error) =>
          toast.error(error instanceof ApiError ? error.message : tr.common.unexpectedError),
      },
    );
  }

  return (
    <>
      <AsyncAutocomplete
        label={strings.addLabel}
        placeholder={strings.addPlaceholder}
        value={text}
        onInputChange={setText}
        options={products.map((product) => ({
          id: product.productId,
          label: product.sku ? `${product.productName} (${product.sku})` : product.productName,
        }))}
        onSelectOption={(option) =>
          setPicked(products.find((product) => product.productId === option.id) ?? null)
        }
        isLoadingOptions={searchQuery.isFetching || q !== text.trim()}
        disabled={createMutation.isPending}
      />
      {picked && (
        <LocationQuantityModal
          mode="add"
          subtitle={`${picked.productName} · ${slotText}`}
          unit={picked.unit}
          stock={stock}
          elsewhere={elsewhere}
          initialQuantity={null}
          isPending={createMutation.isPending}
          onSubmit={handleSubmit}
          onClose={() => setPicked(null)}
        />
      )}
    </>
  );
}
