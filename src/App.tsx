import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { AccountDetailPage } from './app/account-detail-page';
import { AccountFormPage } from './app/account-form-page';
import { AccountImportPage } from './app/account-import-page';
import { AccountsListPage } from './app/accounts-list-page';
import { CalendarPage } from './app/calendar-page';
import { ForgotPasswordPage } from './app/forgot-password-page';
import { ResetPasswordPage } from './app/reset-password-page';
import { ContactDetailPage } from './app/contact-detail-page';
import { ContactFormPage } from './app/contact-form-page';
import { ContactImportPage } from './app/contact-import-page';
import { ContactsListPage } from './app/contacts-list-page';
import { DashboardEditPage } from './app/dashboard-edit-page';
import { DashboardViewPage } from './app/dashboard-view-page';
import { DashboardsListPage } from './app/dashboards-list-page';
import { DatasetDetailPage } from './app/dataset-detail-page';
import { DatasetProcessingPage } from './app/dataset-processing-page';
import { DatasetUploadPage } from './app/dataset-upload-page';
import { DatasetsManagementPage } from './app/datasets-management-page';
import { SpreadsheetDetailPage } from './app/spreadsheet-detail-page';
import { DrawingCreatePage } from './app/drawing-create-page';
import { DrawingEditorPage } from './app/drawing-editor-page';
import { DrawingImportPage } from './app/drawing-import-page';
import { DrawingLibraryComponentFormPage } from './app/drawing-library-component-form-page';
import { DrawingPanelTemplateFormPage } from './app/drawing-panel-template-form-page';
import { DrawingPanelTemplatePreviewPage } from './app/drawing-panel-template-preview-page';
import { DrawingSettingsPage } from './app/drawing-settings-page';
import { HomePage } from './app/home-page';
import { LandingPage } from './app/landing-page';
import { InteractionDetailPage } from './app/interaction-detail-page';
import { InteractionEditPage } from './app/interaction-edit-page';
import { InteractionFormPage } from './app/interaction-form-page';
import { InteractionImportPage } from './app/interaction-import-page';
import { InteractionsListPage } from './app/interactions-list-page';
import { InventoryManagementPage } from './app/inventory-management-page';
import { OrdersManagementPage } from './app/orders-management-page';
import { LoginPage } from './app/login-page';
import { NewCustomerPage } from './app/new-customer-page';
import { OnboardingPage } from './app/onboarding-page';
import { OpportunityDetailPage } from './app/opportunity-detail-page';
import { OpportunityFormPage } from './app/opportunity-form-page';
import { OpportunitiesListPage } from './app/opportunities-list-page';
import { PageModuleRoute } from './app/page-module-route';
import { PermissionRoute } from './app/permission-route';
import { PlatformAdminPage } from './app/platform-admin-page';
import { MessageDetailPage } from './app/message-detail-page';
import { MessagesListPage } from './app/messages-list-page';
import { PlatformAdminContactSubmissionsPage } from './app/platform-admin-contact-submissions-page';
import { PlatformAdminDemoUsersPage } from './app/platform-admin-demo-users-page';
import { PlatformAdminSupportPage } from './app/platform-admin-support-page';
import { SupportPage } from './app/support-page';
import { PlatformAdminPageModulesPage } from './app/platform-admin-page-modules-page';
import { PlatformAdminRoute } from './app/platform-admin-route';
import { ProductImportPage } from './app/product-import-page';
import { ProductListFormPage } from './app/product-list-form-page';
import { ProductListsListPage } from './app/product-lists-list-page';
import { ProductDetailPage } from './app/product-detail-page';
import { ProductFormPage } from './app/product-form-page';
import { ProductsListPage } from './app/products-list-page';
import { ProfilePage } from './app/profile-page';
import { ProjectDetailPage } from './app/project-detail-page';
import { ProjectFormPage } from './app/project-form-page';
import { ProjectsListPage } from './app/projects-list-page';
import { ProtectedRoute } from './app/protected-route';
import { PublicSurveyResponsePage } from './app/public-survey-response-page';
import { PublicSharePage } from './app/public-share-page';
import { PostSaleCaseDetailPage } from './app/post-sale-case-detail-page';
import { PostSaleManagementPage } from './app/post-sale-management-page';
import { SurveyFormPage } from './app/survey-form-page';
import { PurchaseOrderCreatePage } from './app/purchase-order-create-page';
import { PurchaseOrderDetailPage } from './app/purchase-order-detail-page';
import { PurchaseOrderEditPage } from './app/purchase-order-edit-page';
import { QuoteDetailPage } from './app/quote-detail-page';
import { QuoteFormPage } from './app/quote-form-page';
import { QuoteImportPage } from './app/quote-import-page';
import { QuoteManagementPage } from './app/quote-management-page';
import { QuoteTemplateFormPage } from './app/quote-template-form-page';
import { QuoteExcelTemplateMappingPage } from './app/quote-excel-template-mapping-page';
import { QuoteTemplateListPage } from './app/quote-template-list-page';
import { QuoteTemplatePrintPage } from './app/quote-template-print-page';
import { ReportsPage } from './app/reports-page';
import { KanbanBoardsPage } from './app/kanban-boards-page';
import { KanbanBoardPage } from './app/kanban-board-page';
import { SalesOrderCreatePage } from './app/sales-order-create-page';
import { SalesOrderDetailPage } from './app/sales-order-detail-page';
import { SettingsPage } from './app/settings-page';
import { StockListPage } from './app/stock-list-page';
import { UserStatsPage } from './app/user-stats-page';
import { WarehouseDetailPage } from './app/warehouse-detail-page';
import { WarehouseFormPage } from './app/warehouse-form-page';
import { WarehouseLayoutEditorPage } from './app/warehouse-layout-editor-page';
import { WarehousesListPage } from './app/warehouses-list-page';
import { useMeQuery } from './features/auth/use-auth';
import { isRootDomainHost } from './lib/root-domain';
import { tr } from './i18n/tr';

