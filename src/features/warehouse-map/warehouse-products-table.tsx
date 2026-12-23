import { useMemo, useState } from 'react';
import { Pagination, Table, type TableColumn } from '../../components/ui/table';
import { useMeQuery } from '../auth/use-auth';
import type {
  WarehouseLayoutModel,
  WarehouseProductRow,
  WarehouseStorageElement,
} from '../../lib/api';
import { useDebouncedValue } from '../../lib/use-debounced-value';
import { tr } from '../../i18n/tr';
import { isStorage } from './layout-model';
import { slotLabel } from './slot-label';
import { useWarehouseProductsQuery } from './use-warehouse-map';

const strings = tr.crm.warehouseMap.productsTable;

interface WarehouseProductsTableProps {
  warehouseId: string;
  model: WarehouseLayoutModel;
  /** The text typed in the product search above the plan; filters the table. */
  searchText: string;
  /** Clicking a row lights the product up on the plan. */
  onShow: (productId: string, productName: string) => void;
}

/** One table row per slot of a product; a product without a slot gets one row too. */
interface TableRow {
  key: string;
  product: WarehouseProductRow;
  place: string | null;
  slotQuantity: number | null;
}

function toRows(
  products: WarehouseProductRow[],
  storageById: Map<string, WarehouseStorageElement>,
): TableRow[] {
  return products.flatMap((product): TableRow[] => {
    const rows = product.locations.flatMap((location): TableRow[] => {
      const element = storageById.get(location.elementId);
      return element
        ? [
            {
              key: location.id,
              product,
              place: slotLabel(element, location),
              slotQuantity: location.quantity,
            },
          ]
        : [];
    });
    return rows.length > 0
      ? rows
      : [{ key: product.productId, product, place: null, slotQuantity: null }];
  });
}

const number = (value: number) => new Intl.NumberFormat('tr-TR').format(value);

const COLUMNS: TableColumn<TableRow>[] = [
  {
    key: 'product',
    header: strings.product,
    render: ({ product }) => (
      <span className="font-semibold text-app-text">{product.productName}</span>
    ),
  },
  {
    key: 'sku',
    header: strings.sku,
    className: 'whitespace-nowrap text-app-muted',
    render: ({ product }) => product.sku ?? '—',
  },
  {
    key: 'quantity',
    header: strings.quantity,
    className: 'whitespace-nowrap',
    render: ({ product }) =>
      product.stockQuantity === null ? (
        <span className="text-app-muted">{strings.noStock}</span>
      ) : (
        number(product.stockQuantity)
      ),
  },
  {
    key: 'unit',
    header: strings.unit,
    className: 'text-app-muted',
    render: ({ product }) => product.unit,
  },
  {
    key: 'location',
    header: strings.location,
    className: 'whitespace-nowrap',
    render: ({ place }) => place ?? <span className="text-app-muted">{strings.noLocation}</span>,
  },
  {
    key: 'slotQuantity',
    header: strings.slotQuantity,
    className: 'whitespace-nowrap',
    render: ({ slotQuantity }) => (slotQuantity === null ? '—' : number(slotQuantity)),
  },
];

/** Every product of the warehouse: what, how much and where. */
export function WarehouseProductsTable({
  warehouseId,
  model,
  searchText,
  onShow,
}: WarehouseProductsTableProps) {
  const meQuery = useMeQuery();
  const pageSize = meQuery.data?.defaultPageSize ?? 25;
  const q = useDebouncedValue(searchText.trim());
  const [pageState, setPageState] = useState({ q, page: 1 });
  // A new search starts from the first page.
  const page = pageState.q === q ? pageState.page : 1;
  const setPage = (next: number) => setPageState({ q, page: next });
  const query = useWarehouseProductsQuery(warehouseId, { page, pageSize, q: q || undefined });
  const storageById = useMemo(
    () => new Map(model.elements.filter(isStorage).map((e) => [e.id, e])),
    [model],
  );
  const rows = useMemo(
    () => toRows(query.data?.data ?? [], storageById),
    [query.data, storageById],
  );

  return (
    <section className="mt-6 flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 className="text-base font-bold text-app-text">{strings.title}</h2>
        {q && <span className="text-sm text-app-muted">{strings.filtered(q)}</span>}
      </div>
      {query.isError ? (
        <p className="text-sm text-app-danger">{strings.loadError}</p>
      ) : (
        <>
          <Table
            columns={COLUMNS}
            data={rows}
            keyField={(row) => row.key}
            onRowClick={({ product }) => onShow(product.productId, product.productName)}
            isLoading={query.isPending}
            loadingMessage={strings.loading}
            emptyMessage={q ? strings.emptyFiltered : strings.empty}
          />
          {query.data && query.data.meta.totalPages > 1 && (
            <Pagination
              page={query.data.meta.page}
              totalPages={query.data.meta.totalPages}
              total={query.data.meta.total}
              onPageChange={setPage}
              onPrevious={() => setPage(page - 1)}
              onNext={() => setPage(page + 1)}
            />
          )}
        </>
      )}
    </section>
  );
}
