import { useState } from 'react';
import { AsyncAutocomplete } from '../../components/ui/async-autocomplete';
import { useToast } from '../../components/ui/toast-context';
import { ApiError, type WarehouseSlot } from '../../lib/api';
import { useDebouncedValue } from '../../lib/use-debounced-value';
import { tr } from '../../i18n/tr';
import {
  useCreateProductLocationMutation,
  useProductLocationSearchQuery,
} from './use-warehouse-map';

const strings = tr.crm.warehouseMap.panel;

/** Picking a product puts it into the slot straight away. */
export function AddProductToSlot({
  warehouseId,
  slot,
}: {
  warehouseId: string;
  slot: WarehouseSlot;
}) {
  const toast = useToast();
  const [text, setText] = useState('');
  const q = useDebouncedValue(text.trim());
  const searchQuery = useProductLocationSearchQuery(q);
  const createMutation = useCreateProductLocationMutation(warehouseId);
  const products = q ? (searchQuery.data ?? []) : [];

  function handleSelect(productId: string) {
    createMutation.mutate(
      { productId, elementId: slot.elementId, level: slot.level, bay: slot.bay },
      {
        onSuccess: () => {
          setText('');
          toast.success(strings.addSuccess);
        },
        onError: (error) =>
          toast.error(error instanceof ApiError ? error.message : tr.common.unexpectedError),
      },
    );
  }

  return (
    <AsyncAutocomplete
      label={strings.addLabel}
      placeholder={strings.addPlaceholder}
      value={text}
      onInputChange={setText}
      options={products.map((product) => ({
        id: product.productId,
        label: product.sku ? `${product.productName} (${product.sku})` : product.productName,
      }))}
      onSelectOption={(option) => handleSelect(option.id)}
      isLoadingOptions={searchQuery.isFetching || q !== text.trim()}
      disabled={createMutation.isPending}
    />
  );
}
