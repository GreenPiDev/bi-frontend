import { useSearchParams } from 'react-router-dom';
import { AppShell } from './app-shell';
import { PriceHistoryContent } from './product-price-history-page';
import { ProductListsListContent } from './product-lists-list-page';
import { ProductsListContent } from './products-list-page';
import { StockHistoryContent } from './stock-history-page';
import { StockHoldingCostLogContent } from './stock-holding-cost-log-page';
import { StockListContent } from './stock-list-page';
import { WarehouseMapContent } from './warehouse-map-content';
import { WarehousesListContent } from './warehouses-list-page';
import { HorizontalTabPanel, type HorizontalTabItem } from '../components/ui/horizontal-tab-panel';
import { PageHelp } from '../components/ui/page-help';
import { hasPermission } from '../features/auth/permissions';
import { useMeQuery } from '../features/auth/use-auth';
import { useIsPageModuleAccessible } from '../features/crm/use-page-access';
import { usePageTitle } from '../lib/document-title';
import { tr } from '../i18n/tr';

export function InventoryManagementPage() {
  const [searchParams] = useSearchParams();
  const meQuery = useMeQuery();
  const permissions = meQuery.data?.permissions;
  const canView = (pageKey: string) => hasPermission(permissions, pageKey, 'VIEW');

  // Hook'lar kosulsuz cagrilmali (Rules of Hooks) - canView ile birlestirme sonrasinda.
  const productsModuleOk = useIsPageModuleAccessible('products');
  const productListsModuleOk = useIsPageModuleAccessible('product-lists');
  const stockModuleOk = useIsPageModuleAccessible('stock');
  const warehousesModuleOk = useIsPageModuleAccessible('warehouses');

  const productsAccessible = canView('products') && productsModuleOk;
  const productListsAccessible = canView('product-lists') && productListsModuleOk;
  const stockAccessible = canView('stock') && stockModuleOk;
  const warehousesAccessible = canView('warehouses') && warehousesModuleOk;

  const tabs: HorizontalTabItem[] = [
    ...(productsAccessible
      ? [
          {
            key: 'products',
            label: tr.inventory.tabs.products,
            content: <ProductsListContent />,
          },
        ]
      : []),
    ...(productListsAccessible
      ? [
          {
            key: 'productLists',
            label: tr.inventory.tabs.productLists,
            content: <ProductListsListContent />,
          },
        ]
      : []),
    ...(stockAccessible
      ? [{ key: 'stock', label: tr.inventory.tabs.stock, content: <StockListContent /> }]
      : []),
    ...(stockAccessible
      ? [
          {
            key: 'stockHistory',
            label: tr.inventory.tabs.stockHistory,
            content: <StockHistoryContent />,
          },
        ]
      : []),
    ...(stockAccessible
      ? [
          {
            key: 'stockHoldingCostLog',
            label: tr.inventory.tabs.stockHoldingCostLog,
            content: <StockHoldingCostLogContent />,
          },
        ]
      : []),
    ...(productsAccessible
      ? [
          {
            key: 'priceHistory',
            label: tr.inventory.tabs.priceHistory,
            content: <PriceHistoryContent />,
          },
        ]
      : []),
    ...(warehousesAccessible
      ? [
          {
            key: 'warehouses',
            label: tr.inventory.tabs.warehouses,
            content: <WarehousesListContent />,
          },
          {
            key: 'warehouseMap',
            label: tr.inventory.tabs.warehouseMap,
            content: <WarehouseMapContent />,
          },
        ]
      : []),
  ];

  // HorizontalTabPanel ile ayni cozumleme: URL'deki ?tab= gecerli degilse ilk sekme.
  const activeTab = tabs.find((tab) => tab.key === searchParams.get('tab')) ?? tabs[0];
  usePageTitle(activeTab ? `${activeTab.label} · ${tr.inventory.title}` : tr.inventory.title);

  return (
    <AppShell>
      <div className="flex items-center gap-2">
        <h1 className="text-xl font-bold text-app-text">{tr.inventory.title}</h1>
        <PageHelp text={tr.help.inventory} />
      </div>
      <p className="text-sm text-app-muted">{tr.inventory.subtitle}</p>

      <div className="mt-6">
        {tabs.length > 0 ? (
          <HorizontalTabPanel tabs={tabs} queryParam="tab" />
        ) : (
          <p className="mt-4 text-sm text-app-muted">{tr.inventory.noAccess}</p>
        )}
      </div>
    </AppShell>
  );
}
