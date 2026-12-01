import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useMeQuery } from '../features/auth/use-auth';
import { useBrandOptionsRealtimeSync } from '../features/crm/use-brand-options-realtime-sync';
import { useCalendarEventsRealtimeSync } from '../features/crm/use-calendar-events-realtime-sync';
import { useCalendarSharesRealtimeSync } from '../features/crm/use-calendar-shares-realtime-sync';
import { useDepartmentOptionsRealtimeSync } from '../features/crm/use-department-options-realtime-sync';
import { useIbanOptionsRealtimeSync } from '../features/crm/use-iban-options-realtime-sync';
import { useInteractionTypeOptionsRealtimeSync } from '../features/crm/use-interaction-type-options-realtime-sync';
import { useMessagesRealtimeSync } from '../features/crm/use-messages-realtime-sync';
import { usePaymentMethodOptionsRealtimeSync } from '../features/crm/use-payment-method-options-realtime-sync';
import { useQuoteRejectionReasonOptionsRealtimeSync } from '../features/crm/use-quote-rejection-reason-options-realtime-sync';
import { useProductCategoryOptionsRealtimeSync } from '../features/crm/use-product-categories-realtime-sync';
import { useProductListsRealtimeSync } from '../features/crm/use-product-lists-realtime-sync';
import { useTenantSettingsRealtimeSync } from '../features/crm/use-tenant-settings-realtime-sync';
import { useWarehousesRealtimeSync } from '../features/crm/use-warehouses-realtime-sync';
import { useReminderTypeOptionsRealtimeSync } from '../features/crm/use-reminder-type-options-realtime-sync';
import { useSectorOptionsRealtimeSync } from '../features/crm/use-sector-options-realtime-sync';
import { useTitleOptionsRealtimeSync } from '../features/crm/use-title-options-realtime-sync';
import { useUnitOptionsRealtimeSync } from '../features/crm/use-unit-options-realtime-sync';
import { useUnreadTitleBadge } from '../features/notifications/use-unread-title-badge';
import { useNotificationsRealtimeSync } from '../features/notifications/use-notifications-realtime-sync';
import { useModuleAccessRealtimeSync } from '../features/platform-admin/use-module-access-realtime-sync';
import { tr } from '../i18n/tr';
import { useRealtimeConnection } from '../lib/realtime';

export function ProtectedRoute({
  children,
  allowPlatformAdmin = false,
}: {
  children: ReactNode;
  /** Süperadmin sadece platform-admin alanında çalışır (bkz. CLAUDE.md §5) — tenant
   * sayfaları (dashboards, firmalar, vb.) varsayılan olarak süperadmine kapalıdır, bu
   * kontrolü açıkça isteyen route'lar (ör. /profile) `allowPlatformAdmin` geçer. */
  allowPlatformAdmin?: boolean;
}) {
  const meQuery = useMeQuery();
  const location = useLocation();
  const isAuthenticated = !!meQuery.data;

  useRealtimeConnection(isAuthenticated);
  useModuleAccessRealtimeSync();
  useMessagesRealtimeSync();
  useCalendarEventsRealtimeSync();
  useCalendarSharesRealtimeSync();
  useReminderTypeOptionsRealtimeSync();
  useSectorOptionsRealtimeSync();
  useDepartmentOptionsRealtimeSync();
  useBrandOptionsRealtimeSync();
  useUnitOptionsRealtimeSync();
  useProductCategoryOptionsRealtimeSync();
  useProductListsRealtimeSync();
  useWarehousesRealtimeSync();
  useTenantSettingsRealtimeSync();
  useTitleOptionsRealtimeSync();
  usePaymentMethodOptionsRealtimeSync();
  useQuoteRejectionReasonOptionsRealtimeSync();
  useIbanOptionsRealtimeSync();
  useInteractionTypeOptionsRealtimeSync();
  useNotificationsRealtimeSync();
  useUnreadTitleBadge(isAuthenticated);

  if (meQuery.isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-app-muted">
        {tr.common.loading}
      </div>
    );
  }

  if (!meQuery.data) {
    // Paylasilan bir link (or. /datasets/spreadsheets/:id) giris yapilmadan acilirsa,
    // giristen sonra ayni sayfaya donulur.
    const target = `${location.pathname}${location.search}`;
    const to = target === '/' ? '/login' : `/login?redirect=${encodeURIComponent(target)}`;
    return <Navigate to={to} replace />;
  }

  if (meQuery.data.isPlatformAdmin && !allowPlatformAdmin) {
    return <Navigate to="/platform-admin" replace />;
  }

  return <>{children}</>;
}