function DashboardEditRoute() {
  const { id = '' } = useParams();
  return (
    <PermissionRoute pageKey="dashboards" action="UPDATE" redirectTo={`/dashboards/${id}`}>
      <DashboardEditPage />
    </PermissionRoute>
  );
}

/** Tenant sayfalarinin ortak guard zinciri: giris yapilmis olmali (ProtectedRoute),
 * sayfa VIEW iznine sahip olmali (PermissionRoute - bkz. G1, backend'deki
 * @RequiresPermission(pageKey,'VIEW') ile ayni guvenlik sinirinin frontend karsiligi),
 * ve sayfanin bagli oldugu modul (crm/analytics) tenant'ta acik olmali (PageModuleRoute).
 * Izinsiz erisim denemesi kok / rotasina duser, orada RootRedirect kullaniciyi gercekten
 * erisebildigi ilk sayfaya (yoksa /profile'a) yonlendirir. */
function TenantPageRoute({ pageKey, children }: { pageKey: string; children: ReactNode }) {
  return (
    <ProtectedRoute>
      <PermissionRoute pageKey={pageKey} action="VIEW" redirectTo="/">
        <PageModuleRoute pageKey={pageKey}>{children}</PageModuleRoute>
      </PermissionRoute>
    </ProtectedRoute>
  );
}

/** /anasayfa artik her rol icin alwaysVisible oldugundan (bkz. page-registry.ts),
 * kok rota eskideki "kullanicinin erisebildigi ilk sayfayi bul" mantigina artik
 * gerek kalmadan dogrudan oraya yonlendirir.
 *
 * www.pilens.com.tr (root domain) uzerinde oturum yoksa /login'e atmak yerine tanitim
 * sayfasi (LandingPage) gosterilir - bkz. isRootDomainHost. Bu salt bir UX karari,
 * gercek yetki siniri zaten backend'de login istegindeki Origin header'i uzerinden
 * uygulaniyor (core/http/tenant-subdomain.ts). Tenant subdomain'lerinde (sirketAdi.
 * pilens.com.tr) davranis degismez - oturum yoksa direkt /login. */
