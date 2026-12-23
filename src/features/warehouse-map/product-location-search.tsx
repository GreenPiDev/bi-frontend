import { MapPin, Search } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { ProductLocationSearchResult } from '../../lib/api';
import { useDebouncedValue } from '../../lib/use-debounced-value';
import { tr } from '../../i18n/tr';
import { slotLabel } from './slot-label';
import { useProductLocationSearchQuery } from './use-warehouse-map';

const strings = tr.crm.warehouseMap;

export interface PickedProduct {
  productId: string;
  productName: string;
  warehouseId: string;
}

type WarehouseHit = ProductLocationSearchResult['warehouses'][number];

function describe(hit: WarehouseHit): string {
  if (hit.locations.length === 0) return strings.locationMissing;
  return hit.locations
    .map((l) => {
      const label = slotLabel({ code: l.elementCode, type: l.elementType }, l);
      return l.quantity === null
        ? label
        : `${label} (${new Intl.NumberFormat('tr-TR').format(l.quantity)})`;
    })
    .join(' | ');
}

/** "Where is this product?" across every warehouse. */
export function ProductLocationSearch({
  onPick,
  onTextChange,
}: {
  onPick: (product: PickedProduct) => void;
  /** Every change of the typed text, e.g. to filter a list next to the search. */
  onTextChange?: (text: string) => void;
}) {
  const [text, setTextState] = useState('');
  const setText = (value: string) => {
    setTextState(value);
    onTextChange?.(value);
  };
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const q = useDebouncedValue(text.trim());
  const searchQuery = useProductLocationSearchQuery(q);
  const results = searchQuery.data ?? [];
  const isStale = searchQuery.isPending || searchQuery.isPlaceholderData || q !== text.trim();

  useEffect(() => {
    if (!isOpen) return;
    function handleOutsideClick(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setIsOpen(false);
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isOpen]);

  function pick(product: ProductLocationSearchResult, hit: WarehouseHit) {
    setText(product.productName);
    setIsOpen(false);
    onPick({
      productId: product.productId,
      productName: product.productName,
      warehouseId: hit.warehouseId,
    });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') setIsOpen(false);
    if (event.key !== 'Enter' || isStale) return;
    event.preventDefault();
    // Prefer a warehouse where the shelf is known.
    const hits = results.flatMap((product) => product.warehouses.map((hit) => ({ product, hit })));
    const best = hits.find(({ hit }) => hit.locations.length > 0) ?? hits[0];
    if (best) pick(best.product, best.hit);
  }

  return (
    <div ref={containerRef} className="relative flex flex-1 flex-col gap-1.5">
      <label htmlFor="product-location-search" className="text-sm font-semibold text-app-muted">
        {strings.searchLabel}
      </label>
      <div className="relative">
        <Search
          size={16}
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-app-muted"
        />
        <input
          id="product-location-search"
          type="search"
          autoComplete="off"
          value={text}
          placeholder={strings.searchPlaceholder}
          onFocus={() => setIsOpen(true)}
          onChange={(event) => {
            setText(event.target.value);
            setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className="w-full rounded-lg border border-app-border bg-app-surface py-2.5 pr-3 pl-9 text-sm text-app-text outline-none focus:border-app-primary"
        />
      </div>
      {isOpen && text.trim() && (
        <div className="absolute top-full right-0 left-0 z-30 mt-1 max-h-96 overflow-y-auto rounded-lg border border-app-border bg-app-surface p-2 shadow-lg">
          {isStale ? (
            <p className="px-2 py-1.5 text-sm text-app-muted">{strings.searching}</p>
          ) : searchQuery.isError ? (
            <p className="px-2 py-1.5 text-sm text-app-danger">{tr.common.unexpectedError}</p>
          ) : results.length === 0 ? (
            <p className="px-2 py-1.5 text-sm text-app-muted">{strings.searchEmpty}</p>
          ) : (
            results.map((product) => (
              <div key={product.productId} className="py-1">
                <p className="px-2 text-sm font-semibold text-app-text">
                  {product.productName}
                  {product.sku && (
                    <span className="ml-2 text-xs font-normal text-app-muted">{product.sku}</span>
                  )}
                </p>
                {product.warehouses.length === 0 && (
                  <p className="px-2 text-xs text-app-muted">{strings.noStockAnywhere}</p>
                )}
                {product.warehouses.map((hit) => (
                  <button
                    key={hit.warehouseId}
                    type="button"
                    onClick={() => pick(product, hit)}
                    className="flex w-full cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm text-app-text hover:bg-app-bg focus-visible:bg-app-bg"
                  >
                    <MapPin
                      size={16}
                      className={
                        hit.locations.length > 0
                          ? 'mt-0.5 shrink-0 text-app-chart-series-6'
                          : 'mt-0.5 shrink-0 text-app-muted'
                      }
                    />
                    <span className="min-w-0 flex-1">
                      {hit.warehouseName}
                      <span className="block text-xs text-app-muted">{describe(hit)}</span>
                    </span>
                    <span className="shrink-0 text-xs text-app-muted">
                      {strings.quantity(hit.quantity, product.unit)}
                    </span>
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
