import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createProductLocation,
  deleteProductLocation,
  deleteWarehouseLayout,
  getWarehouseMap,
  listWarehouseProducts,
  saveWarehouseLayout,
  searchProductLocations,
  updateProductLocation,
  type ProductLocationInput,
  type SaveWarehouseLayoutInput,
} from '../../lib/api';

const mapKey = (warehouseId: string) => ['warehouse-map', warehouseId];
const SEARCH_KEY = ['warehouse-location-search'];
const productsKey = (warehouseId: string) => ['warehouse-products', warehouseId];

export function useWarehouseProductsQuery(
  warehouseId: string,
  params: { page: number; pageSize: number; q?: string },
) {
  return useQuery({
    queryKey: [...productsKey(warehouseId), params],
    queryFn: () => listWarehouseProducts(warehouseId, params),
    placeholderData: keepPreviousData,
  });
}

export function useWarehouseMapQuery(warehouseId: string | undefined) {
  return useQuery({
    queryKey: mapKey(warehouseId ?? ''),
    queryFn: () => getWarehouseMap(warehouseId ?? ''),
    enabled: Boolean(warehouseId),
  });
}

export function useProductLocationSearchQuery(q: string) {
  return useQuery({
    queryKey: [...SEARCH_KEY, q],
    queryFn: () => searchProductLocations(q),
    enabled: q.length > 0,
    placeholderData: keepPreviousData,
  });
}

export function useSaveWarehouseLayoutMutation(warehouseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveWarehouseLayoutInput) => saveWarehouseLayout(warehouseId, input),
    onSuccess: (map) => {
      queryClient.setQueryData(mapKey(warehouseId), map);
      void queryClient.invalidateQueries({ queryKey: SEARCH_KEY });
      void queryClient.invalidateQueries({ queryKey: productsKey(warehouseId) });
    },
  });
}

function useInvalidateLocations(warehouseId: string) {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: SEARCH_KEY });
    void queryClient.invalidateQueries({ queryKey: productsKey(warehouseId) });
    return queryClient.invalidateQueries({ queryKey: mapKey(warehouseId) });
  };
}

export function useDeleteWarehouseLayoutMutation(warehouseId: string) {
  const invalidate = useInvalidateLocations(warehouseId);
  return useMutation({
    mutationFn: () => deleteWarehouseLayout(warehouseId),
    onSuccess: invalidate,
  });
}

export function useCreateProductLocationMutation(warehouseId: string) {
  const invalidate = useInvalidateLocations(warehouseId);
  return useMutation({
    mutationFn: (input: ProductLocationInput) => createProductLocation(warehouseId, input),
    onSuccess: invalidate,
  });
}

export function useDeleteProductLocationMutation(warehouseId: string) {
  const invalidate = useInvalidateLocations(warehouseId);
  return useMutation({
    mutationFn: (locationId: string) => deleteProductLocation(warehouseId, locationId),
    onSuccess: invalidate,
  });
}

export function useUpdateProductLocationMutation(warehouseId: string) {
  const invalidate = useInvalidateLocations(warehouseId);
  return useMutation({
    mutationFn: ({ locationId, quantity }: { locationId: string; quantity: number | null }) =>
      updateProductLocation(warehouseId, locationId, quantity),
    onSuccess: invalidate,
  });
}