function RootRedirect() {
  const meQuery = useMeQuery();
  const isRootHost = isRootDomainHost();

  if (meQuery.isPending) {
    if (isRootHost) return <LandingPage />;
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-app-muted">
        {tr.common.loading}
      </div>
    );
  }

  if (!meQuery.data) {
    if (isRootHost) return <LandingPage />;
    return <Navigate to="/login" replace />;
  }

  if (meQuery.data.isPlatformAdmin) {
    return <Navigate to="/platform-admin" replace />;
  }

  return <Navigate to="/anasayfa" replace />;
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/sifremi-unuttum" element={<ForgotPasswordPage />} />
        <Route path="/sifre-sifirla/:token" element={<ResetPasswordPage />} />
        <Route path="/anket/:token" element={<PublicSurveyResponsePage />} />
        <Route path="/paylasim/:token" element={<PublicSharePage />} />
        <Route
          path="/platform-admin"
          element={
            <PlatformAdminRoute>
              <PlatformAdminPage />
            </PlatformAdminRoute>
          }
        />
        <Route
          path="/new-customer"
          element={
            <PlatformAdminRoute>
              <NewCustomerPage />
            </PlatformAdminRoute>
          }
        />
        <Route
          path="/platform-admin/sayfa-modulleri"
          element={
            <PlatformAdminRoute>
              <PlatformAdminPageModulesPage />
            </PlatformAdminRoute>
          }
        />
        <Route
          path="/platform-admin/demo-kullanicilari"
          element={
            <PlatformAdminRoute>
              <PlatformAdminDemoUsersPage />
            </PlatformAdminRoute>
          }
        />
        <Route
          path="/platform-admin/iletisim-talepleri"
          element={
            <PlatformAdminRoute>
              <PlatformAdminContactSubmissionsPage />
            </PlatformAdminRoute>
          }
        />
        <Route
          path="/platform-admin/destek-talepleri"
          element={
            <PlatformAdminRoute>
              <PlatformAdminSupportPage />
            </PlatformAdminRoute>
          }
        />
        <Route path="/" element={<RootRedirect />} />
        <Route
          path="/anasayfa"
          element={
            <ProtectedRoute>
              <HomePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/onboarding"
          element={
            <ProtectedRoute>
              <OnboardingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboards"
          element={
            <TenantPageRoute pageKey="dashboards">
              <DashboardsListPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/dashboards/:id"
          element={
            <TenantPageRoute pageKey="dashboards">
              <DashboardViewPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/dashboards/edit/:id"
          element={
            <TenantPageRoute pageKey="dashboards">
              <DashboardEditRoute />
            </TenantPageRoute>
          }
        />
        <Route
          path="/datasets"
          element={
            <ProtectedRoute>
              <DatasetsManagementPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/datasets/spreadsheets/:id"
          element={
            <TenantPageRoute pageKey="spreadsheets">
              <SpreadsheetDetailPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/datasets/upload"
          element={
            <TenantPageRoute pageKey="datasets">
              <DatasetUploadPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/datasets/processing/:dataSourceId"
          element={
            <TenantPageRoute pageKey="datasets">
              <DatasetProcessingPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/datasets/:id"
          element={
            <TenantPageRoute pageKey="datasets">
              <DatasetDetailPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/firmalar"
          element={
            <TenantPageRoute pageKey="accounts">
              <AccountsListPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/firmalar/yeni"
          element={
            <TenantPageRoute pageKey="accounts">
              <AccountFormPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/firmalar/ice-aktar"
          element={
            <TenantPageRoute pageKey="accounts">
              <AccountImportPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/firmalar/:slug"
          element={
            <TenantPageRoute pageKey="accounts">
              <AccountDetailPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/firmalar/duzenle/:slug"
          element={
            <TenantPageRoute pageKey="accounts">
              <AccountFormPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/kisiler"
          element={
            <TenantPageRoute pageKey="contacts">
              <ContactsListPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/kisiler/yeni"
          element={
            <TenantPageRoute pageKey="contacts">
              <ContactFormPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/kisiler/ice-aktar"
          element={
            <TenantPageRoute pageKey="contacts">
              <ContactImportPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/kisiler/:id"
          element={
            <TenantPageRoute pageKey="contacts">
              <ContactDetailPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/kisiler/duzenle/:id"
          element={
            <TenantPageRoute pageKey="contacts">
              <ContactFormPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/ajanda"
          element={
            <TenantPageRoute pageKey="calendar">
              <CalendarPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/gorusmeler"
          element={
            <TenantPageRoute pageKey="interactions">
              <InteractionsListPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/gorusmeler/yeni"
          element={
            <TenantPageRoute pageKey="interactions">
              <InteractionFormPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/gorusmeler/ice-aktar"
          element={
            <TenantPageRoute pageKey="interactions">
              <InteractionImportPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/gorusmeler/duzenle/:id"
          element={
            <TenantPageRoute pageKey="interactions">
              <InteractionEditPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/gorusmeler/:id"
          element={
            <TenantPageRoute pageKey="interactions">
              <InteractionDetailPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/firsatlar"
          element={
            <TenantPageRoute pageKey="opportunities">
              <OpportunitiesListPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/firsatlar/yeni"
          element={
            <TenantPageRoute pageKey="opportunities">
              <OpportunityFormPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/firsatlar/:id"
          element={
            <TenantPageRoute pageKey="opportunities">
              <OpportunityDetailPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/firsatlar/duzenle/:id"
          element={
            <TenantPageRoute pageKey="opportunities">
              <OpportunityFormPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/teklifler"
          element={
            <TenantPageRoute pageKey="quotes">
              <QuoteManagementPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/teklifler/yeni"
          element={
            <TenantPageRoute pageKey="quotes">
              <QuoteFormPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/teklifler/ice-aktar"
          element={
            <TenantPageRoute pageKey="quotes">
              <QuoteImportPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/teklifler/duzenle/:id"
          element={
            <TenantPageRoute pageKey="quotes">
              <QuoteFormPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/teklifler/:id"
          element={
            <TenantPageRoute pageKey="quotes">
              <QuoteDetailPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/teklifler/:id/sablon-baski"
          element={
            <TenantPageRoute pageKey="quotes">
              <QuoteTemplatePrintPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/teklif-sablonlari"
          element={
            <TenantPageRoute pageKey="quote-templates">
              <QuoteTemplateListPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/teklif-sablonlari/yeni"
          element={
            <TenantPageRoute pageKey="quote-templates">
              <QuoteTemplateFormPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/teklif-sablonlari/duzenle/:id"
          element={
            <TenantPageRoute pageKey="quote-templates">
              <QuoteTemplateFormPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/teklif-sablonlari/excel/:id"
          element={
            <TenantPageRoute pageKey="quote-templates">
              <QuoteExcelTemplateMappingPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/raporlar"
          element={
            <TenantPageRoute pageKey="reports">
              <ReportsPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/kanban"
          element={
            <TenantPageRoute pageKey="kanban">
              <KanbanBoardsPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/kanban/:id"
          element={
            <TenantPageRoute pageKey="kanban">
              <KanbanBoardPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/mesajlar"
          element={
            <TenantPageRoute pageKey="messages">
              <MessagesListPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/mesajlar/:id"
          element={
            <TenantPageRoute pageKey="messages">
              <MessageDetailPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/satis-sonrasi"
          element={
            <ProtectedRoute>
              <PostSaleManagementPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/satis-sonrasi/:id"
          element={
            <TenantPageRoute pageKey="post-sale-cases">
              <PostSaleCaseDetailPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/anketler/yeni"
          element={
            <TenantPageRoute pageKey="surveys">
              <SurveyFormPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/anketler/duzenle/:id"
          element={
            <TenantPageRoute pageKey="surveys">
              <SurveyFormPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/projeler"
          element={
            <TenantPageRoute pageKey="projects">
              <ProjectsListPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/projeler/yeni"
          element={
            <TenantPageRoute pageKey="projects">
              <ProjectFormPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/projeler/:id"
          element={
            <TenantPageRoute pageKey="projects">
              <ProjectDetailPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/projeler/duzenle/:projectNumber"
          element={
            <TenantPageRoute pageKey="projects">
              <ProjectFormPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/siparisler"
          element={
            <ProtectedRoute>
              <OrdersManagementPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/satis-siparisleri/yeni"
          element={
            <TenantPageRoute pageKey="sales-orders">
              <SalesOrderCreatePage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/satis-siparisleri/:id"
          element={
            <TenantPageRoute pageKey="sales-orders">
              <SalesOrderDetailPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/siparisler/yeni"
          element={
            <TenantPageRoute pageKey="purchase-orders">
              <PurchaseOrderCreatePage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/siparisler/duzenle/:id"
          element={
            <TenantPageRoute pageKey="purchase-orders">
              <PurchaseOrderEditPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/siparisler/:id"
          element={
            <TenantPageRoute pageKey="purchase-orders">
              <PurchaseOrderDetailPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/envanter"
          element={
            <ProtectedRoute>
              <InventoryManagementPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/cizimler/yeni"
          element={
            <TenantPageRoute pageKey="drawings">
              <DrawingCreatePage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/cizimler/:id"
          element={
            <TenantPageRoute pageKey="drawings">
              <DrawingEditorPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/cizimler/pdf-ice-aktar"
          element={
            <TenantPageRoute pageKey="drawings">
              <DrawingImportPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/cizim-ayarlari"
          element={
            <ProtectedRoute>
              <DrawingSettingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/cizim-kutuphanesi/yeni"
          element={
            <TenantPageRoute pageKey="drawing-library">
              <DrawingLibraryComponentFormPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/pano-sablonlari/yeni"
          element={
            <TenantPageRoute pageKey="drawing-templates">
              <DrawingPanelTemplateFormPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/pano-sablonlari/:id/onizle"
          element={
            <TenantPageRoute pageKey="drawing-templates">
              <DrawingPanelTemplatePreviewPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/stok"
          element={
            <TenantPageRoute pageKey="stock">
              <StockListPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/depolar"
          element={
            <TenantPageRoute pageKey="warehouses">
              <WarehousesListPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/depolar/yeni"
          element={
            <TenantPageRoute pageKey="warehouses">
              <WarehouseFormPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/depolar/:id"
          element={
            <TenantPageRoute pageKey="warehouses">
              <WarehouseDetailPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/depolar/:id/kroki"
          element={
            <TenantPageRoute pageKey="warehouses">
              <WarehouseLayoutEditorPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/urun-listeleri"
          element={
            <TenantPageRoute pageKey="product-lists">
              <ProductListsListPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/urun-listeleri/yeni"
          element={
            <TenantPageRoute pageKey="product-lists">
              <ProductListFormPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/urun-listeleri/:id"
          element={
            <TenantPageRoute pageKey="product-lists">
              <ProductListFormPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/urun-listeleri/:id/ice-aktar"
          element={
            <TenantPageRoute pageKey="products">
              <ProductImportPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/urunler"
          element={
            <TenantPageRoute pageKey="products">
              <ProductsListPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/urunler/yeni"
          element={
            <TenantPageRoute pageKey="products">
              <ProductFormPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/urunler/duzenle/:id"
          element={
            <TenantPageRoute pageKey="products">
              <ProductFormPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/urunler/:id"
          element={
            <TenantPageRoute pageKey="products">
              <ProductDetailPage />
            </TenantPageRoute>
          }
        />
        <Route
          path="/teknik-destek"
          element={
            <ProtectedRoute>
              <SupportPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute allowPlatformAdmin>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <ProtectedRoute>
              <PermissionRoute pageKey="settings" action="VIEW" redirectTo="/">
                <SettingsPage />
              </PermissionRoute>
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings/kullanicilar/:slug"
          element={
            <ProtectedRoute>
              <PermissionRoute pageKey="settings" action="VIEW" redirectTo="/">
                <UserStatsPage />
              </PermissionRoute>
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
