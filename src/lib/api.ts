import { parseJsonWithRebasedFileUrls } from './file-url';
import { noteBackendVersion } from '@/features/app-update/backend-version';

// Prod'da (Vercel) VITE_API_BASE_URL her zaman acikca set edilir, bu yuzden asagidaki
// otomatik-algilama hic devreye girmez. Yerel gelistirmede ise .env'de bu degiskeni BOS
// birakmak, sayfanin hangi host'tan acildigini (localhost ya da bir LAN IP'si) otomatik
// algilayip backend'e ayni host uzerinden baglanmayi saglar - boylece hem masaustunden
// hem telefondan (ayni Wi-Fi) .env'e dokunmadan calisir. Farkli bir host/porttan calisan
// bir backend'e kasten baglanmak gerekiyorsa VITE_API_BASE_URL'i yine acikca set edin.
function resolveApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (configured) return configured;
  const host = typeof window === 'undefined' ? 'localhost' : window.location.hostname;
  return `http://${host}:3011/api/v1`;
}

export const API_BASE_URL = resolveApiBaseUrl();

export type PermissionAction =
  'VIEW' | 'CREATE' | 'UPDATE' | 'DELETE' | 'IMPORT' | 'EXPORT' | 'APPROVE';

/** VIEW ayrica "Sayfa Erisimleri" sekmesinde yonetilir; "Islem Izinleri" matrisinin
 * sutunlarini belirleyen aksiyonlar bunlardir. */
export type CrudPermissionAction = 'CREATE' | 'UPDATE' | 'DELETE' | 'IMPORT' | 'EXPORT' | 'APPROVE';

export interface SafeUserRole {
  id: string;
  name: string;
}

export interface SafeUser {
  id: string;
  tenantId: string;
  email: string;
  name: string;
  roles: SafeUserRole[];
  isPlatformAdmin: boolean;
  isActive: boolean;
  avatarUrl: string | null;
  title: string | null;
  phone: string | null;
  defaultPageSize: number;
  columnPreferences: Record<string, string[]> | null;
  /** Tanitim sayfasindan acilan 1 gunluk deneme kullanicisi (bkz. features/demo-account). */
  isDemoUser?: boolean;
  /** ISO; ilk login'de setlenir, oncesinde null. */
  demoExpiresAt?: string | null;
}

export interface EffectivePermission {
  pageKey: string;
  tabKey: string | null;
  action: PermissionAction;
}

export interface EffectivePermissionSet {
  isCompanyAdmin: boolean;
  permissions: EffectivePermission[];
}

/** /auth/me yanitindaki "su an giris yapmis kullanici" gorunumu - nav filtreleme (G1)
 * bu `permissions` alanini kullanir. */
export interface AuthenticatedUser extends SafeUser {
  permissions: EffectivePermissionSet;
}

export interface UserProfile extends SafeUser {
  createdAt: string;
  lastLoginAt: string | null;
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: string, message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

const NO_SILENT_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
  '/auth/forgot-password',
  '/auth/reset-password',
];

let refreshPromise: Promise<boolean> | null = null;

/** Exported for the realtime socket: it re-authenticates via the same refresh flow
 * before reconnecting (see lib/realtime.ts). */
export async function silentRefresh(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

async function doFetch(path: string, init?: RequestInit): Promise<Response> {
  const isFormData = init?.body instanceof FormData;
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...init?.headers,
    },
  });
  noteBackendVersion(response.headers.get('X-App-Version'));
  return response;
}

async function throwApiError(response: Response): Promise<never> {
  let body: ApiErrorBody | undefined;
  try {
    body = (await response.json()) as ApiErrorBody;
  } catch {
    body = undefined;
  }
  throw new ApiError(
    body?.error.code ?? 'UNKNOWN_ERROR',
    body?.error.message ?? 'Beklenmeyen bir hata olustu.',
    response.status,
    body?.error.details,
  );
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response = await doFetch(path, init);

  if (response.status === 401 && !NO_SILENT_REFRESH_PATHS.includes(path)) {
    const refreshed = await silentRefresh();
    if (refreshed) {
      response = await doFetch(path, init);
    }
  }

  if (!response.ok) {
    return throwApiError(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return parseJsonWithRebasedFileUrls(await response.text(), API_BASE_URL) as T;
}

export async function getHealth(): Promise<{ status: string; timestamp: string }> {
  return request('/health');
}

export interface LoginInput {
  email: string;
  password: string;
}

export function login(input: LoginInput): Promise<{ user: AuthenticatedUser }> {
  return request('/auth/login', { method: 'POST', body: JSON.stringify(input) });
}

export function forgotPassword(input: { email: string }): Promise<{ ok: true }> {
  return request('/auth/forgot-password', { method: 'POST', body: JSON.stringify(input) });
}

export function resetPassword(input: { token: string; password: string }): Promise<{ ok: true }> {
  return request('/auth/reset-password', { method: 'POST', body: JSON.stringify(input) });
}

export function refresh(): Promise<{ user: AuthenticatedUser }> {
  return request('/auth/refresh', { method: 'POST' });
}

export function logout(): Promise<{ ok: true }> {
  return request('/auth/logout', { method: 'POST' });
}

export function me(): Promise<AuthenticatedUser> {
  return request('/auth/me');
}

export interface CreateDemoAccountInput {
  name: string;
  companyName: string;
  email: string;
  phone: string;
  password: string;
}

export interface CreatedDemoAccount {
  email: string;
  tenantSlug: string;
}

export function createDemoAccount(input: CreateDemoAccountInput): Promise<CreatedDemoAccount> {
  return request('/demo-accounts', { method: 'POST', body: JSON.stringify(input) });
}

export function getProfile(): Promise<UserProfile> {
  return request('/users/me');
}

export interface UpdateProfileInput {
  name?: string;
  email?: string;
  title?: string | null;
  phone?: string | null;
  defaultPageSize?: 10 | 25 | 50;
  columnPreferences?: Record<string, string[]>;
}

export function updateProfile(input: UpdateProfileInput): Promise<UserProfile> {
  return request('/users/me', { method: 'PATCH', body: JSON.stringify(input) });
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export function changePassword(input: ChangePasswordInput): Promise<{ ok: true }> {
  return request('/users/me/password', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function uploadAvatar(file: File): Promise<UserProfile> {
  const formData = new FormData();
  formData.append('file', file);
  return request('/users/me/avatar', { method: 'POST', body: formData });
}

export function deleteAvatar(): Promise<UserProfile> {
  return request('/users/me/avatar', { method: 'DELETE' });
}

export interface TenantProfile {
  id: string;
  name: string;
  logoUrl: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
}

export function getMyTenant(): Promise<TenantProfile> {
  return request('/tenants/me');
}

export function uploadTenantLogo(file: File): Promise<TenantProfile> {
  const formData = new FormData();
  formData.append('file', file);
  return request('/tenants/me/logo', { method: 'POST', body: formData });
}

export function deleteTenantLogo(): Promise<TenantProfile> {
  return request('/tenants/me/logo', { method: 'DELETE' });
}

export interface UpdateCompanyInfoInput {
  address?: string | null;
  phone?: string | null;
  email?: string | null;
}

export function updateCompanyInfo(input: UpdateCompanyInfoInput): Promise<TenantProfile> {
  return request('/tenants/me/company-info', { method: 'PATCH', body: JSON.stringify(input) });
}

export interface TenantSummary {
  id: string;
  name: string;
  slug: string;
  plan: string;
  createdAt: string;
  adminEmail: string | null;
}

export interface TenantModuleStatus {
  key: string;
  label: string;
  alwaysOn: boolean;
  enabled: boolean;
}

export function getMyTenantModules(): Promise<TenantModuleStatus[]> {
  return request('/tenants/me/modules');
}

export interface PageAccessStatus {
  pageKey: string;
  moduleKeys: string[];
  accessible: boolean;
}

export function getMyPageAccess(): Promise<PageAccessStatus[]> {
  return request('/tenants/me/page-modules');
}

/** Super admin "Demo Kullanicilari" sayfasinin satiri (GET /platform-admin/demo-users). */
export interface DemoUserSummary {
  id: string;
  name: string;
  companyName: string | null;
  email: string;
  phone: string | null;
  tenantSlug: string;
  isActive: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  /** null = hic giris yapmadi (sure ilk login'de baslar). */
  demoExpiresAt: string | null;
}

export function getPlatformDemoUsers(): Promise<DemoUserSummary[]> {
  return request('/platform-admin/demo-users');
}

export interface ExtendDemoUserInput {
  days: number;
  hours: number;
  minutes: number;
}

export function extendDemoUser(id: string, input: ExtendDemoUserInput): Promise<DemoUserSummary> {
  return request(`/platform-admin/demo-users/${id}/extend`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function deactivateDemoUser(id: string): Promise<DemoUserSummary> {
  return request(`/platform-admin/demo-users/${id}/deactivate`, { method: 'POST' });
}

export type ContactSubmissionSource = 'LANDING_DEMO_REQUEST' | 'DEMO_EXTENSION_REQUEST';

/** Kimliksiz iletisim formu gonderimi (POST /contact-submissions). */
export interface ContactSubmissionInput {
  source: ContactSubmissionSource;
  name: string;
  company?: string;
  email: string;
  phone?: string;
  message?: string;
}

export function createContactSubmission(input: ContactSubmissionInput): Promise<{ id: string }> {
  return request('/contact-submissions', { method: 'POST', body: JSON.stringify(input) });
}

/** Super admin "Iletisim Talepleri" sayfasinin satiri. */
export interface ContactSubmissionSummary {
  id: string;
  source: ContactSubmissionSource;
  name: string;
  company: string | null;
  email: string;
  phone: string | null;
  message: string | null;
  /** null = bekliyor, dolu = super admin islendi olarak isaretledi. */
  handledAt: string | null;
  createdAt: string;
}

export function getPlatformContactSubmissions(): Promise<ContactSubmissionSummary[]> {
  return request('/platform-admin/contact-submissions');
}

export function setContactSubmissionHandled(
  id: string,
  handled: boolean,
): Promise<ContactSubmissionSummary> {
  return request(`/platform-admin/contact-submissions/${id}/handled`, {
    method: 'PATCH',
    body: JSON.stringify({ handled }),
  });
}

export function getPlatformTenants(q?: string): Promise<TenantSummary[]> {
  const query = q ? `?${new URLSearchParams({ q }).toString()}` : '';
  return request(`/platform-admin/tenants${query}`);
}

export interface CreateTenantInput {
  tenantName: string;
  adminName: string;
  adminEmail: string;
}

export function createTenant(
  input: CreateTenantInput,
): Promise<{ tenant: TenantSummary; temporaryPassword: string }> {
  return request('/platform-admin/tenants', { method: 'POST', body: JSON.stringify(input) });
}

export function resetTenantAdminPassword(tenantId: string): Promise<{ temporaryPassword: string }> {
  return request(`/platform-admin/tenants/${tenantId}/reset-admin-password`, {
    method: 'POST',
  });
}

export function updateTenantSlug(tenantId: string, slug: string): Promise<TenantSummary> {
  return request(`/platform-admin/tenants/${tenantId}/slug`, {
    method: 'PATCH',
    body: JSON.stringify({ slug }),
  });
}

export function updateTenantAdminEmail(tenantId: string, email: string): Promise<TenantSummary> {
  return request(`/platform-admin/tenants/${tenantId}/admin-email`, {
    method: 'PATCH',
    body: JSON.stringify({ email }),
  });
}

export interface ModuleDefinition {
  key: string;
  label: string;
  alwaysOn: boolean;
}

export function getPlatformModuleDefinitions(): Promise<ModuleDefinition[]> {
  return request('/platform-admin/modules');
}

export function getPlatformTenantModules(tenantId: string): Promise<TenantModuleStatus[]> {
  return request(`/platform-admin/tenants/${tenantId}/modules`);
}

export function setPlatformTenantModule(
  tenantId: string,
  moduleKey: string,
  enabled: boolean,
): Promise<TenantModuleStatus[]> {
  return request(`/platform-admin/tenants/${tenantId}/modules/${moduleKey}`, {
    method: 'PATCH',
    body: JSON.stringify({ enabled }),
  });
}

export interface PageModuleAssignment {
  pageKey: string;
  label: string;
  moduleKeys: string[];
}

export function getPlatformPageModules(): Promise<PageModuleAssignment[]> {
  return request('/platform-admin/page-modules');
}

export function setPlatformPageModule(
  pageKey: string,
  moduleKeys: string[],
): Promise<PageModuleAssignment[]> {
  return request(`/platform-admin/page-modules/${pageKey}`, {
    method: 'PATCH',
    body: JSON.stringify({ moduleKeys }),
  });
}

export function flushAllTenantCaches(): Promise<{ deletedKeyCount: number }> {
  return request('/platform-admin/cache/flush-all', { method: 'POST' });
}

export type DataSourceStatus = 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';

export interface DataSourceStatusView {
  id: string;
  status: DataSourceStatus;
  errorMessage: string | null;
  datasetId: string | null;
}

export interface DataSourceRawPreview {
  rows: string[][];
}

export function previewDatasourceRaw(file: File): Promise<DataSourceRawPreview> {
  const formData = new FormData();
  formData.append('file', file);
  return request('/datasources/preview-raw', { method: 'POST', body: formData });
}

export function uploadDatasource(
  file: File,
  name: string | undefined,
  headerRowIndex: number,
): Promise<{ id: string }> {
  const formData = new FormData();
  formData.append('file', file);
  if (name) {
    formData.append('name', name);
  }
  formData.append('headerRowIndex', String(headerRowIndex));
  return request('/datasources/upload', { method: 'POST', body: formData });
}

export function getDatasourceStatus(id: string): Promise<DataSourceStatusView> {
  return request(`/datasources/${id}/status`);
}

export function seedDemoDataset(): Promise<{ id: string }> {
  return request('/onboarding/demo-dataset', { method: 'POST' });
}

export function createStarterDashboard(datasetId: string): Promise<{ id: string }> {
  return request('/onboarding/dashboard', {
    method: 'POST',
    body: JSON.stringify({ datasetId }),
  });
}

export type DatasetSourceKind = 'UPLOAD' | 'CRM_TABLE';

export interface DatasetSummary {
  id: string;
  name: string;
  rowCount: number;
  lastIngestedAt: string | null;
  createdAt: string;
  sourceKind: DatasetSourceKind;
}

export type DatasetFieldType = 'STRING' | 'NUMBER' | 'DATE' | 'BOOLEAN';
export type DatasetFieldRole = 'DIMENSION' | 'MEASURE' | 'DATE';

export interface DatasetField {
  id: string;
  datasetId: string;
  sourceName: string;
  name: string;
  label: string;
  type: DatasetFieldType;
  role: DatasetFieldRole;
  format: string | null;
  isVisible: boolean;
  ordinal: number;
}

export interface DatasetWithFields extends DatasetSummary {
  fields: DatasetField[];
}

export interface PreviewResult {
  columns: string[];
  rows: unknown[][];
}

export interface UpdateDatasetFieldInput {
  id: string;
  name?: string;
  label?: string;
  type?: DatasetFieldType;
  role?: DatasetFieldRole;
  format?: string | null;
  isVisible?: boolean;
}

export function listDatasets(): Promise<DatasetSummary[]> {
  return request('/datasets');
}

export function getDataset(id: string): Promise<DatasetWithFields> {
  return request(`/datasets/${id}`);
}

export function previewDataset(id: string): Promise<PreviewResult> {
  return request(`/datasets/${id}/preview`, { method: 'POST' });
}

export function updateDatasetFields(
  id: string,
  fields: UpdateDatasetFieldInput[],
): Promise<DatasetWithFields> {
  return request(`/datasets/${id}/fields`, {
    method: 'PATCH',
    body: JSON.stringify({ fields }),
  });
}

export function deleteDataset(id: string): Promise<void> {
  return request(`/datasets/${id}`, { method: 'DELETE' });
}

export type AggregationType = 'sum' | 'avg' | 'min' | 'max' | 'count' | 'count_distinct';
export type Granularity = 'day' | 'week' | 'month' | 'quarter' | 'year';
export type FilterOperator =
  | 'eq'
  | 'neq'
  | 'in'
  | 'nin'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'between'
  | 'contains'
  | 'is_null'
  | 'is_not_null';

export interface MeasureSpec {
  field: string;
  agg: AggregationType;
  alias: string;
}

export interface DimensionSpec {
  field: string;
  granularity?: Granularity;
}

export interface FilterSpec {
  field: string;
  op: FilterOperator;
  value?: unknown;
}

export interface OrderBySpec {
  field: string;
  dir: 'asc' | 'desc';
}

export interface QuerySpec {
  datasetId: string;
  measures: MeasureSpec[];
  dimensions: DimensionSpec[];
  filters: FilterSpec[];
  orderBy: OrderBySpec[];
  limit?: number;
}

export interface QueryColumn {
  name: string;
  type: DatasetFieldType;
  label: string;
}

export interface QueryResult {
  columns: QueryColumn[];
  rows: unknown[][];
  rowCount: number;
  executionMs: number;
  truncated: boolean;
}

export function runQuery(spec: QuerySpec): Promise<QueryResult> {
  return request('/query', { method: 'POST', body: JSON.stringify(spec) });
}

export function queryRows(spec: QuerySpec): Promise<QueryResult> {
  return request('/query/rows', { method: 'POST', body: JSON.stringify(spec) });
}

export type WidgetType = 'kpi' | 'line' | 'bar' | 'bar_horizontal' | 'pie' | 'table';

export interface WidgetPosition {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Widget {
  id: string;
  dashboardId: string;
  type: WidgetType;
  title: string;
  querySpec: QuerySpec;
  vizOptions: Record<string, unknown>;
  position: WidgetPosition;
  createdAt: string;
}

export interface LayoutItem {
  widgetId: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DashboardSummary {
  id: string;
  name: string;
  description: string | null;
  layout: LayoutItem[];
  filters: unknown[];
  createdById: string;
  createdAt: string;
}

export interface DashboardWithWidgets extends DashboardSummary {
  widgets: Widget[];
}

export interface CreateDashboardInput {
  name: string;
  description?: string;
}

export interface UpdateDashboardInput {
  name?: string;
  description?: string | null;
  layout?: LayoutItem[];
  filters?: unknown[];
}

export interface CreateWidgetInput {
  type: WidgetType;
  title: string;
  querySpec: QuerySpec;
  vizOptions?: Record<string, unknown>;
  position: WidgetPosition;
}

export interface UpdateWidgetInput {
  type?: WidgetType;
  title?: string;
  querySpec?: QuerySpec;
  vizOptions?: Record<string, unknown>;
  position?: WidgetPosition;
}

export function listDashboards(): Promise<DashboardSummary[]> {
  return request('/dashboards');
}

export function getDashboard(id: string): Promise<DashboardWithWidgets> {
  return request(`/dashboards/${id}`);
}

export function createDashboard(input: CreateDashboardInput): Promise<DashboardSummary> {
  return request('/dashboards', { method: 'POST', body: JSON.stringify(input) });
}

export function updateDashboard(
  id: string,
  input: UpdateDashboardInput,
): Promise<DashboardWithWidgets> {
  return request(`/dashboards/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deleteDashboard(id: string): Promise<void> {
  return request(`/dashboards/${id}`, { method: 'DELETE' });
}

export function createWidget(dashboardId: string, input: CreateWidgetInput): Promise<Widget> {
  return request(`/dashboards/${dashboardId}/widgets`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateWidget(
  dashboardId: string,
  widgetId: string,
  input: UpdateWidgetInput,
): Promise<Widget> {
  return request(`/dashboards/${dashboardId}/widgets/${widgetId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deleteWidget(dashboardId: string, widgetId: string): Promise<void> {
  return request(`/dashboards/${dashboardId}/widgets/${widgetId}`, { method: 'DELETE' });
}

export interface AuditLogEntry {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  action: string;
  entity: string;
  entityId: string;
  meta: unknown;
  createdAt: string;
}

export function listAuditLogs(
  params: {
    page?: number;
    pageSize?: number;
    userId?: string;
    entity?: string;
    entityId?: string;
    action?: string;
    from?: string;
    to?: string;
  } = {},
): Promise<PagedResult<AuditLogEntry>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.userId) query.set('userId', params.userId);
  if (params.entity) query.set('entity', params.entity);
  if (params.entityId) query.set('entityId', params.entityId);
  if (params.action) query.set('action', params.action);
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  const qs = query.toString();
  return request(`/audit-logs${qs ? `?${qs}` : ''}`);
}

export type ChatRole = 'user' | 'assistant';

export interface ChatHistoryItem {
  role: ChatRole;
  content: string;
}

export interface SendChatMessageInput {
  conversationId: string;
  message: string;
}

export interface ChatMessageResponse {
  reply: string;
  navigateTo: string | null;
  /** Bu, konusmanin ilk mesajiysa yeni atanan baslik - aksi halde null. */
  title: string | null;
}

export function sendChatMessage(input: SendChatMessageInput): Promise<ChatMessageResponse> {
  return request('/chatbot/message', { method: 'POST', body: JSON.stringify(input) });
}

export interface ChatConversationSummary {
  id: string;
  title: string | null;
  updatedAt: string;
}

export interface ChatConversationDetail {
  id: string;
  title: string | null;
  messages: ChatHistoryItem[];
}

export function listChatConversations(): Promise<ChatConversationSummary[]> {
  return request('/chatbot/conversations');
}

export function createChatConversation(): Promise<ChatConversationSummary> {
  return request('/chatbot/conversations', { method: 'POST' });
}

export function getChatConversation(id: string): Promise<ChatConversationDetail> {
  return request(`/chatbot/conversations/${id}`);
}

export function deleteChatConversation(id: string): Promise<void> {
  return request(`/chatbot/conversations/${id}`, { method: 'DELETE' });
}

async function requestBlob(path: string, method: 'GET' | 'POST' = 'POST'): Promise<Blob> {
  let response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    credentials: 'include',
  });

  if (response.status === 401) {
    const refreshed = await silentRefresh();
    if (refreshed) {
      response = await fetch(`${API_BASE_URL}${path}`, { method, credentials: 'include' });
    }
  }

  if (!response.ok) {
    return throwApiError(response);
  }
  return response.blob();
}

export function exportWidgetCsv(widgetId: string): Promise<Blob> {
  return requestBlob(`/exports/widget/${widgetId}?format=csv`);
}

export function exportDashboardPdf(dashboardId: string): Promise<Blob> {
  return requestBlob(`/exports/dashboard/${dashboardId}/pdf`);
}

export interface ScheduledReport {
  id: string;
  dashboardId: string;
  cron: string;
  recipients: string[];
  isActive: boolean;
  lastRunAt: string | null;
}

export interface CreateReportInput {
  dashboardId: string;
  cron: string;
  recipients: string[];
  isActive?: boolean;
}

export interface UpdateReportInput {
  cron?: string;
  recipients?: string[];
  isActive?: boolean;
}

export function listReports(): Promise<ScheduledReport[]> {
  return request('/reports');
}

export function createReport(input: CreateReportInput): Promise<ScheduledReport> {
  return request('/reports', { method: 'POST', body: JSON.stringify(input) });
}

export function updateReport(id: string, input: UpdateReportInput): Promise<ScheduledReport> {
  return request(`/reports/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deleteReport(id: string): Promise<void> {
  return request(`/reports/${id}`, { method: 'DELETE' });
}

export type AlertOperator = 'lt' | 'lte' | 'gt' | 'gte';

export interface Alert {
  id: string;
  widgetId: string;
  operator: AlertOperator;
  threshold: number;
  recipients: string[];
  lastTriggeredAt: string | null;
}

export interface CreateAlertInput {
  widgetId: string;
  operator: AlertOperator;
  threshold: number;
  recipients: string[];
}

export interface UpdateAlertInput {
  operator?: AlertOperator;
  threshold?: number;
  recipients?: string[];
}

export function listAlerts(): Promise<Alert[]> {
  return request('/alerts');
}

export function createAlert(input: CreateAlertInput): Promise<Alert> {
  return request('/alerts', { method: 'POST', body: JSON.stringify(input) });
}

export function updateAlert(id: string, input: UpdateAlertInput): Promise<Alert> {
  return request(`/alerts/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deleteAlert(id: string): Promise<void> {
  return request(`/alerts/${id}`, { method: 'DELETE' });
}

export interface PagedResult<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export type AccountType = 'CUSTOMER' | 'SUPPLIER' | 'CONTRACTOR' | 'SUBCONTRACTOR';

export interface Account {
  id: string;
  name: string;
  taxNumber: string | null;
  taxOffice: string | null;
  sector: string[];
  accountTypes: AccountType[];
  website: string | null;
  phone: string | null;
  landlinePhone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  district: string | null;
  ownerId: string | null;
  missingCriticalFields: string[];
  customFields: Record<string, string> | null;
  createdByName: string | null;
  interactionCount: number;
  quoteCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AccountWithContacts extends Account {
  contacts: Contact[];
}

export interface AccountInput {
  name: string;
  taxNumber?: string;
  taxOffice?: string;
  sector?: string[];
  accountTypes?: AccountType[];
  website?: string;
  phone?: string;
  landlinePhone?: string;
  email?: string;
  address?: string;
  city?: string;
  district?: string;
  contact?: {
    firstName: string;
    lastName: string;
    department?: string;
    title?: string;
    phone?: string;
    extension?: string;
  };
}

export function listAccounts(
  params: {
    page?: number;
    pageSize?: number;
    q?: string;
    sort?: string;
    from?: string;
    notContactedDays?: number;
    createdById?: string;
  } = {},
): Promise<PagedResult<Account>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.q) query.set('q', params.q);
  if (params.sort) query.set('sort', params.sort);
  if (params.from) query.set('from', params.from);
  if (params.notContactedDays) query.set('notContactedDays', String(params.notContactedDays));
  if (params.createdById) query.set('createdById', params.createdById);
  const qs = query.toString();
  return request(`/accounts${qs ? `?${qs}` : ''}`);
}

/** Ad-hoc (2026-10-20, kullanici istegi, bkz. CLAUDE.md): /firmalar sayfasindaki
 * "Excel'e Aktar" butonu - sales-orders'taki ayni merkezi yapi (bkz. lib/download.ts,
 * exportSalesOrders). O anda ekranda ACIK olan filtreyle eslesen TUM kayitlari
 * (sayfalama yok), o anda GORUNUR olan kolonlarla (ColumnVisibilityPicker'in sirasiyla,
 * dinamik `attr:<key>` ozel alan kolonlari dahil) disa aktarir. */
export function exportAccounts(params: {
  q?: string;
  from?: string;
  notContactedDays?: number;
  createdById?: string;
  columns: string[];
}): Promise<Blob> {
  const query = new URLSearchParams();
  if (params.q) query.set('q', params.q);
  if (params.from) query.set('from', params.from);
  if (params.notContactedDays) query.set('notContactedDays', String(params.notContactedDays));
  if (params.createdById) query.set('createdById', params.createdById);
  query.set('columns', params.columns.join(','));
  return requestBlob(`/accounts/export?${query.toString()}`, 'GET');
}

export function getAccount(id: string): Promise<AccountWithContacts> {
  return request(`/accounts/${id}`);
}

export function createAccount(input: AccountInput): Promise<Account> {
  return request('/accounts', { method: 'POST', body: JSON.stringify(input) });
}

export function updateAccount(id: string, input: Partial<AccountInput>): Promise<Account> {
  return request(`/accounts/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deleteAccount(id: string): Promise<void> {
  return request(`/accounts/${id}`, { method: 'DELETE' });
}

export type ContactStatus = 'ACTIVE' | 'INACTIVE';

export interface Contact {
  id: string;
  firstName: string;
  lastName: string;
  accountId: string | null;
  account?: { id: string; name: string } | null;
  department: string | null;
  title: string | null;
  email: string | null;
  phone: string | null;
  extension: string | null;
  ownerId: string | null;
  status: ContactStatus;
  lastContactedAt: string | null;
  createdById: string | null;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ContactInput {
  firstName: string;
  lastName: string;
  accountId?: string;
  department?: string;
  title?: string;
  email?: string;
  phone?: string;
  extension?: string;
  status?: ContactStatus;
  lastContactedAt?: string;
}

export function listContacts(
  params: {
    page?: number;
    pageSize?: number;
    q?: string;
    accountId?: string;
    status?: ContactStatus;
    sort?: string;
    createdById?: string;
  } = {},
): Promise<PagedResult<Contact>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.q) query.set('q', params.q);
  if (params.accountId) query.set('accountId', params.accountId);
  if (params.status) query.set('status', params.status);
  if (params.sort) query.set('sort', params.sort);
  if (params.createdById) query.set('createdById', params.createdById);
  const qs = query.toString();
  return request(`/contacts${qs ? `?${qs}` : ''}`);
}

/** Ad-hoc (2026-10-20, kullanici istegi, bkz. CLAUDE.md): /kisiler sayfasindaki
 * "Excel'e Aktar" butonu - exportAccounts ile ayni merkezi yapi. */
export function exportContacts(params: {
  q?: string;
  accountId?: string;
  status?: ContactStatus;
  createdById?: string;
  columns: string[];
}): Promise<Blob> {
  const query = new URLSearchParams();
  if (params.q) query.set('q', params.q);
  if (params.accountId) query.set('accountId', params.accountId);
  if (params.status) query.set('status', params.status);
  if (params.createdById) query.set('createdById', params.createdById);
  query.set('columns', params.columns.join(','));
  return requestBlob(`/contacts/export?${query.toString()}`, 'GET');
}

export function getContact(id: string): Promise<Contact> {
  return request(`/contacts/${id}`);
}

export function createContact(input: ContactInput): Promise<Contact> {
  return request('/contacts', { method: 'POST', body: JSON.stringify(input) });
}

export function updateContact(id: string, input: Partial<ContactInput>): Promise<Contact> {
  return request(`/contacts/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deleteContact(id: string): Promise<void> {
  return request(`/contacts/${id}`, { method: 'DELETE' });
}

export interface SectorOption {
  id: string;
  label: string;
  createdAt: string;
}

export function listSectorOptions(): Promise<SectorOption[]> {
  return request('/sector-options');
}

export function createSectorOption(label: string): Promise<SectorOption> {
  return request('/sector-options', { method: 'POST', body: JSON.stringify({ label }) });
}

export function updateSectorOption(id: string, label: string): Promise<SectorOption> {
  return request(`/sector-options/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ label }),
  });
}

export function deleteSectorOption(id: string): Promise<void> {
  return request(`/sector-options/${id}`, { method: 'DELETE' });
}

export interface DepartmentOption {
  id: string;
  label: string;
  createdAt: string;
}

export function listDepartmentOptions(): Promise<DepartmentOption[]> {
  return request('/department-options');
}

export function createDepartmentOption(label: string): Promise<DepartmentOption> {
  return request('/department-options', { method: 'POST', body: JSON.stringify({ label }) });
}

export function updateDepartmentOption(id: string, label: string): Promise<DepartmentOption> {
  return request(`/department-options/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ label }),
  });
}

export function deleteDepartmentOption(id: string): Promise<void> {
  return request(`/department-options/${id}`, { method: 'DELETE' });
}

export interface TitleOption {
  id: string;
  label: string;
  createdAt: string;
}

export function listTitleOptions(): Promise<TitleOption[]> {
  return request('/title-options');
}

export function createTitleOption(label: string): Promise<TitleOption> {
  return request('/title-options', { method: 'POST', body: JSON.stringify({ label }) });
}

export function updateTitleOption(id: string, label: string): Promise<TitleOption> {
  return request(`/title-options/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ label }),
  });
}

export function deleteTitleOption(id: string): Promise<void> {
  return request(`/title-options/${id}`, { method: 'DELETE' });
}

export interface ProductCategoryOption {
  id: string;
  label: string;
  createdAt: string;
}

export function listProductCategoryOptions(): Promise<ProductCategoryOption[]> {
  return request('/product-categories');
}

export function createProductCategoryOption(label: string): Promise<ProductCategoryOption> {
  return request('/product-categories', {
    method: 'POST',
    body: JSON.stringify({ label }),
  });
}

export function updateProductCategoryOption(
  id: string,
  label: string,
): Promise<ProductCategoryOption> {
  return request(`/product-categories/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ label }),
  });
}

export function deleteProductCategoryOption(id: string): Promise<void> {
  return request(`/product-categories/${id}`, { method: 'DELETE' });
}

export interface BrandOption {
  id: string;
  label: string;
  createdAt: string;
}

export function listBrandOptions(): Promise<BrandOption[]> {
  return request('/brand-options');
}

export function browseBrandOptions(params: {
  page?: number;
  pageSize?: number;
  q?: string;
}): Promise<PagedResult<BrandOption>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.q) query.set('q', params.q);
  const qs = query.toString();
  return request(`/brand-options/browse${qs ? `?${qs}` : ''}`);
}

export function createBrandOption(label: string): Promise<BrandOption> {
  return request('/brand-options', {
    method: 'POST',
    body: JSON.stringify({ label }),
  });
}

export function updateBrandOption(id: string, label: string): Promise<BrandOption> {
  return request(`/brand-options/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ label }),
  });
}

export function deleteBrandOption(id: string): Promise<void> {
  return request(`/brand-options/${id}`, { method: 'DELETE' });
}

export interface UnitOption {
  id: string;
  label: string;
  isDefault: boolean;
  createdAt: string;
}

export function listUnitOptions(): Promise<UnitOption[]> {
  return request('/unit-options');
}

export function createUnitOption(label: string): Promise<UnitOption> {
  return request('/unit-options', {
    method: 'POST',
    body: JSON.stringify({ label }),
  });
}

export function updateUnitOption(id: string, label: string): Promise<UnitOption> {
  return request(`/unit-options/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ label }),
  });
}

export function deleteUnitOption(id: string): Promise<void> {
  return request(`/unit-options/${id}`, { method: 'DELETE' });
}

export function setDefaultUnitOption(id: string): Promise<UnitOption> {
  return request(`/unit-options/${id}/set-default`, { method: 'POST' });
}

export interface InteractionTypeOption {
  id: string;
  label: string;
  createdAt: string;
}

export function listInteractionTypeOptions(): Promise<InteractionTypeOption[]> {
  return request('/interaction-type-options');
}

export function createInteractionTypeOption(label: string): Promise<InteractionTypeOption> {
  return request('/interaction-type-options', {
    method: 'POST',
    body: JSON.stringify({ label }),
  });
}

export function updateInteractionTypeOption(
  id: string,
  label: string,
): Promise<InteractionTypeOption> {
  return request(`/interaction-type-options/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ label }),
  });
}

export function deleteInteractionTypeOption(id: string): Promise<void> {
  return request(`/interaction-type-options/${id}`, { method: 'DELETE' });
}

export interface ReminderTypeOption {
  id: string;
  label: string;
  createdAt: string;
}

export function listReminderTypeOptions(): Promise<ReminderTypeOption[]> {
  return request('/reminder-type-options');
}

export function createReminderTypeOption(label: string): Promise<ReminderTypeOption> {
  return request('/reminder-type-options', {
    method: 'POST',
    body: JSON.stringify({ label }),
  });
}

export function updateReminderTypeOption(id: string, label: string): Promise<ReminderTypeOption> {
  return request(`/reminder-type-options/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ label }),
  });
}

export function deleteReminderTypeOption(id: string): Promise<void> {
  return request(`/reminder-type-options/${id}`, { method: 'DELETE' });
}

export interface PaymentMethodOption {
  id: string;
  label: string;
  createdAt: string;
}

export function listPaymentMethodOptions(): Promise<PaymentMethodOption[]> {
  return request('/payment-method-options');
}

export function createPaymentMethodOption(label: string): Promise<PaymentMethodOption> {
  return request('/payment-method-options', {
    method: 'POST',
    body: JSON.stringify({ label }),
  });
}

export function updatePaymentMethodOption(id: string, label: string): Promise<PaymentMethodOption> {
  return request(`/payment-method-options/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ label }),
  });
}

export function deletePaymentMethodOption(id: string): Promise<void> {
  return request(`/payment-method-options/${id}`, { method: 'DELETE' });
}

export interface QuoteRejectionReasonOption {
  id: string;
  label: string;
  createdAt: string;
}

export function listQuoteRejectionReasonOptions(): Promise<QuoteRejectionReasonOption[]> {
  return request('/quote-rejection-reason-options');
}

export function createQuoteRejectionReasonOption(
  label: string,
): Promise<QuoteRejectionReasonOption> {
  return request('/quote-rejection-reason-options', {
    method: 'POST',
    body: JSON.stringify({ label }),
  });
}

export function updateQuoteRejectionReasonOption(
  id: string,
  label: string,
): Promise<QuoteRejectionReasonOption> {
  return request(`/quote-rejection-reason-options/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ label }),
  });
}

export function deleteQuoteRejectionReasonOption(id: string): Promise<void> {
  return request(`/quote-rejection-reason-options/${id}`, { method: 'DELETE' });
}

export interface IbanOptionGroup {
  id: string;
  name: string;
  /** /teklifler/yeni'de IBAN secimi varsayilan olarak bu gruba onceden secili
   * gelir - tenant basina en fazla bir grup isDefault=true olabilir. */
  isDefault: boolean;
  logoKey: string | null;
  logoUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IbanOptionGroupInput {
  name: string;
  isDefault?: boolean;
}

export function listIbanOptionGroups(): Promise<IbanOptionGroup[]> {
  return request('/iban-option-groups');
}

export function createIbanOptionGroup(input: IbanOptionGroupInput): Promise<IbanOptionGroup> {
  return request('/iban-option-groups', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateIbanOptionGroup(
  id: string,
  input: IbanOptionGroupInput,
): Promise<IbanOptionGroup> {
  return request(`/iban-option-groups/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deleteIbanOptionGroup(id: string): Promise<void> {
  return request(`/iban-option-groups/${id}`, { method: 'DELETE' });
}

export function uploadIbanOptionGroupLogo(id: string, file: File): Promise<IbanOptionGroup> {
  const formData = new FormData();
  formData.append('file', file);
  return request(`/iban-option-groups/${id}/logo`, { method: 'POST', body: formData });
}

export function removeIbanOptionGroupLogo(id: string): Promise<IbanOptionGroup> {
  return request(`/iban-option-groups/${id}/logo`, { method: 'DELETE' });
}

export interface IbanOption {
  id: string;
  /** Opsiyonel - bos ise hesap teklif formunda tek basina secilebilir kalir
   * (bkz. IbanOptionGroup doc comment'i). */
  groupId: string | null;
  group: IbanOptionGroup | null;
  bankName: string;
  accountHolderName: string;
  accountNumber: string | null;
  iban: string;
  currency: 'TRY' | 'USD' | 'EUR';
  createdAt: string;
}

export interface IbanOptionInput {
  groupId?: string | null;
  bankName: string;
  accountHolderName: string;
  accountNumber?: string;
  iban: string;
  currency: 'TRY' | 'USD' | 'EUR';
}

export function listIbanOptions(): Promise<IbanOption[]> {
  return request('/iban-options');
}

export function createIbanOption(input: IbanOptionInput): Promise<IbanOption> {
  return request('/iban-options', { method: 'POST', body: JSON.stringify(input) });
}

export function updateIbanOption(id: string, input: IbanOptionInput): Promise<IbanOption> {
  return request(`/iban-options/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deleteIbanOption(id: string): Promise<void> {
  return request(`/iban-options/${id}`, { method: 'DELETE' });
}

export interface TenantSetting {
  key: string;
  value: unknown;
  isDefault: boolean;
}

export function listTenantSettings(): Promise<TenantSetting[]> {
  return request('/tenant-settings');
}

export function updateTenantSetting(key: string, value: unknown): Promise<TenantSetting> {
  return request(`/tenant-settings/${encodeURIComponent(key)}`, {
    method: 'PATCH',
    body: JSON.stringify({ value }),
  });
}

export type ImportEntity = 'accounts' | 'contacts';

export interface ImportPreview {
  headers: string[];
  sampleRows: Record<string, string>[];
  totalRows: number;
}

export interface ImportRowError {
  row: number;
  messages: string[];
}

export interface ImportResult {
  totalRows: number;
  imported: number;
  created: number;
  updated: number;
  errors: ImportRowError[];
}

export type ExportFormat = 'xlsx' | 'pdf';

export function exportEntity(entity: ImportEntity, format: ExportFormat): Promise<Blob> {
  return requestBlob(`/imports/${entity}/export?format=${format}`, 'GET');
}

// --- Firma İçe Aktarma (marka/kaynak-bağımsız, product-imports ile aynı sihirbaz) ------

export interface AccountImportRawPreview {
  rows: string[][];
}

export function previewAccountImportRaw(file: File): Promise<AccountImportRawPreview> {
  const formData = new FormData();
  formData.append('file', file);
  return request('/imports/accounts/preview', { method: 'POST', body: formData });
}

export function previewAccountImportMapped(
  file: File,
  headerRowIndex: number,
): Promise<ImportPreview> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('headerRowIndex', String(headerRowIndex));
  return request('/imports/accounts/preview', { method: 'POST', body: formData });
}

export function runAccountImport(
  file: File,
  headerRowIndex: number,
  mapping: Record<string, string>,
  attributeColumns: string[],
): Promise<ImportResult> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('headerRowIndex', String(headerRowIndex));
  formData.append('mapping', JSON.stringify(mapping));
  formData.append('attributeColumns', JSON.stringify(attributeColumns));
  return request('/imports/accounts', { method: 'POST', body: formData });
}

// --- Kisi Ice Aktarma (marka/kaynak-bagimsiz, accounts ile ayni sihirbaz) ------

export type ContactImportRawPreview = AccountImportRawPreview;

export function previewContactImportRaw(file: File): Promise<ContactImportRawPreview> {
  const formData = new FormData();
  formData.append('file', file);
  return request('/imports/contacts/preview', { method: 'POST', body: formData });
}

export function previewContactImportMapped(
  file: File,
  headerRowIndex: number,
): Promise<ImportPreview> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('headerRowIndex', String(headerRowIndex));
  return request('/imports/contacts/preview', { method: 'POST', body: formData });
}

export function runContactImport(
  file: File,
  headerRowIndex: number,
  mapping: Record<string, string>,
  attributeColumns: string[],
): Promise<ImportResult> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('headerRowIndex', String(headerRowIndex));
  formData.append('mapping', JSON.stringify(mapping));
  formData.append('attributeColumns', JSON.stringify(attributeColumns));
  return request('/imports/contacts', { method: 'POST', body: formData });
}

// --- Ürün İçe Aktarma (Faz B, marka bazlı heterojen liste import) ----------

export interface ProductImportRawPreview {
  rows: string[][];
}

export interface ProductImportPreview {
  headers: string[];
  sampleRows: Record<string, string>[];
  totalRows: number;
}

export interface ProductImportResult extends ImportResult {
  created: number;
  updated: number;
}
export type NumberFormat = 'tr' | 'en';

export function previewProductImportRaw(file: File): Promise<ProductImportRawPreview> {
  const formData = new FormData();
  formData.append('file', file);
  return request('/product-imports/preview', { method: 'POST', body: formData });
}

export function previewProductImportMapped(
  file: File,
  headerRowIndex: number,
): Promise<ProductImportPreview> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('headerRowIndex', String(headerRowIndex));
  return request('/product-imports/preview', { method: 'POST', body: formData });
}

export function runProductImport(
  productListId: string,
  file: File,
  headerRowIndex: number,
  mapping: Record<string, string>,
  attributeColumns: string[],
  numberFormat: NumberFormat,
): Promise<ProductImportResult> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('headerRowIndex', String(headerRowIndex));
  formData.append('mapping', JSON.stringify(mapping));
  formData.append('attributeColumns', JSON.stringify(attributeColumns));
  formData.append('numberFormat', numberFormat);
  return request(`/product-imports/${productListId}`, { method: 'POST', body: formData });
}

// --- Teklif İçe Aktarma (kalem detayı taşımayan, özet/toplam-tutar excel'leri) -----

export interface QuoteImportRawPreview {
  rows: string[][];
}

export interface QuoteImportPreview {
  headers: string[];
  sampleRows: Record<string, string>[];
  totalRows: number;
}

export interface QuoteImportResult extends ImportResult {
  created: number;
  updated: number;
}

export function previewQuoteImportRaw(file: File): Promise<QuoteImportRawPreview> {
  const formData = new FormData();
  formData.append('file', file);
  return request('/quote-imports/preview', { method: 'POST', body: formData });
}

export function previewQuoteImportMapped(
  file: File,
  headerRowIndex: number,
): Promise<QuoteImportPreview> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('headerRowIndex', String(headerRowIndex));
  return request('/quote-imports/preview', { method: 'POST', body: formData });
}

export function runQuoteImport(
  file: File,
  headerRowIndex: number,
  mapping: Record<string, string>,
  attributeColumns: string[],
  numberFormat: NumberFormat,
): Promise<QuoteImportResult> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('headerRowIndex', String(headerRowIndex));
  formData.append('mapping', JSON.stringify(mapping));
  formData.append('attributeColumns', JSON.stringify(attributeColumns));
  formData.append('numberFormat', numberFormat);
  return request('/quote-imports', { method: 'POST', body: formData });
}

// --- Teklif Kalemi İçe Aktarma (/teklifler/yeni "Ürün Listesi" kartı, sabit şablon) ----

export interface QuoteItemImportLine {
  productId: string;
  productListId: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  currency: string;
  discountPct: number;
  /** Dosyada boşsa null - form tenant varsayılan KDV'sini uygular. */
  vatPct: number | null;
  brand: string | null;
  /** Sadece gruplu içe aktarmada dolu - satırın ait olduğu grubun adı. */
  groupName: string | null;
}

export interface QuoteItemImportResult {
  items: QuoteItemImportLine[];
  /** Sistemde bulunamayan ürünler için oluşturulan yeni ürün listesi (yoksa null). */
  productList: { id: string; name: string } | null;
  matchedCount: number;
  createdProductCount: number;
  /** Backend'in dosya başlıklarından algıladığı şablon (gruplu/grupsuz). */
  format: 'UNGROUPED' | 'GROUPED';
}

/** 400 IMPORT_ROWS_INVALID hatasının `details.errors` alanı. */
export interface QuoteItemImportRowError {
  row: number;
  messages: string[];
}

export function importQuoteItems(file: File): Promise<QuoteItemImportResult> {
  const formData = new FormData();
  formData.append('file', file);
  return request('/quote-imports/items', { method: 'POST', body: formData });
}

export function downloadQuoteItemImportTemplate(): Promise<Blob> {
  return requestBlob('/quote-imports/items/template', 'GET');
}

export function downloadQuoteGroupedItemImportTemplate(): Promise<Blob> {
  return requestBlob('/quote-imports/grouped-items/template', 'GET');
}

// --- Görüşme İçe Aktarma (marka/kaynak-bağımsız, accounts/product-imports ile aynı sihirbaz) --

export interface InteractionImportRawPreview {
  rows: string[][];
}

export type InteractionImportPreview = ImportPreview;
export type InteractionImportResult = ImportResult;

export function previewInteractionImportRaw(file: File): Promise<InteractionImportRawPreview> {
  const formData = new FormData();
  formData.append('file', file);
  return request('/interaction-imports/preview', { method: 'POST', body: formData });
}

export function previewInteractionImportMapped(
  file: File,
  headerRowIndex: number,
): Promise<InteractionImportPreview> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('headerRowIndex', String(headerRowIndex));
  return request('/interaction-imports/preview', { method: 'POST', body: formData });
}

export function runInteractionImport(
  file: File,
  headerRowIndex: number,
  mapping: Record<string, string>,
  attributeColumns: string[],
): Promise<InteractionImportResult> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('headerRowIndex', String(headerRowIndex));
  formData.append('mapping', JSON.stringify(mapping));
  formData.append('attributeColumns', JSON.stringify(attributeColumns));
  return request('/interaction-imports', { method: 'POST', body: formData });
}

// --- Kullanicilar / Davetler -----------------------------------------------

export function listUsers(includeInactive = false): Promise<SafeUser[]> {
  const query = includeInactive ? '?includeInactive=true' : '';
  return request(`/users${query}`);
}

export interface CreateUserInput {
  email: string;
  name: string;
  roleIds: string[];
}

export function createUser(
  input: CreateUserInput,
): Promise<{ user: SafeUser; temporaryPassword: string }> {
  return request('/users', { method: 'POST', body: JSON.stringify(input) });
}

export function resetUserPassword(userId: string): Promise<{ temporaryPassword: string }> {
  return request(`/users/${userId}/reset-password`, { method: 'POST' });
}

export function updateUserRole(userId: string, roleIds: string[]): Promise<SafeUser> {
  return request(`/users/${userId}/role`, {
    method: 'PATCH',
    body: JSON.stringify({ roleIds }),
  });
}

export function updateUserActive(userId: string, isActive: boolean): Promise<SafeUser> {
  return request(`/users/${userId}/active`, {
    method: 'PATCH',
    body: JSON.stringify({ isActive }),
  });
}

export interface UserStats {
  user: SafeUser;
  counts: {
    accounts: number;
    contacts: number;
    interactions: number;
    opportunities: number;
    quotes: number;
    projects: number;
    purchaseOrders: number;
    salesOrders: number;
  };
  responsibleProjects: { id: string; projectNumber: string; name: string }[];
}

export function getUserStats(userId: string): Promise<UserStats> {
  return request(`/users/${userId}/stats`);
}

export type UserStatsEntityKind =
  | 'accounts'
  | 'contacts'
  | 'interactions'
  | 'opportunities'
  | 'quotes'
  | 'projects'
  | 'purchaseOrders'
  | 'salesOrders';

export interface UserStatsAccountRow {
  id: string;
  name: string;
  sector: string[];
  phone: string | null;
  email: string | null;
  createdAt: string;
}

export interface UserStatsContactRow {
  id: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
  createdAt: string;
  account: { name: string } | null;
}

export interface UserStatsInteractionRow {
  id: string;
  occurredAt: string;
  type: string;
  status: string;
  account: { name: string } | null;
  contact: { firstName: string; lastName: string } | null;
}

export interface UserStatsOpportunityRow {
  id: string;
  name: string;
  stage: string;
  estimatedValue: string | null;
  estimatedValueCurrency: string;
  occurredAt: string;
}

export interface UserStatsQuoteRow {
  id: string;
  quoteNumber: string;
  quoteDate: string;
  status: string;
  account: { name: string };
}

export interface UserStatsProjectRow {
  id: string;
  projectNumber: string;
  name: string;
  estimatedBudget: string;
  account: { name: string };
}

export interface UserStatsPurchaseOrderRow {
  id: string;
  orderNumber: string;
  status: string;
  createdAt: string;
  quote: { quoteNumber: string } | null;
}

export interface UserStatsSalesOrderRow {
  id: string;
  orderNumber: string;
  status: string;
  createdAt: string;
  account: { name: string };
  quote: { quoteNumber: string } | null;
}

export type UserStatsEntityRow<K extends UserStatsEntityKind> = K extends 'accounts'
  ? UserStatsAccountRow
  : K extends 'contacts'
    ? UserStatsContactRow
    : K extends 'interactions'
      ? UserStatsInteractionRow
      : K extends 'opportunities'
        ? UserStatsOpportunityRow
        : K extends 'quotes'
          ? UserStatsQuoteRow
          : K extends 'projects'
            ? UserStatsProjectRow
            : K extends 'purchaseOrders'
              ? UserStatsPurchaseOrderRow
              : UserStatsSalesOrderRow;

export function getUserStatsEntityRows<K extends UserStatsEntityKind>(
  userId: string,
  entity: K,
): Promise<UserStatsEntityRow<K>[]> {
  return request(`/users/${userId}/stats/${entity}`);
}

// --- Roller / Sayfa Yonetimi (dinamik RBAC) ---------------------------------

export interface PageTabDefinition {
  key: string;
  label: string;
  supportedActions?: CrudPermissionAction[];
}

export interface PageDefinition {
  key: string;
  label: string;
  tabs?: PageTabDefinition[];
  alwaysVisible?: boolean;
  requiresModule?: string;
  supportedActions?: CrudPermissionAction[];
}

export function getPageRegistry(): Promise<PageDefinition[]> {
  return request('/page-registry');
}

export interface RolePermissionView {
  pageKey: string;
  tabKey: string | null;
  action: PermissionAction;
}

export interface RoleView {
  id: string;
  name: string;
  isSystem: boolean;
  isBasic: boolean;
  isCompanyAdmin: boolean;
  userCount: number;
  permissions: RolePermissionView[];
}

export interface RolePermissionInput {
  pageKey: string;
  tabKey?: string | null;
  actions: PermissionAction[];
}

export interface CreateRoleInput {
  name: string;
  permissions: RolePermissionInput[];
}

export interface UpdateRoleInput {
  name?: string;
  permissions?: RolePermissionInput[];
}

export function listRoles(): Promise<RoleView[]> {
  return request('/roles');
}

export function createRole(input: CreateRoleInput): Promise<RoleView> {
  return request('/roles', { method: 'POST', body: JSON.stringify(input) });
}

export function updateRole(id: string, input: UpdateRoleInput): Promise<RoleView> {
  return request(`/roles/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deleteRole(id: string): Promise<void> {
  return request(`/roles/${id}`, { method: 'DELETE' });
}

export type CalendarAttendeeStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED';

export interface CalendarEventAttendee {
  id: string;
  userId: string;
  note: string | null;
  status: CalendarAttendeeStatus;
  responseNote: string | null;
  respondedAt: string | null;
}

export interface CalendarEvent {
  id: string;
  title: string;
  description: string | null;
  reminderType: string | null;
  startAt: string;
  endAt: string;
  allDay: boolean;
  isMeeting: boolean;
  createdById: string;
  attendees: CalendarEventAttendee[];
}

export interface CalendarEventAttendeeInput {
  userId: string;
  note?: string;
}

export interface CalendarEventInput {
  title: string;
  description?: string;
  reminderType?: string;
  startAt: string;
  endAt: string;
  allDay?: boolean;
  isMeeting?: boolean;
  attendees?: CalendarEventAttendeeInput[];
}

export interface AssignableUser {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export function listAssignableCalendarUsers(): Promise<AssignableUser[]> {
  return request('/calendar-events/assignable-users');
}

export function listCalendarEvents(
  params: {
    from?: string;
    to?: string;
    order?: 'asc' | 'desc';
    /** Verilmezse kendi ajandam (mevcut birlesik gorunum). Baska bir kullanicinin
     * id'si verilirse, o kullanici bana ajandasini paylasmissa sadece onun
     * katildigi etkinlikler doner (bkz. CalendarSharingSection / /ajanda dropdown). */
    userId?: string;
  } = {},
): Promise<CalendarEvent[]> {
  const query = new URLSearchParams();
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  if (params.order) query.set('order', params.order);
  if (params.userId) query.set('userId', params.userId);
  const qs = query.toString();
  return request(`/calendar-events${qs ? `?${qs}` : ''}`);
}

export interface CalendarShareUser {
  id: string;
  name: string;
  avatarUrl: string | null;
}

/** Ajandami kimlerin gorebildigi (ben owner'im) - /profile?tab=security. */
export function getMyCalendarGrants(): Promise<CalendarShareUser[]> {
  return request('/calendar-shares/my-grants');
}

export function updateMyCalendarGrants(viewerIds: string[]): Promise<CalendarShareUser[]> {
  return request('/calendar-shares/my-grants', {
    method: 'PUT',
    body: JSON.stringify({ viewerIds }),
  });
}

/** Kimlerin ajandasini gorebildigim (ben viewer'im) - /ajanda dropdown. */
export function getCalendarsSharedWithMe(): Promise<CalendarShareUser[]> {
  return request('/calendar-shares/shared-with-me');
}

export function getCalendarEvent(id: string): Promise<CalendarEvent> {
  return request(`/calendar-events/${id}`);
}

export function createCalendarEvent(input: CalendarEventInput): Promise<CalendarEvent> {
  return request('/calendar-events', { method: 'POST', body: JSON.stringify(input) });
}

export function updateCalendarEvent(
  id: string,
  input: Partial<CalendarEventInput>,
): Promise<CalendarEvent> {
  return request(`/calendar-events/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deleteCalendarEvent(id: string): Promise<void> {
  return request(`/calendar-events/${id}`, { method: 'DELETE' });
}

export interface PendingCalendarInvite {
  attendeeId: string;
  eventId: string;
  eventTitle: string;
  eventDescription: string | null;
  startAt: string;
  endAt: string;
  allDay: boolean;
  creatorId: string;
  creatorName: string;
}

export interface SentCalendarInvite {
  attendeeId: string;
  eventId: string;
  eventTitle: string;
  startAt: string;
  attendeeUserId: string;
  attendeeName: string;
  status: CalendarAttendeeStatus;
  responseNote: string | null;
  respondedAt: string | null;
}

export interface RespondToCalendarEventInput {
  status: 'ACCEPTED' | 'DECLINED';
  /** DECLINED'ta zorunlu, ACCEPTED'ta opsiyonel (bkz. RespondToCalendarEventSchema). */
  responseNote?: string;
}

/** Ad-hoc (2026-09-29): katilimci daveti kabul/red akisi - /ajanda ustundeki panel
 * ve altindaki "gonderdigim davetler" tablosu bu uclari kullanir. */
export function listPendingCalendarInvites(): Promise<PendingCalendarInvite[]> {
  return request('/calendar-events/pending-invites');
}

export function listSentCalendarInvites(): Promise<SentCalendarInvite[]> {
  return request('/calendar-events/sent-invites');
}

export function respondToCalendarEvent(
  eventId: string,
  input: RespondToCalendarEventInput,
): Promise<CalendarEvent> {
  return request(`/calendar-events/${eventId}/respond`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export type NoteColor = 'YELLOW' | 'BLUE' | 'RED' | 'GREEN' | 'PURPLE';

export interface NoteReminderSummary {
  id: string;
  title: string;
  description: string | null;
  startAt: string;
}

export interface Note {
  id: string;
  content: string;
  color: NoteColor;
  /** true: not sadece olusturana gorunur. false: tenant'taki herkese paylasimli. */
  isPrivate: boolean;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  reminder: NoteReminderSummary | null;
}

export interface NoteReminderInput {
  startAt: string;
  title: string;
  description?: string;
}

export interface CreateNoteInput {
  content: string;
  color: NoteColor;
  isPrivate: boolean;
  reminder?: NoteReminderInput;
}

export interface UpdateNoteInput {
  content?: string;
  color?: NoteColor;
  isPrivate?: boolean;
  /** undefined = hatirlatmaya dokunma, null = kaldir, obje = olustur/guncelle. */
  reminder?: NoteReminderInput | null;
}

export function listNotes(): Promise<Note[]> {
  return request('/notes');
}

export function createNote(input: CreateNoteInput): Promise<Note> {
  return request('/notes', { method: 'POST', body: JSON.stringify(input) });
}

export function updateNote(id: string, input: UpdateNoteInput): Promise<Note> {
  return request(`/notes/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deleteNote(id: string): Promise<void> {
  return request(`/notes/${id}`, { method: 'DELETE' });
}

// --- Kanban -----------------------------------------------------------------

export type KanbanColumn = 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE';
export type KanbanPriority = 'LOW' | 'MEDIUM' | 'HIGH';

export interface KanbanTenantRef {
  id: string;
  name: string;
}

export interface KanbanBoardSummary {
  id: string;
  name: string;
  /** false: pano ortak (diger) sirket tarafindan olusturulmus. */
  isOwner: boolean;
  ownerTenant: KanbanTenantRef;
  partnerTenant: KanbanTenantRef | null;
  cardCounts: Record<KanbanColumn, number>;
  createdAt: string;
}

export interface KanbanAssignee {
  id: string;
  name: string;
  avatarUrl: string | null;
  /** true: atanan kisi ortak sirketin kullanicisi (avatari gosterilemez). */
  isExternal: boolean;
}

/** Karta eklenen gecmis notu (revize veya ilerleme). */
export interface KanbanCardNote {
  id: string;
  note: string;
  /** null = notu yazan kullanici silinmis. */
  authorName: string | null;
  createdAt: string;
}

export interface KanbanCard {
  id: string;
  title: string;
  description: string | null;
  column: KanbanColumn;
  position: number;
  priority: KanbanPriority;
  /** YYYY-MM-DD */
  dueDate: string | null;
  /** null = karta kimse atanmamis. */
  assignee: KanbanAssignee | null;
  completedAt: string | null;
  /** Revize gecmisi, en yeni once (Incelemede -> Devam Ediyor geri cekilisinde zorunlu
   * not alinir). Kartta yalnizca revisions[0] gosterilir. */
  revisions: KanbanCardNote[];
  /** Ilerleme notlari, en yeni once (Devam Ediyor -> Incelemede tasimasinda opsiyonel).
   * Incelemede kartinda yalnizca progressNotes[0] gosterilir. */
  progressNotes: KanbanCardNote[];
  createdAt: string;
}

export interface KanbanBoardDetail {
  id: string;
  name: string;
  isOwner: boolean;
  ownerTenant: KanbanTenantRef;
  partnerTenant: KanbanTenantRef | null;
  cards: KanbanCard[];
}

export interface CreateKanbanBoardInput {
  name: string;
  partnerTenantId?: string;
}

export interface KanbanCardInput {
  title: string;
  description?: string | null;
  /** null = atanmamis. */
  assigneeUserId: string | null;
  priority: KanbanPriority;
  dueDate?: string | null;
}

export interface KanbanAssignableUser {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export function listKanbanBoards(): Promise<KanbanBoardSummary[]> {
  return request('/kanban/boards');
}

export function getKanbanBoard(id: string): Promise<KanbanBoardDetail> {
  return request(`/kanban/boards/${id}`);
}

export function createKanbanBoard(input: CreateKanbanBoardInput): Promise<KanbanBoardSummary> {
  return request('/kanban/boards', { method: 'POST', body: JSON.stringify(input) });
}

export function renameKanbanBoard(id: string, name: string): Promise<void> {
  return request(`/kanban/boards/${id}`, { method: 'PATCH', body: JSON.stringify({ name }) });
}

export function deleteKanbanBoard(id: string): Promise<void> {
  return request(`/kanban/boards/${id}`, { method: 'DELETE' });
}

export function listKanbanAssignableUsers(): Promise<KanbanAssignableUser[]> {
  return request('/kanban/assignable-users');
}

export function createKanbanCard(boardId: string, input: KanbanCardInput): Promise<KanbanCard> {
  return request(`/kanban/boards/${boardId}/cards`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateKanbanCard(
  boardId: string,
  cardId: string,
  input: Partial<KanbanCardInput>,
): Promise<KanbanCard> {
  return request(`/kanban/boards/${boardId}/cards/${cardId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function moveKanbanCard(
  boardId: string,
  cardId: string,
  input: { column: KanbanColumn; index: number; revisionNote?: string; progressNote?: string },
): Promise<void> {
  return request(`/kanban/boards/${boardId}/cards/${cardId}/move`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function deleteKanbanCard(boardId: string, cardId: string): Promise<void> {
  return request(`/kanban/boards/${boardId}/cards/${cardId}`, { method: 'DELETE' });
}

/** Eskiden 5 sabit degerli bir union'du - artik tenant'in /settings?tab=crm'de yonettigi
 * dinamik InteractionTypeOption listesine karsi dogrulanan serbest metin (bkz.
 * schema.prisma Interaction.type yorumu, InteractionTypeSelect). */
export type InteractionType = string;
export type InteractionStatus = 'OPEN' | 'CLOSED';
export type OpportunityStage = 'NEW' | 'QUALIFIED' | 'PROPOSAL' | 'WON' | 'LOST';
export type CurrencyCode = 'TRY' | 'USD' | 'EUR' | 'GBP' | 'CHF' | 'JPY';

export interface Opportunity {
  id: string;
  accountId: string;
  account: Account | null;
  interactionId: string | null;
  quoteId: string | null;
  name: string;
  stage: OpportunityStage;
  estimatedValue: string | null;
  estimatedValueCurrency: CurrencyCode;
  description: string | null;
  occurredAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface InteractionParticipant {
  id: string;
  name: string;
  isInternal: boolean;
  note: string | null;
}

export interface Interaction {
  id: string;
  accountId: string | null;
  contactId: string | null;
  account: Account | null;
  contact: Contact | null;
  type: InteractionType;
  subject: string | null;
  notes: string | null;
  occurredAt: string;
  status: InteractionStatus;
  accountAutoCreated: boolean;
  contactAutoCreated: boolean;
  customFields: Record<string, string> | null;
  participants: InteractionParticipant[];
  opportunity: Opportunity | null;
  /** "Bağlı Görüşme Ekle" ile eklenen ek kayıtlar için ana görüşmenin id'si - bkz.
   * schema.prisma Interaction.parentInteractionId yorumu. */
  parentInteractionId: string | null;
  /** Görüşmeyi fiilen yapan kullanıcı - bkz. schema.prisma Interaction.performedByUserId
   * yorumu. */
  performedByUserId: string | null;
  performedByName: string | null;
  createdById: string;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateInteractionInput {
  accountId?: string;
  accountName?: string;
  contactId?: string;
  contactName?: string;
  type: InteractionType;
  subject?: string;
  notes?: string;
  occurredAt: string;
  participants?: { name: string; isInternal: boolean; note?: string }[];
  opportunity?: {
    name: string;
    stage?: OpportunityStage;
    estimatedValue?: number;
    estimatedValueCurrency?: CurrencyCode;
  };
  reminder?: {
    startAt: string;
    title: string;
    description?: string;
    assignees: { userId: string }[];
  };
  /** "Bağlı Görüşme Ekle" modalından oluşturulan ek kayıtlar için ana görüşmenin id'si. */
  parentInteractionId?: string;
  /** Görüşmeyi fiilen yapan kullanıcı. */
  performedByUserId?: string;
}

export interface UpdateInteractionInput {
  type?: InteractionType;
  subject?: string;
  notes?: string;
  occurredAt?: string;
  status?: InteractionStatus;
  /** Sadece "Bağlı Görüşme Ekle" ile oluşturulan kayıtların düzenleme modalından gelir. */
  contactId?: string;
  performedByUserId?: string;
  /** M10: verilince mevcut katılımcı listesinin tamamının yerine geçer (replace). */
  participants?: { name: string; isInternal: boolean; note?: string }[];
}

export interface ReminderConflict {
  userId: string;
  suggestedStartAt: string;
}

export interface CreateInteractionResult {
  interaction: Interaction;
  reminderConflicts: ReminderConflict[];
}

export function listInteractions(
  params: {
    page?: number;
    pageSize?: number;
    q?: string;
    accountId?: string;
    contactId?: string;
    createdById?: string;
    type?: InteractionType;
    status?: InteractionStatus;
    from?: string;
    to?: string;
    parentInteractionId?: string;
  } = {},
): Promise<PagedResult<Interaction>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.q) query.set('q', params.q);
  if (params.accountId) query.set('accountId', params.accountId);
  if (params.contactId) query.set('contactId', params.contactId);
  if (params.createdById) query.set('createdById', params.createdById);
  if (params.type) query.set('type', params.type);
  if (params.status) query.set('status', params.status);
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  if (params.parentInteractionId) query.set('parentInteractionId', params.parentInteractionId);
  const qs = query.toString();
  return request(`/interactions${qs ? `?${qs}` : ''}`);
}

export interface InteractionCreator {
  id: string;
  name: string;
}

export function listInteractionCreators(): Promise<InteractionCreator[]> {
  return request('/interactions/creators');
}

export function exportInteractions(format: ExportFormat): Promise<Blob> {
  return requestBlob(`/interactions/export?format=${format}`, 'GET');
}

/** Ad-hoc (2026-10-20, kullanici istegi, bkz. CLAUDE.md): /gorusmeler sayfasindaki
 * "Excel'e Aktar" butonu - exportAccounts/exportContacts ile ayni merkezi yapi, yukaridaki
 * exportInteractions (PDF+Excel, tum kayit, sabit kolon) ile KARISTIRILMAMALI - o PDF
 * secenegi icin aynen kaliyor, bu YENI ve ayri bir uc (/interactions/export-filtered). */
export function exportInteractionsFiltered(params: {
  q?: string;
  accountId?: string;
  contactId?: string;
  createdById?: string;
  type?: InteractionType;
  status?: InteractionStatus;
  from?: string;
  to?: string;
  columns: string[];
}): Promise<Blob> {
  const query = new URLSearchParams();
  if (params.q) query.set('q', params.q);
  if (params.accountId) query.set('accountId', params.accountId);
  if (params.contactId) query.set('contactId', params.contactId);
  if (params.createdById) query.set('createdById', params.createdById);
  if (params.type) query.set('type', params.type);
  if (params.status) query.set('status', params.status);
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  query.set('columns', params.columns.join(','));
  return requestBlob(`/interactions/export-filtered?${query.toString()}`, 'GET');
}

export function getInteraction(id: string): Promise<Interaction> {
  return request(`/interactions/${id}`);
}

export function createInteraction(input: CreateInteractionInput): Promise<CreateInteractionResult> {
  return request('/interactions', { method: 'POST', body: JSON.stringify(input) });
}

export function updateInteraction(id: string, input: UpdateInteractionInput): Promise<Interaction> {
  return request(`/interactions/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deleteInteraction(id: string): Promise<void> {
  return request(`/interactions/${id}`, { method: 'DELETE' });
}

export interface OpportunityInput {
  accountId: string;
  name: string;
  stage?: OpportunityStage;
  estimatedValue?: number;
  estimatedValueCurrency?: CurrencyCode;
  description?: string;
  occurredAt?: string;
}

export interface CreateOpportunityInput extends OpportunityInput {
  reminder?: {
    startAt: string;
    title?: string;
    assignees: { userId: string; note?: string }[];
  };
}

export interface CreateOpportunityResult {
  opportunity: Opportunity;
  reminderConflicts: ReminderConflict[];
}

export function listOpportunities(
  params: {
    page?: number;
    pageSize?: number;
    accountId?: string;
    stage?: OpportunityStage;
    minEstimatedValue?: number;
    from?: string;
    to?: string;
    sort?: string;
  } = {},
): Promise<PagedResult<Opportunity>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.accountId) query.set('accountId', params.accountId);
  if (params.stage) query.set('stage', params.stage);
  if (params.minEstimatedValue !== undefined) {
    query.set('minEstimatedValue', String(params.minEstimatedValue));
  }
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  if (params.sort) query.set('sort', params.sort);
  const qs = query.toString();
  return request(`/opportunities${qs ? `?${qs}` : ''}`);
}

export function getOpportunity(id: string): Promise<Opportunity> {
  return request(`/opportunities/${id}`);
}

export function createOpportunity(input: CreateOpportunityInput): Promise<CreateOpportunityResult> {
  return request('/opportunities', { method: 'POST', body: JSON.stringify(input) });
}

export function updateOpportunity(
  id: string,
  input: Partial<OpportunityInput>,
): Promise<Opportunity> {
  return request(`/opportunities/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deleteOpportunity(id: string): Promise<void> {
  return request(`/opportunities/${id}`, { method: 'DELETE' });
}

export interface Warehouse {
  id: string;
  name: string;
  address: string | null;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WarehouseInput {
  name: string;
  address?: string;
  isDefault?: boolean;
}

export function listWarehouses(
  params: { page?: number; pageSize?: number; q?: string } = {},
): Promise<PagedResult<Warehouse>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.q) query.set('q', params.q);
  const qs = query.toString();
  return request(`/warehouses${qs ? `?${qs}` : ''}`);
}

export function getWarehouseById(id: string): Promise<Warehouse> {
  return request(`/warehouses/${id}`);
}

export function createWarehouse(input: WarehouseInput): Promise<Warehouse> {
  return request('/warehouses', { method: 'POST', body: JSON.stringify(input) });
}

export function updateWarehouse(id: string, input: Partial<WarehouseInput>): Promise<Warehouse> {
  return request(`/warehouses/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deleteWarehouse(id: string): Promise<void> {
  return request(`/warehouses/${id}`, { method: 'DELETE' });
}

/** Depo krokisi (bkz. docs/VARSAYIMLAR.md V96) - tum olculer metre. */
interface WarehouseElementBase {
  id: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  height: number;
  rotation: number;
}

export interface WarehouseStorageElement extends WarehouseElementBase {
  type: 'SHELF' | 'CABINET' | 'AREA';
  code: string;
  levels: number;
  bays: number;
}

export interface WarehouseStructureElement extends WarehouseElementBase {
  type: 'WALL' | 'COLUMN' | 'DOOR';
}

export type WarehouseLayoutElement = WarehouseStorageElement | WarehouseStructureElement;
export type WarehouseLayoutElementType = WarehouseLayoutElement['type'];

/** Ayri bir kapali mekan (orn. ayni deponun iki binasi) - bkz. docs/VARSAYIMLAR.md V99. */
export interface WarehouseSpace {
  name: string;
  outline: { x: number; y: number }[];
}

export interface WarehouseLayoutModel {
  wallHeight: number;
  spaces: WarehouseSpace[];
  elements: WarehouseLayoutElement[];
}

export interface WarehouseSlot {
  elementId: string;
  level: number;
  bay: number;
}

export interface WarehouseMapLocation extends WarehouseSlot {
  id: string;
  productId: string;
  productName: string;
  sku: string | null;
  unit: string;
  /** Bu gozdeki miktar; girilmemisse null. */
  quantity: number | null;
  /** Urunun bu depodaki toplam stogu. */
  stockQuantity: number;
}

export interface WarehouseMap {
  warehouseId: string;
  warehouseName: string;
  /** Kroki henuz cizilmemisse 0. */
  version: number;
  model: WarehouseLayoutModel | null;
  locations: WarehouseMapLocation[];
}

export interface SaveWarehouseLayoutInput {
  baseVersion: number;
  model: WarehouseLayoutModel;
  force?: boolean;
}

export interface ProductLocationInput extends WarehouseSlot {
  productId: string;
  quantity: number | null;
}

export interface ProductLocationSearchResult {
  productId: string;
  productName: string;
  sku: string | null;
  unit: string;
  warehouses: {
    warehouseId: string;
    warehouseName: string;
    quantity: number;
    locations: (WarehouseSlot & {
      elementCode: string;
      elementType: WarehouseStorageElement['type'];
      /** Bu gozdeki miktar; girilmemisse null. */
      quantity: number | null;
    })[];
  }[];
}

export function getWarehouseMap(warehouseId: string): Promise<WarehouseMap> {
  return request(`/warehouses/${warehouseId}/layout`);
}

export function saveWarehouseLayout(
  warehouseId: string,
  input: SaveWarehouseLayoutInput,
): Promise<WarehouseMap> {
  return request(`/warehouses/${warehouseId}/layout`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export function deleteWarehouseLayout(warehouseId: string): Promise<void> {
  return request(`/warehouses/${warehouseId}/layout`, { method: 'DELETE' });
}

export function createProductLocation(
  warehouseId: string,
  input: ProductLocationInput,
): Promise<{ id: string }> {
  return request(`/warehouses/${warehouseId}/locations`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateProductLocation(
  warehouseId: string,
  locationId: string,
  quantity: number | null,
): Promise<void> {
  return request(`/warehouses/${warehouseId}/locations/${locationId}`, {
    method: 'PATCH',
    body: JSON.stringify({ quantity }),
  });
}

export function deleteProductLocation(warehouseId: string, locationId: string): Promise<void> {
  return request(`/warehouses/${warehouseId}/locations/${locationId}`, { method: 'DELETE' });
}

/** Kroki sayfasindaki tablo: depoda stogu olan veya bir goze konmus her urun (V98). */
export interface WarehouseProductRow {
  productId: string;
  productName: string;
  sku: string | null;
  unit: string;
  /** Stok kaydi yoksa null. */
  stockQuantity: number | null;
  locations: (WarehouseSlot & { id: string; quantity: number | null })[];
}

export function listWarehouseProducts(
  warehouseId: string,
  params: { page: number; pageSize: number; q?: string },
): Promise<PagedResult<WarehouseProductRow>> {
  const query = new URLSearchParams({
    page: String(params.page),
    pageSize: String(params.pageSize),
  });
  if (params.q) query.set('q', params.q);
  return request(`/warehouses/${warehouseId}/products?${query.toString()}`);
}

export function searchProductLocations(q: string): Promise<ProductLocationSearchResult[]> {
  return request(`/warehouse-locations/search?${new URLSearchParams({ q }).toString()}`);
}

/**
 * Pano cizim kutuphanesi komponenti (bkz. docs/VARSAYIMLAR.md V52, Faz D3) - tenant
 * bazinda, built-in satirlar "drawings" modulu acilinca otomatik kopyalanir
 * (isBuiltIn=true), tenant kendi kopyasini serbestce duzenleyebilir/silebilir.
 */
export interface DrawingLibraryComponent {
  id: string;
  key: string;
  name: string;
  category: string;
  defaultWidthMm: string;
  defaultHeightMm: string;
  symbol: Record<string, unknown> | null;
  isBuiltIn: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DrawingLibraryComponentInput {
  key: string;
  name: string;
  category: string;
  defaultWidthMm: number;
  defaultHeightMm: number;
  symbol?: Record<string, unknown>;
}

export function listDrawingLibraryComponents(): Promise<DrawingLibraryComponent[]> {
  return request('/drawing-library');
}

export function createDrawingLibraryComponent(
  input: DrawingLibraryComponentInput,
): Promise<DrawingLibraryComponent> {
  return request('/drawing-library', { method: 'POST', body: JSON.stringify(input) });
}

export function updateDrawingLibraryComponent(
  id: string,
  input: Partial<DrawingLibraryComponentInput>,
): Promise<DrawingLibraryComponent> {
  return request(`/drawing-library/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deleteDrawingLibraryComponent(id: string): Promise<void> {
  return request(`/drawing-library/${id}`, { method: 'DELETE' });
}

/**
 * Tenant bazinda pano sablonu (bkz. docs/VARSAYIMLAR.md V52, Faz D3) - `layout` render
 * motorunun (Faz D4) yorumlayacagi serbest JSON, bu turda sadece ham metin olarak
 * duzenlenebiliyor (bant/yerlesim editoru henuz yok).
 */
export type DrawingTemplateType = 'AG_BACKPLATE' | 'OG_CELL';

export interface DrawingPanelTemplate {
  id: string;
  name: string;
  type: DrawingTemplateType;
  widthMm: string;
  heightMm: string;
  layout: Record<string, unknown>;
  isBuiltIn: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DrawingPanelTemplateInput {
  name: string;
  type?: DrawingTemplateType;
  widthMm: number;
  heightMm: number;
  layout: Record<string, unknown>;
}

export function listDrawingPanelTemplates(): Promise<DrawingPanelTemplate[]> {
  return request('/drawing-templates');
}

export function createDrawingPanelTemplate(
  input: DrawingPanelTemplateInput,
): Promise<DrawingPanelTemplate> {
  return request('/drawing-templates', { method: 'POST', body: JSON.stringify(input) });
}

export function updateDrawingPanelTemplate(
  id: string,
  input: Partial<DrawingPanelTemplateInput>,
): Promise<DrawingPanelTemplate> {
  return request(`/drawing-templates/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deleteDrawingPanelTemplate(id: string): Promise<void> {
  return request(`/drawing-templates/${id}`, { method: 'DELETE' });
}

/**
 * Faz D4 render motoru (bkz. docs/VARSAYIMLAR.md V52/V53) - Drawing.model JSON'unun
 * frontend karsiligi. Hicbir zaman DB'ye yazilmaz, sadece salt-okunur onizleme icin.
 */
export type DrawingViewKey = 'internal' | 'coverPlate' | 'external';

export interface DrawingElementInstance {
  id: string;
  libraryComponentKey: string;
  label: string;
  category: string;
  bandKey: string;
  x: number;
  y: number;
  widthMm: number;
  heightMm: number;
  rotationDeg: number;
  /** Etiketin kutudan bagimsiz konum/boyutu - hepsi opsiyonel, yoksa editor/export
   * kutunun merkezine otomatik puntoyla yerlestirir (bkz. backend engine/types.ts
   * ayni alanlar). labelX/labelY etiketin MERKEZ noktasidir. */
  labelX?: number;
  labelY?: number;
  labelWidthMm?: number;
  labelFontSizeMm?: number;
}

export interface DrawingBusbarInstance {
  id: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  thicknessMm: number;
  phaseCount: number;
}

export interface DrawingModel {
  plateWidthMm: number;
  plateHeightMm: number;
  views: Record<DrawingViewKey, { elements: DrawingElementInstance[] }>;
  busbars: DrawingBusbarInstance[];
}

export interface DrawingPreviewItemInput {
  libraryComponentKey: string;
  label: string;
  category: string;
  widthMm: number;
  heightMm: number;
  bandKey: string;
  quantity: number;
  hiddenInCoverPlate?: boolean;
}

export interface DrawingPreviewBusbarInput {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  thicknessMm: number;
  phaseCount?: number;
}

export interface DrawingPreviewRequest {
  templateId: string;
  items: DrawingPreviewItemInput[];
  busbars: DrawingPreviewBusbarInput[];
}

export interface DrawingPreviewResponse {
  model: DrawingModel;
  svg: Record<DrawingViewKey, string>;
}

export function previewDrawing(input: DrawingPreviewRequest): Promise<DrawingPreviewResponse> {
  return request('/drawings/preview', { method: 'POST', body: JSON.stringify(input) });
}

export type DrawingStatus = 'DRAFT' | 'FINALIZED';

/**
 * Faz D5: persist edilen bir cizim kaydi (bkz. docs/VARSAYIMLAR.md V52/V53). `model`
 * editorun (Fabric.js) tek dogruluk kaynagidir - canvas sadece bir view.
 */
export interface Drawing {
  id: string;
  quoteId: string;
  templateId: string | null;
  panelGroupLabel: string | null;
  name: string;
  status: DrawingStatus;
  model: DrawingModel;
  exportedAt: string | null;
  exportFileKey: string | null;
  /** Faz D7: urun gorseli/avatar ile ayni desen - `/files` proxy'sine hazir, indirilebilir URL. */
  exportFileUrl: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDrawingInput {
  quoteId: string;
  templateId: string;
  name: string;
  panelGroupLabel?: string;
  items: DrawingPreviewItemInput[];
  busbars: DrawingPreviewBusbarInput[];
}

export interface UpdateDrawingInput {
  name?: string;
  status?: DrawingStatus;
  model?: DrawingModel;
}

export function listDrawings(params: { quoteId?: string } = {}): Promise<Drawing[]> {
  const query = new URLSearchParams();
  if (params.quoteId) query.set('quoteId', params.quoteId);
  const qs = query.toString();
  return request(`/drawings${qs ? `?${qs}` : ''}`);
}

export function getDrawing(id: string): Promise<Drawing> {
  return request(`/drawings/${id}`);
}

export function createDrawing(input: CreateDrawingInput): Promise<Drawing> {
  return request('/drawings', { method: 'POST', body: JSON.stringify(input) });
}

export function updateDrawing(id: string, input: UpdateDrawingInput): Promise<Drawing> {
  return request(`/drawings/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deleteDrawing(id: string): Promise<void> {
  return request(`/drawings/${id}`, { method: 'DELETE' });
}

// --- Dışa Aktarma (Faz D7, bkz. docs/VARSAYIMLAR.md V55) -----------------------------

/** Tek bir görünümün SVG'si - saf/determinist, hiç saklanmaz, her çağrıda anlık üretilir. */
export function exportDrawingSvg(id: string, view: DrawingViewKey): Promise<Blob> {
  return requestBlob(`/drawings/${id}/export/svg?view=${view}`, 'GET');
}

/** 3 görünümü de içeren birleşik PDF - R2'ye yüklenir, dönen Drawing.exportFileUrl ile indirilir. */
export function exportDrawingPdf(id: string): Promise<Drawing> {
  return request(`/drawings/${id}/export/pdf`, { method: 'POST' });
}

/** Faz D8: 3 görünümü de ayrı katmanlarda (layer) içeren tek bir DXF - SVG gibi saf/
 * determinist, hiç saklanmaz, her çağrıda anlık üretilir. */
export function exportDrawingDxf(id: string): Promise<Blob> {
  return requestBlob(`/drawings/${id}/export/dxf`, 'GET');
}

// --- PDF'den Otomatik Cizim (Faz D6, bkz. docs/VARSAYIMLAR.md V52) --------------------

/**
 * AI'nin uretebilecegi tek sema - kasitli olarak x/y/geometri alani YOK (bkz.
 * docs/VARSAYIMLAR.md V52 "AI asla koordinat uretmez" kurali).
 */
export interface DrawingImportSuggestedLine {
  rawLine: string;
  panelGroupLabel: string;
  productId: string | null;
  productName: string | null;
  quantity: number;
  confidence: number;
  needsReview: boolean;
}

export interface DrawingImportPreviewResponse {
  lines: DrawingImportSuggestedLine[];
}

export function previewDrawingImportFromPdf(
  quoteId: string,
  file: File,
): Promise<DrawingImportPreviewResponse> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('quoteId', quoteId);
  return request('/drawing-imports/preview', { method: 'POST', body: formData });
}

export interface DrawingImportCommitGroupInput {
  panelGroupLabel: string;
  name: string;
  items: { productId: string; quantity: number }[];
}

export interface DrawingImportCommitInput {
  quoteId: string;
  templateId: string;
  groups: DrawingImportCommitGroupInput[];
}

export function commitDrawingImport(input: DrawingImportCommitInput): Promise<Drawing[]> {
  return request('/drawing-imports/commit', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export interface ProductList {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProductListWithCount extends ProductList {
  productCount: number;
}

export interface ProductListInput {
  name: string;
}

export function listProductLists(
  params: { page?: number; pageSize?: number; q?: string } = {},
): Promise<PagedResult<ProductListWithCount>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.q) query.set('q', params.q);
  const qs = query.toString();
  return request(`/product-lists${qs ? `?${qs}` : ''}`);
}

export function getProductList(id: string): Promise<ProductList> {
  return request(`/product-lists/${id}`);
}

export function createProductList(input: ProductListInput): Promise<ProductList> {
  return request('/product-lists', { method: 'POST', body: JSON.stringify(input) });
}

export function updateProductList(
  id: string,
  input: Partial<ProductListInput>,
): Promise<ProductList> {
  return request(`/product-lists/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deleteProductList(id: string): Promise<void> {
  return request(`/product-lists/${id}`, { method: 'DELETE' });
}

/**
 * "Teknik Ozellikler / Pano Cizim Bilgileri" - urunun pano cizim motorunda (bkz.
 * docs/VARSAYIMLAR.md V52) kullanilabilmesi icin gereken opsiyonel geometrik alanlar.
 * Hicbir alan zorunlu degil.
 */
export interface ProductDrawingSpec {
  id: string;
  productId: string;
  widthMm: string | null;
  heightMm: string | null;
  depthMm: string | null;
  libraryComponentKey: string | null;
  bandOrder: number | null;
  bandKey: string | null;
}

export interface ProductDrawingSpecInput {
  widthMm?: number | null;
  heightMm?: number | null;
  depthMm?: number | null;
  libraryComponentKey?: string | null;
  bandOrder?: number | null;
  bandKey?: string | null;
}

export interface Product {
  id: string;
  productListId: string;
  productList: { id: string; name: string };
  name: string;
  sku: string | null;
  unit: string;
  minStockLevel: number | null;
  maxDiscountPct: string | null;
  price: string | null;
  currency: string;
  attributes: Record<string, string> | null;
  description: string | null;
  category: string | null;
  brand: string | null;
  /** Hareketli agirlikli ortalama maliyet (WAC) - bkz. docs/PLAN_STOK_MALIYET.md.
   * Statik costPrice'in yerini aldi, stok girisi (increaseStockItem) uzerinden hesaplanir,
   * urun formundan elle girilemez. */
  avgCost: string | null;
  drawingSpec: ProductDrawingSpec | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

/** /products listesinde (GET /products) donen ek alan - /envanter?tab=stock'taki ayni
 * StockItem 1:1 iliskisinin urun listesine yansitilmis hali (bkz. CLAUDE.md, kullanici
 * talebi: stok durumu products sayfasinda da gorunsun/renklendirilsin). Sadece liste
 * ucunda var, create/update/getById cevaplarinda yok - Product tipi bu yuzden ayrildi. */
export interface ProductWithStock extends Product {
  stockQuantity: string;
}

export interface ProductInput {
  productListId: string;
  name: string;
  sku?: string;
  unit?: string;
  minStockLevel?: number;
  maxDiscountPct?: number | null;
  price?: number | null;
  currency?: string;
  description?: string | null;
  category?: string | null;
  brand?: string | null;
  drawingSpec?: ProductDrawingSpecInput;
}

export function listProducts(
  params: {
    page?: number;
    pageSize?: number;
    q?: string;
    productListId?: string;
    brand?: string;
    category?: string;
    attr?: Record<string, string>;
    includeDeleted?: boolean;
    sort?: string;
    drawable?: boolean;
  } = {},
): Promise<PagedResult<ProductWithStock>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.q) query.set('q', params.q);
  if (params.productListId) query.set('productListId', params.productListId);
  if (params.brand) query.set('brand', params.brand);
  if (params.category) query.set('category', params.category);
  if (params.attr) {
    for (const [key, value] of Object.entries(params.attr)) {
      if (value) query.set(`attr[${key}]`, value);
    }
  }
  if (params.includeDeleted) query.set('includeDeleted', 'true');
  if (params.sort) query.set('sort', params.sort);
  if (params.drawable) query.set('drawable', 'true');
  const qs = query.toString();
  return request(`/products${qs ? `?${qs}` : ''}`);
}

export function getProductAttributeKeys(): Promise<string[]> {
  return request('/products/attribute-keys');
}

export function getProduct(id: string): Promise<Product> {
  return request(`/products/${id}`);
}

export function createProduct(input: ProductInput): Promise<Product> {
  return request('/products', { method: 'POST', body: JSON.stringify(input) });
}

export function updateProduct(id: string, input: Partial<ProductInput>): Promise<Product> {
  return request(`/products/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deleteProduct(id: string): Promise<void> {
  return request(`/products/${id}`, { method: 'DELETE' });
}

export interface ProductPriceMovement {
  id: string;
  productId: string;
  productName: string;
  userName: string;
  userEmail: string;
  previousPrice: number | null;
  previousCurrency: string | null;
  price: number | null;
  currency: string;
  createdAt: string;
}

export function listProductPriceHistory(
  params: { productId?: string; userId?: string } = {},
): Promise<ProductPriceMovement[]> {
  const query = new URLSearchParams();
  if (params.productId) query.set('productId', params.productId);
  if (params.userId) query.set('userId', params.userId);
  const qs = query.toString();
  return request(`/products/price-history${qs ? `?${qs}` : ''}`);
}

export function bulkMoveProducts(
  productIds: string[],
  targetProductListId: string,
): Promise<{ movedCount: number }> {
  return request('/products/bulk-move', {
    method: 'PATCH',
    body: JSON.stringify({ productIds, targetProductListId }),
  });
}

export function bulkDeleteProducts(productIds: string[]): Promise<{ deletedCount: number }> {
  return request('/products/bulk-delete', {
    method: 'POST',
    body: JSON.stringify({ productIds }),
  });
}

export type QuoteStatus =
  | 'DRAFT'
  /** Ad-hoc: teklif musteriye gonderildi (bkz. CLAUDE.md) - durum dropdown'undan elle
   * setlenir, APPROVED/REJECTED'in aksine duzenlenebilir/revize edilebilir kalir. */
  | 'SENT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'REVIZE'
  /** Ad-hoc /teklifler Excel ice aktarma - import'tan gelen tekliflerin baslangic
   * durumu (bkz. docs/VARSAYIMLAR.md). Normal /teklifler/yeni akisi hic uretmez. */
  | 'UNSPECIFIED';

/** Ad-hoc /teklifler Excel ice aktarma (bkz. docs/VARSAYIMLAR.md). ITEMIZED = normal
 * /teklifler/yeni formuyla olusturulan tekliflerin tamami. MANUAL_TOTAL = sadece
 * quote-imports modulunun yazdigi, kalem detayi tasimayan tekliflerde kullanilir. */
export type QuoteItemsEntryMode = 'ITEMIZED' | 'MANUAL_TOTAL';

export interface QuoteItem {
  id: string;
  quoteId: string;
  productId: string;
  product: Product;
  quantity: string;
  unitPrice: string;
  currency: string;
  discountPct: string;
  discountNote: string | null;
  vatPct: string;
  /** Maliyet sekmesi icin donmus (snapshot) WAC maliyeti - satir olusturulurken/
   * guncellenirken Product.avgCost'tan kopyalanir, urunun guncel avgCost'u sonradan
   * degisse bile bu teklifteki kar/maliyet hesabini degistirmez. Eski (migration
   * oncesi) kayitlarda en yakin tahmin olarak backfill edilmistir. */
  costPriceAtSale: string | null;
  /** unitPrice/currency ile ayni snapshot semantigi: olusturulurken/guncellenirken
   * Product.brand'den kopyalanir, ama bu teklif icin manuel ezilebilir (ayni urun
   * bir teklifte baska bir marka adiyla gorunsun diye) - bkz. backend resolveItems. */
  brand: string | null;
  /** Satir birimi (Product.unit'ten kopyalanir, manuel ezilebilir); eski kayitlarda null. */
  unit: string | null;
  /** Ad-hoc kismi sevkiyat takibi (bkz. docs/VARSAYIMLAR.md) - sadece bu teklif bir
   * satis siparisine donustuyse anlamlidir, SalesOrderDetailPage okur. */
  deliveredQuantity: string;
  /** Ad-hoc (bkz. docs/VARSAYIMLAR.md) - kalem siparis icinde kalir ama
   * "musteriye gonderilmeyecek" olarak isaretlenir, deliveredQuantity'den
   * bagimsizdir, geri alinabilir. */
  isCancelled: boolean;
  /** Ad-hoc "Ürünleri Gruplayarak Ekle" (bkz. Quote.groupItemsByProduct) - bu
   * satirin ait oldugu grubun serbest metin adi, bkz. QuoteItem.groupName doc
   * comment'i (backend). */
  groupName: string | null;
}

/** quoteCurrency disindaki her item para biriminin quoteCurrency'ye cevrim kuru
 * snapshot'i - `rates[X]` = "1 X = ? quoteCurrency" (bkz. Quote.exchangeRates). */
export interface QuoteExchangeRates {
  asOf?: string;
  rates: Record<string, number>;
}

/** Ad-hoc revizyon takibi (bkz. Quote.revisionSnapshot doc comment'i, backend'de). */
export interface QuoteRevisionSnapshot {
  items: {
    productName: string;
    quantity: number;
    unitPrice: number;
    currency: string;
    discountPct: number;
    vatPct: number;
  }[];
  quoteCurrency: string;
  exchangeRates: QuoteExchangeRates | null;
}

/** Quote.ibanAccounts icindeki her elemanin sekli - bkz. IbanOption/IbanOptionGroup. */
export interface IbanAccountSnapshot {
  bankName: string;
  accountHolderName: string;
  accountNumber: string | null;
  iban: string;
  currency: string;
  /** Teklif PDF'inde ayni gruba ait ardisik kayitlarin basina grubun logosunu
   * (varsa) bir kere basmak icin - bkz. quote-detail-page.tsx bank table. */
  groupId: string | null;
  groupLogoUrl: string | null;
}

export interface Quote {
  id: string;
  quoteNumber: string;
  accountId: string;
  account: Account;
  contactId: string | null;
  contact: Contact | null;
  quoteCurrency: string;
  exchangeRates: QuoteExchangeRates | null;
  /** Bir proje birden fazla teklifle iliskilendirilebilir, ama bir teklif en fazla
   * bir projeye bagli olur (FK burada) - bkz. Project.quotes. */
  projectId: string | null;
  /** Ad-hoc: markali PDF sablonu (bkz. docs/VARSAYIMLAR.md V41). null = sade export. */
  templateId: string | null;
  template: { id: string; name: string } | null;
  project: { id: string; projectNumber: string; name: string } | null;
  status: QuoteStatus;
  quoteDate: string;
  leadTime: string | null;
  validityPeriod: string | null;
  paymentMethod: string | null;
  title: string | null;
  paymentTerms: string | null;
  salesTerms: string | null;
  deliveryTerms: string | null;
  generalTerms: string | null;
  /** Secilen hesap (veya secilen grubun tum hesaplari) olusturma/guncelleme
   * aninda buraya kopyalanir - FK degil, snapshot (bkz. IbanOption doc
   * comment'i). Grup secildiyse N elemanli, tekil hesap secildiyse 1 elemanli. */
  ibanAccounts: IbanAccountSnapshot[] | null;
  approvedAt: string | null;
  approvedById: string | null;
  /** Teklifin "gonderen"i (PDF'te gosterilen temsilci) - createdById'den bagimsiz,
   * bkz. docs/VARSAYIMLAR.md. */
  senderId: string | null;
  createdById: string;
  createdByName: string | null;
  itemsEntryMode: QuoteItemsEntryMode;
  manualSubtotal: string | null;
  manualVatAmount: string | null;
  manualCurrency: string | null;
  /** "Ürünleri Gruplayarak Ekle" checkbox'ı (/teklifler/yeni) - true ise kalemler
   * `QuoteItem.groupName`e gore gruplanir (bkz. quote-detail-page.tsx grouped render,
   * QuotePdfService). */
  groupItemsByProduct: boolean;
  /** "Gruba fiyat ataması yap" - true ise grup fiyatı elle girilen groupPrices'tan
   * gelir (KDV dahil, quoteCurrency cinsinden), kalem toplamından değil. */
  groupPricingEnabled?: boolean;
  groupPrices?: Record<string, number> | null;
  /** { [groupName]: KDV oranı (%) } - bkz. Quote.groupVatRates. */
  groupVatRates?: Record<string, number> | null;
  /** Ad-hoc /teklifler Excel ice aktarma - Product.attributes ile ayni "bilinen alana
   * eslenmeyen ama kaybedilmek istenmeyen kolon" catch-all deseni. quote-imports
   * disinda hic yazilmaz. */
  attributes: Record<string, string> | null;
  /** "Teklife dök" - E-Tablodan gelen donmus kalem tablosu (bkz. QuoteSpreadsheet).
   * Sadece detay yanitinda dolu; liste yanitinda daima null gelir. */
  itemsSpreadsheet?: QuoteSpreadsheet | null;
  /** Musteri Excel sablonu (V92) - doluysa teklif .xlsx olarak indirilebilir. */
  excelTemplateId?: string | null;
  items: QuoteItem[];
  opportunity: Opportunity | null;
  /** Ad-hoc revizyon takibi - sadece EN SON revizyonu tutar, PDF export'ta gosterilmez. */
  revisionNote: string | null;
  revisionSnapshot: QuoteRevisionSnapshot | null;
  revisionCount: number;
  lastRevisedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** [row, col, value] - sadece dolu hucreler. */
export type QuoteSpreadsheetCell = [number, number, string];

/** Quote.itemsSpreadsheet - E-Tablonun secilen sayfasinin gizli sutunlari cikarilmis
 * kopyasi; teklifin kalem tablosu (detay + PDF) budur. Backend'deki
 * QuoteSpreadsheetSchema ile ayni sekil. */
export interface QuoteSpreadsheet {
  sourceSpreadsheetId?: string;
  sourceName: string;
  sheetName: string;
  rowCount: number;
  colCount: number;
  /** Uzunlugu colCount - px. */
  colWidths: number[];
  /** Teklif ekraninda gizlenen sutunlar (0-based) - veride durur, detay/PDF'te
   * gosterilmez. E-tabloda gizli olanlar ise kopyaya hic alinmaz. */
  hiddenCols?: number[];
  cells: QuoteSpreadsheetCell[];
}

/** Excel tablolu teklifin tablo + sistem ici (liste/istatistik) tutari. */
export interface QuoteSpreadsheetInput {
  spreadsheet: QuoteSpreadsheet;
  totals: { manualSubtotal: number; manualVatAmount: number; manualCurrency: string };
  /** Musteri Excel sablonu (V92) - tablo sablonun kalem sutunlariyla uretildiyse. */
  excelTemplateId?: string | null;
}

export interface QuoteItemInput {
  productId: string;
  quantity: number;
  unitPrice?: number;
  /** Verilmezse Product.currency'den alinir, verilirse manuel ezme sayilir -
   * unitPrice ile ayni desen (ayni urun bir teklifte USD, baska bir teklifte
   * TRY olarak girilebilsin diye). */
  currency?: string;
  discountPct?: number;
  vatPct?: number;
  /** Verilmezse Product.brand'den alinir, verilirse (bos string dahil) manuel
   * ezme sayilir - currency ile ayni desen. */
  brand?: string;
  /** Verilmezse Product.unit'ten alinir, verilirse manuel ezme sayilir. */
  unit?: string;
  /** Ad-hoc "Ürünleri Gruplayarak Ekle" - bu satirin ait oldugu grubun serbest
   * metin adi (bkz. Quote.groupItemsByProduct). */
  groupName?: string;
}

export interface CreateQuoteInput {
  accountId: string;
  contactId?: string;
  /** spreadsheetInput verilirse bos gonderilir. */
  items: QuoteItemInput[];
  /** Eksik taslak ("Taslak Olarak Kaydet") - en az bir satir sarti aranmaz. */
  isDraft?: boolean;
  spreadsheetInput?: QuoteSpreadsheetInput;
  opportunity?: { name: string; stage?: OpportunityStage; estimatedValue?: number };
  quoteDate: string;
  leadTime?: string;
  validityPeriod?: string;
  paymentMethod?: string;
  title?: string;
  paymentTerms?: string;
  salesTerms?: string;
  deliveryTerms?: string;
  generalTerms?: string;
  /** ibanOptionGroupIds ile birlikte verilebilir, ikisindeki TUM hesaplar
   * birlestirilir. */
  ibanOptionIds?: string[];
  /** Secilen her gruptaki TUM hesaplar teklife snapshot'lanir. ibanOptionIds
   * ile birlikte verilebilir. */
  ibanOptionGroupIds?: string[];
  quoteCurrency: string;
  exchangeRates?: QuoteExchangeRates;
  /** Verilmezse tenant'in varsayilan sablonu otomatik atanir (varsa). */
  templateId?: string | null;
  /** Teklifin "gonderen"i - varsayilan olarak isteği yapan kullanici onceden
   * secili gelir, ama degistirilebilir (createdById'den bagimsiz). */
  senderId: string;
  /** "Ürünleri Gruplayarak Ekle" checkbox'ı - bkz. Quote.groupItemsByProduct. */
  groupItemsByProduct?: boolean;
  /** "Gruba fiyat ataması yap" - bkz. Quote.groupPricingEnabled. */
  groupPricingEnabled?: boolean;
  groupPrices?: Record<string, number> | null;
  /** { [groupName]: KDV oranı (%) } - bkz. Quote.groupVatRates. */
  groupVatRates?: Record<string, number> | null;
}

export interface UpdateQuoteInput {
  items?: QuoteItemInput[];
  /** Sadece Excel tablolu tekliflerde - tablo + sistem tutari birlikte degisir. */
  spreadsheetInput?: QuoteSpreadsheetInput;
  status?: QuoteStatus;
  /** status 'APPROVED' ise zorunlu - hangi depodan otomatik dusulecegi (bkz.
   * docs/PLAN_STOK_MALIYET.md Faz 4). */
  warehouseId?: string;
  /** Teklif REVIZE durumundayken `items` ile birlikte gonderilirse zorunludur. */
  revisionNote?: string;
  contactId?: string | null;
  quoteDate?: string;
  leadTime?: string | null;
  validityPeriod?: string | null;
  paymentMethod?: string | null;
  title?: string | null;
  paymentTerms?: string | null;
  salesTerms?: string | null;
  deliveryTerms?: string | null;
  generalTerms?: string | null;
  /** Hic verilmezse mevcut IBAN snapshot'i korunur; verilirse (bos array dahil)
   * ibanOptionGroupIds ile birlikte snapshot yeniden hesaplanir. */
  ibanOptionIds?: string[];
  /** Hic verilmezse mevcut IBAN snapshot'i korunur; verilirse (bos array dahil)
   * ibanOptionIds ile birlikte snapshot yeniden hesaplanir - secilen her
   * gruptaki TUM hesaplar dahil edilir. */
  ibanOptionGroupIds?: string[];
  quoteCurrency?: string;
  exchangeRates?: QuoteExchangeRates;
  templateId?: string | null;
  senderId?: string;
  /** "Ürünleri Gruplayarak Ekle" checkbox'ı - bkz. Quote.groupItemsByProduct. */
  groupItemsByProduct?: boolean;
  /** "Gruba fiyat ataması yap" - bkz. Quote.groupPricingEnabled. */
  groupPricingEnabled?: boolean;
  groupPrices?: Record<string, number> | null;
  /** { [groupName]: KDV oranı (%) } - bkz. Quote.groupVatRates. */
  groupVatRates?: Record<string, number> | null;
  /** status 'REJECTED' ise zorunlu - kullanicinin sectigi red sebebi (bkz.
   * crm_quote_rejection_reason_options). */
  rejectionReason?: string;
  /** Opsiyonel ek aciklama - hangi sebep secilirse secilsin girilebilir. */
  rejectionNote?: string;
}

export function listQuotes(
  params: {
    page?: number;
    pageSize?: number;
    accountId?: string;
    status?: QuoteStatus;
    createdById?: string;
    q?: string;
    from?: string;
    to?: string;
    sort?: string;
  } = {},
): Promise<PagedResult<Quote>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.accountId) query.set('accountId', params.accountId);
  if (params.status) query.set('status', params.status);
  if (params.createdById) query.set('createdById', params.createdById);
  if (params.q) query.set('q', params.q);
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  if (params.sort) query.set('sort', params.sort);
  const qs = query.toString();
  return request(`/quotes${qs ? `?${qs}` : ''}`);
}

export function getQuote(id: string): Promise<Quote> {
  return request(`/quotes/${id}`);
}

export function createQuote(input: CreateQuoteInput): Promise<Quote> {
  return request('/quotes', { method: 'POST', body: JSON.stringify(input) });
}

export function updateQuote(id: string, input: UpdateQuoteInput): Promise<Quote> {
  return request(`/quotes/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deleteQuote(id: string): Promise<void> {
  return request(`/quotes/${id}`, { method: 'DELETE' });
}

export function approveQuote(id: string, warehouseId: string): Promise<Quote> {
  return request(`/quotes/${id}/approve`, {
    method: 'POST',
    body: JSON.stringify({ warehouseId }),
  });
}

/** Kilitli (Onaylandi/Reddedildi) bir teklifin durumunu degistirir - APPROVE izni
 * ve gerekce zorunlu. Onaydan cikarken backend stogu iade eder, satis siparisini
 * iptal eder (bkz. bi-backend QuotesService.reopen). */
export interface ReopenQuoteInput {
  status: QuoteStatus;
  note: string;
  warehouseId?: string;
  rejectionReason?: string;
}

export function reopenQuote(id: string, input: ReopenQuoteInput): Promise<Quote> {
  return request(`/quotes/${id}/reopen`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export interface FxRatesResult {
  base: string;
  asOf: string;
  /** Her key icin: 1 <key> = <deger> <base>. */
  rates: Record<string, number>;
}

/** Teklif para birimi secimi icin guncel kur (otomatik on-doldurma, kullanici elle
 * duzenleyebilir - bkz. Quote.exchangeRates). targets bossa istek atilmaz. */
export function getQuoteFxRates(base: string, targets: string[]): Promise<FxRatesResult> {
  return request(`/quotes/fx-rates?base=${base}&targets=${targets.join(',')}`);
}

/** Satir bazli para birimi override'inda (quote-form-page.tsx)
 * birim fiyati otomatik yeni kura cevirmek icin - getQuoteFxRates'in sonucundan
 * "1 from = ? to" kurunu okuyup amount'u cevirir. Kur bulunamazsa (ag hatasi,
 * desteklenmeyen para birimi vb.) null doner - caller alani degistirmeden birakir,
 * kullanici elle duzenler (FxService zaten "best effort" otomatik on-doldurma). */
export async function convertCurrencyAmount(
  amount: number,
  from: string,
  to: string,
): Promise<number | null> {
  if (from === to) return amount;
  try {
    const result = await getQuoteFxRates(to, [from]);
    const rate = result.rates[from];
    return rate ? amount * rate : null;
  } catch {
    return null;
  }
}

/** /teklifler/yeni'deki firma bazli uyari icin ("Bu firma daha once N kere revize
 * istedi") - bir firmanin tum tekliflerindeki revisionCount toplami. */
export function getQuoteRevisionSummary(accountId: string): Promise<{ count: number }> {
  return request(`/quotes/revision-summary?accountId=${accountId}`);
}

export interface QuoteRejectionReasonSummaryRow {
  reason: string | null;
  count: number;
}

export interface QuoteValueByStatusResult {
  displayCurrency: string;
  asOf: string;
  totals: { status: QuoteStatus; amount: number }[];
  missingRateCurrencies: string[];
}

/** /teklifler?tab=reports "Durum Bazlı Toplam Değer" pasta grafigi. */
export function getQuoteValueByStatus(
  params: { from?: string; to?: string; createdById?: string; displayCurrency?: string } = {},
): Promise<QuoteValueByStatusResult> {
  const query = new URLSearchParams();
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  if (params.createdById) query.set('createdById', params.createdById);
  if (params.displayCurrency) query.set('displayCurrency', params.displayCurrency);
  const qs = query.toString();
  return request(`/quotes/value-by-status${qs ? `?${qs}` : ''}`);
}

/** /teklifler?tab=reports "Reddedilme Sebepleri" pasta grafigi. */
export function getQuoteRejectionReasonsSummary(
  params: { from?: string; to?: string; createdById?: string } = {},
): Promise<QuoteRejectionReasonSummaryRow[]> {
  const query = new URLSearchParams();
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  if (params.createdById) query.set('createdById', params.createdById);
  const qs = query.toString();
  return request(`/quotes/rejection-reasons-summary${qs ? `?${qs}` : ''}`);
}

export interface RejectedQuoteReasonRow {
  id: string;
  quoteNumber: string;
  accountName: string;
  rejectedAt: string | null;
  reason: string | null;
  note: string | null;
}

/** /teklifler?tab=reports "Reddedilme Notları" collapsible tablosu - en yeni reddedilen ustte. */
export function getRejectedQuotesWithReasons(
  params: { from?: string; to?: string } = {},
): Promise<RejectedQuoteReasonRow[]> {
  const query = new URLSearchParams();
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  const qs = query.toString();
  return request(`/quotes/rejected-reasons-list${qs ? `?${qs}` : ''}`);
}

export interface ProjectResponsibleUser {
  id: string;
  name: string;
}

export interface ProjectAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string | null;
  createdAt: string;
}

export interface Project {
  id: string;
  projectNumber: string;
  accountId: string;
  /** Sadece liste ucunda (GET /projects) doner, detayda (GET /projects/:id) yok. */
  accountName?: string;
  name: string;
  estimatedBudget: string;
  actualCost: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  quotes: Quote[];
  responsibleUsers: ProjectResponsibleUser[];
  attachments: ProjectAttachment[];
}

export interface ProjectInput {
  accountId: string;
  name: string;
  estimatedBudget: number;
  actualCost?: number;
  /** Sadece guncellemede anlamli - projeyle iliskilendirilecek tekliflerin tam
   * listesi (replace semantigi), bkz. UpdateProjectDto. */
  quoteIds?: string[];
  /** "Bizden ilgili" - projeyle ilgilenen dahili kullanicilarin tam listesi
   * (replace semantigi), hem olusturma hem duzenlemede gonderilebilir. */
  responsibleUserIds?: string[];
}

export function listProjectAssignableUsers(): Promise<{ id: string; name: string }[]> {
  return request('/projects/assignable-users');
}

/** Form "Kaydet"e basilinca (proje olusturulduktan/guncellendikten hemen sonra)
 * cagrilir - dosya secildigi anda degil, boylece kullanici yanlis dosya secip
 * Kaydet'ten once vazgecebilir (bkz. project-form-page.tsx stagedFiles). */
export function addProjectAttachment(projectId: string, file: File): Promise<ProjectAttachment> {
  const formData = new FormData();
  formData.append('file', file);
  return request(`/projects/${projectId}/attachments`, {
    method: 'POST',
    body: formData,
  });
}

export function removeProjectAttachment(projectId: string, attachmentId: string): Promise<void> {
  return request(`/projects/${projectId}/attachments/${attachmentId}`, {
    method: 'DELETE',
  });
}

export function renameProjectAttachment(
  projectId: string,
  attachmentId: string,
  fileName: string,
): Promise<ProjectAttachment> {
  return request(`/projects/${projectId}/attachments/${attachmentId}`, {
    method: 'PATCH',
    body: JSON.stringify({ fileName }),
  });
}

export function listProjects(
  params: {
    page?: number;
    pageSize?: number;
    accountId?: string;
    q?: string;
  } = {},
): Promise<PagedResult<Project>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.accountId) query.set('accountId', params.accountId);
  if (params.q) query.set('q', params.q);
  const qs = query.toString();
  return request(`/projects${qs ? `?${qs}` : ''}`);
}

export function getProject(id: string): Promise<Project> {
  return request(`/projects/${id}`);
}

export function createProject(input: ProjectInput): Promise<Project> {
  return request('/projects', { method: 'POST', body: JSON.stringify(input) });
}

export function updateProject(id: string, input: Partial<ProjectInput>): Promise<Project> {
  return request(`/projects/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deleteProject(id: string): Promise<void> {
  return request(`/projects/${id}`, { method: 'DELETE' });
}

export function rejectQuote(id: string, reason: string, note?: string): Promise<Quote> {
  return request(`/quotes/${id}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reason, note }),
  });
}

/** /raporlar?tab=... ekraninin aktif sekmesinin PDF export'u. */
export function exportReportsPdf(tab: string): Promise<Blob> {
  return requestBlob(`/exports/reports/pdf?tab=${encodeURIComponent(tab)}`);
}

export interface QuoteAssignableUser {
  id: string;
  name: string;
  title: string | null;
  phone: string | null;
  email: string;
}

/** /teklifler/yeni ve /teklifler/duzenle/:id'deki "Gonderen" secicisi. */
export function listQuoteAssignableUsers(): Promise<QuoteAssignableUser[]> {
  return request('/quotes/assignable-users');
}

// Teklif PDF Sablonlari (ad-hoc, bkz. docs/VARSAYIMLAR.md V41)

export interface QuoteTemplate {
  id: string;
  name: string;
  isDefault: boolean;
  logoKey: string | null;
  coverImageKey: string | null;
  closingImageKey: string | null;
  logoUrl: string | null;
  coverImageUrl: string | null;
  closingImageUrl: string | null;
  companyDisplayName: string;
  companyTagline: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export interface QuoteTemplateInput {
  name: string;
  isDefault?: boolean;
  companyDisplayName: string;
  companyTagline?: string | null;
}

export function listQuoteTemplates(
  params: { page?: number; pageSize?: number; q?: string } = {},
): Promise<PagedResult<QuoteTemplate>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.q) query.set('q', params.q);
  const qs = query.toString();
  return request(`/quote-templates${qs ? `?${qs}` : ''}`);
}

/** Standart (sablonsuz) teklif PDF'inin duzenlenebilir renk temasi - backend
 * tenant-settings.constants.ts::StandardQuotePdfThemeSchema'nin kopyasi
 * (bkz. CLAUDE.md SS3, packages/shared yok). */
export interface StandardQuotePdfTheme {
  titleColor: string;
  headingColor: string;
  textColor: string;
  accentColor: string;
  tableHeaderBgColor: string;
  tableHeaderTextColor: string;
  rowOddBgColor: string;
  rowEvenBgColor: string;
  groupRowBgColor: string;
  headerBgColor: string;
  footerBgColor: string;
  footerTextColor: string;
  footerShowAddress: boolean;
  footerShowPhone: boolean;
  footerShowEmail: boolean;
  /** Sabit alt bilgi yuksekligi (mm), null = otomatik. */
  footerHeightMm: number | null;
  footerShowLogo: boolean;
  /** Alt bilgideki logonun yuksekligi (mm). */
  footerLogoHeightMm: number;
}

export function getStandardQuoteTemplateTheme(): Promise<StandardQuotePdfTheme> {
  return request('/quote-templates/standard');
}

export function updateStandardQuoteTemplateTheme(
  theme: StandardQuotePdfTheme,
): Promise<StandardQuotePdfTheme> {
  return request('/quote-templates/standard', { method: 'PATCH', body: JSON.stringify(theme) });
}

export function getQuoteTemplate(id: string): Promise<QuoteTemplate> {
  return request(`/quote-templates/${id}`);
}

export function createQuoteTemplate(input: QuoteTemplateInput): Promise<QuoteTemplate> {
  return request('/quote-templates', { method: 'POST', body: JSON.stringify(input) });
}

export function updateQuoteTemplate(
  id: string,
  input: Partial<QuoteTemplateInput>,
): Promise<QuoteTemplate> {
  return request(`/quote-templates/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deleteQuoteTemplate(id: string): Promise<void> {
  return request(`/quote-templates/${id}`, { method: 'DELETE' });
}

export function setDefaultQuoteTemplate(id: string): Promise<QuoteTemplate> {
  return request(`/quote-templates/${id}/set-default`, { method: 'POST' });
}

export type QuoteTemplateImageSlot = 'logo' | 'cover-image' | 'closing-image';

export function uploadQuoteTemplateImage(
  id: string,
  slot: QuoteTemplateImageSlot,
  file: File,
): Promise<QuoteTemplate> {
  const formData = new FormData();
  formData.append('file', file);
  return request(`/quote-templates/${id}/${slot}`, { method: 'POST', body: formData });
}

export function removeQuoteTemplateImage(
  id: string,
  slot: QuoteTemplateImageSlot,
): Promise<QuoteTemplate> {
  return request(`/quote-templates/${id}/${slot}`, { method: 'DELETE' });
}

/** Sablonlu ve sablonsuz PDF'in ikisinin de kullandigi, tenant-genel sirket
 * bilgisi (bkz. docs/VARSAYIMLAR.md). */
export interface QuotePrintCompanyData {
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
}

/** Quote.senderId -> User - teklifin "gonderen"i, PDF'te gosterilen temsilci. */
export interface QuotePrintSenderData {
  name: string;
  title: string | null;
  phone: string | null;
  email: string;
}

/** Markali yazdirma sayfasinin (quote-template-print-page.tsx) ve sablonsuz
 * yazdirma gorunumunun (quote-detail-page.tsx) tek seferlik veri ucu. */
export type QuotePrintData = Omit<Quote, 'template'> & {
  template: Pick<
    QuoteTemplate,
    | 'id'
    | 'name'
    | 'logoUrl'
    | 'coverImageUrl'
    | 'closingImageUrl'
    | 'companyDisplayName'
    | 'companyTagline'
  > | null;
  company: QuotePrintCompanyData;
  sender: QuotePrintSenderData | null;
  /** Standart (sablonsuz) PDF'in renk temasi - bkz. docs/VARSAYIMLAR.md V89. */
  standardTheme: StandardQuotePdfTheme;
};

export function getQuotePrintData(quoteId: string): Promise<QuotePrintData> {
  return request(`/quotes/${quoteId}/print-data`);
}

/** /teklifler/:id "Durum" sekmesi icin tek bir gecmis satiri (bkz. backend
 * QuoteStatusHistory doc comment'i). */
export interface QuoteStatusHistoryEntry {
  id: string;
  status: QuoteStatus;
  reason: string | null;
  note: string | null;
  createdAt: string;
  createdByName: string | null;
}

export function getQuoteStatusHistory(quoteId: string): Promise<QuoteStatusHistoryEntry[]> {
  return request(`/quotes/${quoteId}/status-history`);
}

/** /teklifler/:id "Stok Kontrolu" sekmesi - teklifteki her urun satiri + tenant'in
 * tum depolarindaki mevcut miktari (bkz. backend QuotesService.getStockCheck doc
 * comment'i). */
export interface QuoteStockCheckRow {
  productId: string;
  productName: string;
  productSku: string | null;
  unit: string;
  quoteQuantity: number;
  stockByWarehouseId: Record<string, number>;
  totalStock: number;
}

export interface QuoteStockCheckResult {
  warehouses: { id: string; name: string }[];
  items: QuoteStockCheckRow[];
}

export function getQuoteStockCheck(quoteId: string): Promise<QuoteStockCheckResult> {
  return request(`/quotes/${quoteId}/stock-check`);
}

export type PostSaleCaseStatus = 'BEKLEMEDE' | 'HATIRLATILDI' | 'GERI_BILDIRIM_ALINDI';

export type SurveyRecipientKind = 'CONTACT' | 'EMAIL';

export interface SurveyResponseView {
  id: string;
  questionId: string;
  answerText: string | null;
  answerOptionId: string | null;
  answerLikertValue: number | null;
  question: { text: string; type: SurveyQuestionType };
  answerOption: { label: string } | null;
}

export interface FeedbackSurvey {
  id: string;
  postSaleCaseId: string;
  surveyId: string;
  recipientKind: SurveyRecipientKind;
  contactId: string | null;
  recipientName: string;
  recipientEmail: string;
  sentAt: string;
  respondedAt: string | null;
  responseNote: string | null;
  responses: SurveyResponseView[];
}

export interface PostSaleFeedbackNote {
  id: string;
  postSaleCaseId: string;
  text: string;
  createdAt: string;
  updatedAt: string;
}

export interface PostSaleCase {
  id: string;
  salesOrderId: string;
  salesOrder: SalesOrder;
  /** Teklifsiz (manuel) SalesOrder'lardan acilan kayitlarda null - bkz. SalesOrder.quoteId. */
  quoteId: string | null;
  quote: Quote | null;
  accountId: string;
  account: Account;
  contactId: string | null;
  contact: Contact | null;
  reminderAt: string;
  reminderSentAt: string | null;
  feedbackReceivedAt: string | null;
  feedbackNote: string | null;
  feedbackNotes: PostSaleFeedbackNote[];
  feedbackSurvey: FeedbackSurvey | null;
  status: PostSaleCaseStatus;
  createdAt: string;
  updatedAt: string;
}

export function listPostSaleCases(
  params: {
    page?: number;
    pageSize?: number;
    accountId?: string;
    status?: PostSaleCaseStatus;
    q?: string;
    from?: string;
    to?: string;
  } = {},
): Promise<PagedResult<PostSaleCase>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.accountId) query.set('accountId', params.accountId);
  if (params.status) query.set('status', params.status);
  if (params.q) query.set('q', params.q);
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  const qs = query.toString();
  return request(`/post-sale-cases${qs ? `?${qs}` : ''}`);
}

export function getPostSaleCase(id: string): Promise<PostSaleCase> {
  return request(`/post-sale-cases/${id}`);
}

export interface SendPostSaleSurveyInput {
  surveyId: string;
  recipientKind: SurveyRecipientKind;
  contactId?: string;
  recipientName: string;
  recipientEmail: string;
  /** Varsayilan olarak sistemde kayitli sirket maili (Tenant.email) gelir, bu
   * gonderime ozel override edilebilir (kullanici talebi, 2026-10-20). */
  fromEmail?: string;
}

export function sendPostSaleSurvey(
  id: string,
  input: SendPostSaleSurveyInput,
): Promise<PostSaleCase> {
  return request(`/post-sale-cases/${id}/send-survey`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function markPostSaleFeedback(
  id: string,
  input: { responseNote?: string } = {},
): Promise<PostSaleCase> {
  return request(`/post-sale-cases/${id}/feedback`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function updatePostSaleFeedbackNote(
  id: string,
  noteId: string,
  input: { text: string },
): Promise<PostSaleCase> {
  return request(`/post-sale-cases/${id}/feedback-notes/${noteId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deletePostSaleFeedbackNote(id: string, noteId: string): Promise<PostSaleCase> {
  return request(`/post-sale-cases/${id}/feedback-notes/${noteId}`, { method: 'DELETE' });
}

// Anket sablonlari (Survey) - /satis-sonrasi?tab=surveys (2026-10-20 genislemesi)
export type SurveyQuestionType = 'MULTIPLE_CHOICE' | 'OPEN_ENDED' | 'LIKERT';

export interface SurveyQuestionOption {
  id: string;
  label: string;
  ordinal: number;
}

export interface SurveyQuestion {
  id: string;
  type: SurveyQuestionType;
  text: string;
  ordinal: number;
  required: boolean;
  options: SurveyQuestionOption[];
}

export interface Survey {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  questions: SurveyQuestion[];
}

export interface SurveyQuestionInput {
  type: SurveyQuestionType;
  text: string;
  required?: boolean;
  options?: { label: string }[];
}

export interface SurveyInput {
  name: string;
  description?: string;
  isActive?: boolean;
  questions: SurveyQuestionInput[];
}

export function listSurveys(
  params: { page?: number; pageSize?: number; q?: string } = {},
): Promise<PagedResult<Survey>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.q) query.set('q', params.q);
  const qs = query.toString();
  return request(`/surveys${qs ? `?${qs}` : ''}`);
}

export function listActiveSurveys(): Promise<Survey[]> {
  return request('/surveys/active');
}

export function getSurvey(id: string): Promise<Survey> {
  return request(`/surveys/${id}`);
}

export function createSurvey(input: SurveyInput): Promise<Survey> {
  return request('/surveys', { method: 'POST', body: JSON.stringify(input) });
}

export function updateSurvey(id: string, input: Partial<SurveyInput>): Promise<Survey> {
  return request(`/surveys/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deleteSurvey(id: string): Promise<void> {
  return request(`/surveys/${id}`, { method: 'DELETE' });
}

// Public anket yanitlama (Faz 4, kimlik dogrulamasiz - /anket/:token)
export interface PublicSurveyQuestion {
  id: string;
  type: SurveyQuestionType;
  text: string;
  required: boolean;
  options: { id: string; label: string }[];
}

export interface PublicSurveyView {
  surveyName: string;
  surveyDescription: string | null;
  alreadyResponded: boolean;
  tenantName: string;
  tenantLogoDataUrl: string | null;
  questions: PublicSurveyQuestion[];
}

export interface PublicSurveyAnswerInput {
  questionId: string;
  answerText?: string;
  answerOptionId?: string;
  answerLikertValue?: number;
}

export function getPublicSurvey(token: string): Promise<PublicSurveyView> {
  return request(`/public/surveys/${token}`);
}

export function submitPublicSurveyResponse(
  token: string,
  answers: PublicSurveyAnswerInput[],
): Promise<void> {
  return request(`/public/surveys/${token}/submit`, {
    method: 'POST',
    body: JSON.stringify({ answers }),
  });
}

// Merkezi paylasim linki (bkz. docs/VARSAYIMLAR.md V87). Kaynak tipi basina
// backend'de `/shares/<kaynak>/:id` ucu var; bugun sadece teklif PDF'i.
export type ShareResourceKind = 'quotes';
export type ShareExpiryDays = 7 | 30 | 90 | null;

export interface ShareLink {
  id: string;
  url: string;
  title: string;
  fileName: string;
  expiresAt: string | null;
  revokedAt: string | null;
  isActive: boolean;
  viewCount: number;
  lastViewedAt: string | null;
  createdAt: string;
  createdByName: string;
}

export function listShareLinks(kind: ShareResourceKind, resourceId: string): Promise<ShareLink[]> {
  return request(`/shares/${kind}/${resourceId}`);
}

export function createShareLink(
  kind: ShareResourceKind,
  resourceId: string,
  expiresInDays: ShareExpiryDays,
): Promise<ShareLink> {
  return request(`/shares/${kind}/${resourceId}`, {
    method: 'POST',
    body: JSON.stringify({ expiresInDays }),
  });
}

export function revokeShareLink(
  kind: ShareResourceKind,
  resourceId: string,
  shareId: string,
): Promise<ShareLink> {
  return request(`/shares/${kind}/${resourceId}/${shareId}`, { method: 'DELETE' });
}

// Public paylasim sayfasi (kimlik dogrulamasiz - /paylasim/:token)
export interface PublicShareView {
  title: string;
  fileName: string;
  tenantName: string;
  tenantLogoDataUrl: string | null;
  sharedByName: string;
  createdAt: string;
  expiresAt: string | null;
}

export function getPublicShare(token: string): Promise<PublicShareView> {
  return request(`/public/shares/${encodeURIComponent(token)}`);
}

export function publicShareFileUrl(token: string, download: boolean): string {
  const base = `${API_BASE_URL}/public/shares/${encodeURIComponent(token)}/file`;
  return download ? `${base}?download=1` : base;
}

// Siparis / Satin Alma (SP1-SP3) + Stok (ST1) - §2.3.11/§2.3.12

export type PurchaseOrderStatus =
  'DRAFT' | 'CONFIRMED' | 'PARTIALLY_RECEIVED' | 'FULLY_RECEIVED' | 'COMPLETED' | 'CANCELLED';
export type PurchaseOrderItemSource = 'QUOTE' | 'EXTRA';

export interface PurchaseOrderItem {
  id: string;
  purchaseOrderId: string;
  productId: string | null;
  description: string;
  quantity: string;
  source: PurchaseOrderItemSource;
  product: Product | null;
  /** Ad-hoc (2026-10-20, kullanici istegi, bkz. CLAUDE.md) - SalesOrderItem.
   * deliveredQuantity ile ayni amac, bu siparisin "bize teslim edilen" miktari. */
  receivedQuantity: string;
  /** Ad-hoc (2026-10-20, kullanici istegi, bkz. CLAUDE.md) - SalesOrderItem.
   * isCancelled ile ayni amac. */
  isCancelled: boolean;
  createdAt: string;
}

export interface PurchaseOrder {
  id: string;
  orderNumber: string;
  title: string | null;
  quoteId: string | null;
  /** Siparisin kendi projectId alani YOK - proje iliskisi her zaman quote.project
   * uzerinden okunur (bkz. Quote.project doc comment'i). quoteId opsiyonel oldugu
   * icin (ad-hoc, 2026-09-28: /siparisler/yeni'den teklifsiz siparis) quote da
   * null olabilir. */
  quote: (Quote & { project: Project | null }) | null;
  status: PurchaseOrderStatus;
  createdById: string;
  items: PurchaseOrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseOrderItemInput {
  id?: string;
  productId?: string;
  description: string;
  quantity: number;
  source: PurchaseOrderItemSource;
}

export interface UpdatePurchaseOrderInput {
  items?: PurchaseOrderItemInput[];
  status?: PurchaseOrderStatus;
  quoteId?: string | null;
  title?: string | null;
}

export interface CreatePurchaseOrderItemInput {
  productId?: string;
  description: string;
  quantity: number;
}

export interface CreatePurchaseOrderInput {
  quoteId?: string;
  title?: string;
  items: CreatePurchaseOrderItemInput[];
  /** Cift tiklama/tekrar denemede duplicate siparis acilmamasi icin - form her
   * acildiginda bir kez uretilir, bkz. purchase-order-create-page.tsx. */
  clientRequestId?: string;
}

export function listPurchaseOrders(
  params: {
    page?: number;
    pageSize?: number;
    quoteId?: string;
    projectId?: string;
    status?: PurchaseOrderStatus;
    createdById?: string;
    q?: string;
    from?: string;
    to?: string;
  } = {},
): Promise<PagedResult<PurchaseOrder>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.quoteId) query.set('quoteId', params.quoteId);
  if (params.projectId) query.set('projectId', params.projectId);
  if (params.status) query.set('status', params.status);
  if (params.createdById) query.set('createdById', params.createdById);
  if (params.q) query.set('q', params.q);
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  const qs = query.toString();
  return request(`/purchase-orders${qs ? `?${qs}` : ''}`);
}

export function getPurchaseOrder(id: string): Promise<PurchaseOrder> {
  return request(`/purchase-orders/${id}`);
}

export interface PurchaseOrderDraftItem {
  productId: string;
  productListId: string | null;
  productName: string;
  quantity: number;
}

export interface PurchaseOrderDraft {
  accountId: string;
  quoteId: string;
  quoteNumber: string;
  items: PurchaseOrderDraftItem[];
}

export function getPurchaseOrderDraftFromQuote(quoteId: string): Promise<PurchaseOrderDraft> {
  return request(`/quotes/${quoteId}/purchase-order-draft`);
}

export function createPurchaseOrder(input: CreatePurchaseOrderInput): Promise<PurchaseOrder> {
  return request('/purchase-orders', { method: 'POST', body: JSON.stringify(input) });
}

export function updatePurchaseOrder(
  id: string,
  input: UpdatePurchaseOrderInput,
): Promise<PurchaseOrder> {
  return request(`/purchase-orders/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deletePurchaseOrder(id: string): Promise<void> {
  return request(`/purchase-orders/${id}`, { method: 'DELETE' });
}

/** Ad-hoc (2026-10-20, kullanici istegi, bkz. CLAUDE.md) - kalemin
 * receivedQuantity'sini dogrudan verilen degere esitler. Hem kismi teslim alma
 * hem kismi geri alma AYNI bu uc uzerinden yapilir (bkz.
 * setSalesOrderItemDeliveredQuantity ile ayni desen). */
export function setPurchaseOrderItemReceivedQuantity(
  purchaseOrderId: string,
  itemId: string,
  receivedQuantity: number,
): Promise<PurchaseOrder> {
  return request(`/purchase-orders/${purchaseOrderId}/items/${itemId}/received-quantity`, {
    method: 'PATCH',
    body: JSON.stringify({ receivedQuantity }),
  });
}

/** Ad-hoc (2026-10-20, kullanici istegi, bkz. CLAUDE.md) - kalemi "tedarikciden
 * beklenmeyecek" olarak isaretler/isareti geri alir (bkz.
 * setSalesOrderItemCancelled ile ayni desen). */
export function setPurchaseOrderItemCancelled(
  purchaseOrderId: string,
  itemId: string,
  isCancelled: boolean,
): Promise<PurchaseOrder> {
  return request(`/purchase-orders/${purchaseOrderId}/items/${itemId}/cancelled`, {
    method: 'PATCH',
    body: JSON.stringify({ isCancelled }),
  });
}

// Ad-hoc: Satis Siparisi (kullanici istegi, bkz. CLAUDE.md) - Quote APPROVED olunca
// otomatik olusur, burada sadece okunur/durumu guncellenir (CREATE/DELETE yok).

export type SalesOrderStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'READY_FOR_SHIPMENT'
  | 'SHIPPED'
  | 'PARTIALLY_DELIVERED'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED';

/** Sadece quoteId null olan (teklifsiz, manuel) siparislerde dolar - teklifli
 * siparislerde kalemler quote.items'tan okunur (bkz. SalesOrder.items alani). */
export interface SalesOrderItem {
  id: string;
  salesOrderId: string;
  productId: string;
  product: Product;
  quantity: string;
  unitPrice: string;
  currency: string;
  discountPct: string;
  vatPct: string;
  brand: string | null;
  /** Ad-hoc kismi sevkiyat takibi (bkz. docs/VARSAYIMLAR.md) - QuoteItem.
   * deliveredQuantity ile ayni amac. */
  deliveredQuantity: string;
  /** Ad-hoc (bkz. docs/VARSAYIMLAR.md) - QuoteItem.isCancelled ile ayni amac. */
  isCancelled: boolean;
}

export interface SalesOrder {
  id: string;
  orderNumber: string;
  /** Teklifsiz (manuel) siparislerde null - bkz. items alani. */
  quoteId: string | null;
  accountId: string;
  account: Account;
  contactId: string | null;
  contact: Contact | null;
  /** quoteId doluysa kalemler quote.items'tan salt-okunur gosterilir, quoteId
   * null ise kalemler kendi `items`'inda tutulur (bkz. backend SalesOrder model
   * doc comment'i). */
  quote: Quote | null;
  items: SalesOrderItem[];
  status: SalesOrderStatus;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateSalesOrderInput {
  status: SalesOrderStatus;
}

export interface CreateSalesOrderItemInput {
  productId: string;
  quantity: number;
  unitPrice: number;
  currency?: string;
  discountPct?: number;
  vatPct?: number;
  brand?: string;
}

/** Iki ayri yol (bkz. backend SalesOrdersService.create() doc comment'i):
 * 1) quoteId: SalesOrder normalde Quote APPROVED olunca otomatik acilir - bu
 *    sadece bu otomasyondan ONCE onaylanmis eski teklifleri elle tamamlamak
 *    (backfill) icin.
 * 2) accountId + items: teklife bagli olmayan, dogrudan firma + urun/miktar/
 *    birim fiyat girilerek olusturulan manuel bir siparis. */
export type CreateSalesOrderInput =
  | { quoteId: string }
  | { accountId: string; contactId?: string; items: CreateSalesOrderItemInput[] };

export function createSalesOrder(input: CreateSalesOrderInput): Promise<SalesOrder> {
  return request('/sales-orders', { method: 'POST', body: JSON.stringify(input) });
}

export function listSalesOrders(
  params: {
    page?: number;
    pageSize?: number;
    accountId?: string;
    status?: SalesOrderStatus;
    createdById?: string;
    q?: string;
    from?: string;
    to?: string;
  } = {},
): Promise<PagedResult<SalesOrder>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.accountId) query.set('accountId', params.accountId);
  if (params.status) query.set('status', params.status);
  if (params.createdById) query.set('createdById', params.createdById);
  if (params.q) query.set('q', params.q);
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  const qs = query.toString();
  return request(`/sales-orders${qs ? `?${qs}` : ''}`);
}

export function getSalesOrder(id: string): Promise<SalesOrder> {
  return request(`/sales-orders/${id}`);
}

/** Ad-hoc (2026-10-20, kullanici istegi, bkz. CLAUDE.md): /siparisler?tab=salesOrders
 * sayfasindaki "Excel'e Aktar" butonu - o anda ekranda ACIK olan filtreyle (listSalesOrders
 * ile ayni alanlar, page/pageSize haric) eslesen TUM kayitlari, o anda GORUNUR olan
 * kolonlarla (ColumnVisibilityPicker'in sirasiyla) disa aktarir. */
export function exportSalesOrders(params: {
  accountId?: string;
  status?: SalesOrderStatus;
  createdById?: string;
  q?: string;
  from?: string;
  to?: string;
  columns: string[];
}): Promise<Blob> {
  const query = new URLSearchParams();
  if (params.accountId) query.set('accountId', params.accountId);
  if (params.status) query.set('status', params.status);
  if (params.createdById) query.set('createdById', params.createdById);
  if (params.q) query.set('q', params.q);
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  query.set('columns', params.columns.join(','));
  return requestBlob(`/sales-orders/export?${query.toString()}`, 'GET');
}

export function updateSalesOrderStatus(
  id: string,
  input: UpdateSalesOrderInput,
): Promise<SalesOrder> {
  return request(`/sales-orders/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

/** Ad-hoc (kullanici istegi) - kalemin deliveredQuantity'sini dogrudan verilen
 * degere esitler. Hem kismi sevkiyat ("10 adetten 5'i gonderildi") hem kismi
 * geri alma ("gonderilen 5'in 1'i geri alindi, 4 kaldi") AYNI bu uc uzerinden
 * yapilir - ayri "tam gonder"/"geri al" uclari yok. itemId, teklifli
 * siparislerde bir QuoteItem.id, teklifsiz siparislerde bir SalesOrderItem.id'dir
 * (bkz. SalesOrderDetailPage). */
export function setSalesOrderItemDeliveredQuantity(
  salesOrderId: string,
  itemId: string,
  deliveredQuantity: number,
): Promise<SalesOrder> {
  return request(`/sales-orders/${salesOrderId}/items/${itemId}/delivered-quantity`, {
    method: 'PATCH',
    body: JSON.stringify({ deliveredQuantity }),
  });
}

/** Ad-hoc (kullanici istegi) - kalemi "musteriye gonderilmeyecek" olarak
 * isaretler/isareti geri alir (bkz. SalesOrderDetailPage). */
export function setSalesOrderItemCancelled(
  salesOrderId: string,
  itemId: string,
  isCancelled: boolean,
): Promise<SalesOrder> {
  return request(`/sales-orders/${salesOrderId}/items/${itemId}/cancelled`, {
    method: 'PATCH',
    body: JSON.stringify({ isCancelled }),
  });
}

export interface StockItemWarehouseBreakdown {
  warehouseId: string;
  warehouseName: string;
  quantity: string;
}

export interface StockItem {
  id: string;
  productId: string;
  /** Depolar arasi toplam miktar. */
  quantity: string;
  product: {
    id: string;
    name: string;
    minStockLevel: number | null;
    /** Hareketli agirlikli ortalama maliyet (WAC) - bkz. docs/PLAN_STOK_MALIYET.md. */
    avgCost: string | null;
  };
  /** Satir genisletildiginde gosterilen depo bazli kirilim - sadece gercek StockItem
   * kaydi olan depoleri icerir. */
  warehouses: StockItemWarehouseBreakdown[];
  createdAt: string;
  updatedAt: string;
}

export type StockStatusFilter = 'low' | 'equal' | 'ok' | 'unknown';

export function listStockItems(
  params: {
    page?: number;
    pageSize?: number;
    q?: string;
    productListId?: string;
    brand?: string;
    category?: string;
    stockStatus?: StockStatusFilter;
    sort?: string;
  } = {},
): Promise<PagedResult<StockItem>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.q) query.set('q', params.q);
  if (params.productListId) query.set('productListId', params.productListId);
  if (params.brand) query.set('brand', params.brand);
  if (params.category) query.set('category', params.category);
  if (params.stockStatus) query.set('stockStatus', params.stockStatus);
  if (params.sort) query.set('sort', params.sort);
  const qs = query.toString();
  return request(`/stock-items${qs ? `?${qs}` : ''}`);
}

export function listLowStockItems(): Promise<StockItem[]> {
  return request('/stock-items/low-stock');
}

/** /depolar/:id detay sayfasi - bir depodaki urunler ve miktarlari. */
export interface WarehouseStockRow {
  productId: string;
  productName: string;
  sku: string | null;
  unit: string;
  quantity: number;
  minStockLevel: number | null;
}

export function listWarehouseStockItems(
  warehouseId: string,
  params: { page?: number; pageSize?: number; q?: string } = {},
): Promise<PagedResult<WarehouseStockRow>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.q) query.set('q', params.q);
  const qs = query.toString();
  return request(`/stock-items/by-warehouse/${warehouseId}${qs ? `?${qs}` : ''}`);
}

/** Stok girisi (alim/parti) - unitCost zorunlu, WAC (hareketli agirlikli ortalama
 * maliyet) hesabina katkisi var. Bkz. docs/PLAN_STOK_MALIYET.md Faz 2/3. */
export function increaseStockItem(
  productId: string,
  warehouseId: string,
  quantity: number,
  unitCost: number,
  note?: string,
): Promise<StockItem> {
  return request(`/stock-items/${productId}/increase`, {
    method: 'POST',
    body: JSON.stringify({ warehouseId, quantity, unitCost, note: note || undefined }),
  });
}

/** Elle stok cikisi - maliyeti degistirmez, negatife dusmeye izin verilir. */
export function decreaseStockItem(
  productId: string,
  warehouseId: string,
  quantity: number,
  note?: string,
): Promise<StockItem> {
  return request(`/stock-items/${productId}/decrease`, {
    method: 'POST',
    body: JSON.stringify({ warehouseId, quantity, note: note || undefined }),
  });
}

export interface TransferStockInput {
  fromWarehouseId: string;
  toWarehouseId: string;
  quantity: number;
  note?: string;
}

export function transferStock(productId: string, input: TransferStockInput): Promise<StockItem> {
  return request(`/stock-items/${productId}/transfer`, {
    method: 'POST',
    body: JSON.stringify({ ...input, note: input.note || undefined }),
  });
}

export type StockMovementType =
  | 'INCREASE'
  | 'DECREASE'
  | 'QUOTE_SALE'
  | 'QUOTE_SALE_REVERSAL'
  | 'TRANSFER_OUT'
  | 'TRANSFER_IN'
  | 'CORRECTION';

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  warehouseId: string;
  warehouseName: string;
  userName: string;
  userEmail: string;
  type: StockMovementType;
  note: string | null;
  previousQuantity: number;
  /** Hareketin kendisi - her zaman pozitif, "yeni degeri" GOSTERMEZ (bkz. newQuantity). */
  quantity: number;
  newQuantity: number;
  delta: number;
  /** Sadece INCREASE'de dolu. */
  unitCost: number | null;
  previousAvgCost: number | null;
  newAvgCost: number | null;
  quoteId: string | null;
  createdAt: string;
}

export interface StockHoldingCostLog {
  id: string;
  monthlyRatePct: number;
  productCount: number;
  totalCostDelta: number;
  createdAt: string;
}

export function listStockHoldingCostLogs(
  params: { page?: number; pageSize?: number } = {},
): Promise<PagedResult<StockHoldingCostLog>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  const qs = query.toString();
  return request(`/stock-items/holding-cost-log${qs ? `?${qs}` : ''}`);
}

export function listStockHistory(
  params: {
    page?: number;
    pageSize?: number;
    q?: string;
    productId?: string;
    warehouseId?: string;
    userId?: string;
    types?: StockMovementType[];
  } = {},
): Promise<PagedResult<StockMovement>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.q) query.set('q', params.q);
  if (params.productId) query.set('productId', params.productId);
  if (params.warehouseId) query.set('warehouseId', params.warehouseId);
  if (params.userId) query.set('userId', params.userId);
  if (params.types?.length) query.set('types', params.types.join(','));
  const qs = query.toString();
  return request(`/stock-items/history${qs ? `?${qs}` : ''}`);
}

export type MessageRelatedEntity = 'PROJECT' | 'QUOTE' | 'INTERACTION';
export type MessageRecipientKind = 'TO' | 'CC';

export interface MessageRecipient {
  id: string;
  userId: string;
  kind: MessageRecipientKind;
  readAt: string | null;
  /** Bu alicinin mesaji kisisel cop kutusuna tasidigi an (yumusak silme). */
  deletedAt?: string | null;
}

export interface MessageAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string | null;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  subject: string;
  body: string;
  sentAt: string;
  relatedEntity: MessageRelatedEntity | null;
  relatedEntityId: string | null;
  isMeetingReport: boolean;
  /** Gonderenin mesaji kisisel cop kutusuna tasidigi an (yumusak silme). */
  senderDeletedAt?: string | null;
  recipients: MessageRecipient[];
  attachments: MessageAttachment[];
  createdAt: string;
  updatedAt: string;
}

/** POST /messages/attachments'in donusu - mesaj olusturulmadan once yuklenip
 * anahtari CreateMessageInput.attachments'ta referans verilir. */
export interface UploadedMessageAttachment {
  fileKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface ConversationSummary {
  conversationId: string;
  relatedEntity: MessageRelatedEntity | null;
  relatedEntityId: string | null;
  relatedEntityLabel: string | null;
  lastMessage: Message;
  messageCount: number;
  unreadCount: number;
  starred: boolean;
}

export interface ConversationDetail {
  conversationId: string;
  relatedEntity: MessageRelatedEntity | null;
  relatedEntityId: string | null;
  relatedEntityLabel: string | null;
  messages: Message[];
  starred: boolean;
}

export interface CreateMessageInput {
  /** Yeni konusma baslatirken zorunlu; conversationId ile yanit atarken
   * gonderilse bile yok sayilir - konu ilk mesajdan miras alinir. */
  subject?: string;
  body: string;
  toUserIds: string[];
  ccUserIds?: string[];
  relatedEntity?: MessageRelatedEntity;
  relatedEntityId?: string;
  conversationId?: string;
  attachments?: UploadedMessageAttachment[];
  /** Ajanda'daki "Toplanti Raporu Olustur" akisi: verilirse, mesaj olusturulduktan
   * sonra alicilara MEETING_REPORT_SENT bildirimi gonderilir. */
  meetingEventId?: string;
}

/** /mesajlar kutu filtresi - undefined = "Tümü" (çöp kutusundakiler hariç). */
export type MessageBox = 'inbox' | 'sent' | 'starred' | 'trash' | 'archive';

export function listMessages(
  params: {
    box?: MessageBox;
    page?: number;
    pageSize?: number;
    q?: string;
    relatedEntity?: MessageRelatedEntity[];
    quoteIds?: string[];
    projectIds?: string[];
    interactionIds?: string[];
    recipientUserId?: string;
    isMeetingReport?: boolean;
  } = {},
): Promise<PagedResult<ConversationSummary>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.q) query.set('q', params.q);
  if (params.box) query.set('box', params.box);
  for (const type of params.relatedEntity ?? []) query.append('relatedEntity', type);
  for (const id of params.quoteIds ?? []) query.append('quoteIds', id);
  for (const id of params.projectIds ?? []) query.append('projectIds', id);
  for (const id of params.interactionIds ?? []) query.append('interactionIds', id);
  if (params.recipientUserId) query.set('recipientUserId', params.recipientUserId);
  if (params.isMeetingReport) query.set('isMeetingReport', 'true');
  const qs = query.toString();
  return request(`/messages${qs ? `?${qs}` : ''}`);
}

export function getConversation(conversationId: string): Promise<ConversationDetail> {
  return request(`/messages/${conversationId}`);
}

export function createMessage(input: CreateMessageInput): Promise<Message> {
  return request('/messages', { method: 'POST', body: JSON.stringify(input) });
}

export function uploadMessageAttachment(file: File): Promise<UploadedMessageAttachment> {
  const formData = new FormData();
  formData.append('file', file);
  return request('/messages/attachments', { method: 'POST', body: formData });
}

/** Kullanici mesaji gondermeden vazgecip eki kaldirirsa, R2'de yetim dosya
 * kalmamasi icin temizlik. */
export function deleteUnattachedMessageFile(fileKey: string): Promise<void> {
  return request(`/messages/attachments?key=${encodeURIComponent(fileKey)}`, {
    method: 'DELETE',
  });
}

export function setConversationRead(conversationId: string, read = true): Promise<void> {
  return request(`/messages/${conversationId}/read`, {
    method: 'PATCH',
    body: JSON.stringify({ read }),
  });
}

export function setConversationStar(conversationId: string, starred: boolean): Promise<void> {
  return request(`/messages/${conversationId}/star`, {
    method: 'PATCH',
    body: JSON.stringify({ starred }),
  });
}

/** Konuşmayı kişisel çöp kutusuna taşır; `box` verilirse sadece o taraftaki
 * (gelen/gönderilen) mesajlar silinir. Diğer katılımcıları etkilemez. */
export function trashConversation(conversationId: string, box?: 'inbox' | 'sent'): Promise<void> {
  return request(`/messages/${conversationId}/trash`, {
    method: 'POST',
    body: JSON.stringify(box ? { box } : {}),
  });
}

/** Konuşmayı kişisel arşive alır / arşivden çıkarır; `box` verilirse sadece o taraf. */
export function archiveConversation(
  conversationId: string,
  archive: boolean,
  box?: 'inbox' | 'sent',
): Promise<void> {
  return request(`/messages/${conversationId}/${archive ? 'archive' : 'unarchive'}`, {
    method: 'POST',
    body: JSON.stringify(box ? { box } : {}),
  });
}

export function restoreConversation(conversationId: string): Promise<void> {
  return request(`/messages/${conversationId}/restore`, { method: 'POST' });
}

export function listAssignableMessageUsers(): Promise<AssignableUser[]> {
  return request('/messages/assignable-users');
}

// --- Bildirimler -------------------------------------------------------------

/** Yeni bir bildirim turu eklendikce buraya da eklenir (bkz. CLAUDE.md, backend
 * NotificationType enum'iyla birebir esler). */
export type NotificationType =
  | 'CALENDAR_REMINDER_ASSIGNED'
  | 'CALENDAR_REMINDERS_DUE_TODAY'
  | 'CONTACT_INACTIVITY_ALERT'
  | 'CALENDAR_EVENT_INVITE'
  | 'CALENDAR_EVENT_RESPONSE'
  | 'CALENDAR_EVENT_UPDATED'
  | 'MEETING_REPORT_SENT'
  | 'QUOTE_REVISION_REQUESTED'
  | 'POST_SALE_SURVEY_REMINDER'
  | 'KANBAN_CARD_ASSIGNED'
  | 'SUPPORT_TICKET_CREATED'
  | 'SUPPORT_TICKET_REPLIED'
  | 'SUPPORT_TICKET_USER_MESSAGE';

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  readAt: string | null;
  createdAt: string;
}

export function listUnreadNotifications(): Promise<Notification[]> {
  return request('/notifications/unread');
}

/** Sayfalanmis liste + sayfadan bagimsiz toplam okunmamis bildirim sayisi. */
export type NotificationListResult = PagedResult<Notification> & {
  unreadCount: number;
  /** Filtre butonlarindaki sayilar icin - status filtresinden bagimsiz. */
  readCount: number;
};

export type NotificationReadStatus = 'READ' | 'UNREAD';

export function listNotifications(
  params: { page?: number; pageSize?: number; status?: NotificationReadStatus } = {},
): Promise<NotificationListResult> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.status) query.set('status', params.status);
  const qs = query.toString();
  return request(`/notifications${qs ? `?${qs}` : ''}`);
}

export function setNotificationRead(id: string, read = true): Promise<void> {
  return request(`/notifications/${id}/read`, {
    method: 'PATCH',
    body: JSON.stringify({ read }),
  });
}

// --- Önbellek --------------------------------------------------------------

export function clearCache(): Promise<void> {
  return request('/cache/clear', { method: 'POST' });
}

// --- Teknik Destek (bkz. docs/VARSAYIMLAR.md V84) ---

export type SupportTicketKind = 'PROBLEM' | 'SUGGESTION';
export type SupportTicketStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
export type SupportTicketAuthorType = 'USER' | 'ADMIN';

export interface SupportTicketMessage {
  id: string;
  authorType: SupportTicketAuthorType;
  body: string;
  createdAt: string;
  author: { id: string; name: string } | null;
}

export interface SupportTicket {
  id: string;
  kind: SupportTicketKind;
  /** Talebin ilk mesaji (yazismanin basi). */
  message: string;
  status: SupportTicketStatus;
  createdAt: string;
  updatedAt: string;
  createdBy: { id: string; name: string; email: string } | null;
  /** Ilk mesajdan sonraki yazisma, eskiden yeniye. */
  messages: SupportTicketMessage[];
}

export interface AdminSupportTicket extends SupportTicket {
  tenant: { id: string; name: string; slug: string };
}

export interface CreateSupportTicketInput {
  kind: SupportTicketKind;
  message: string;
}

export function getSupportTickets(): Promise<SupportTicket[]> {
  return request('/support-tickets');
}

export function createSupportTicket(input: CreateSupportTicketInput): Promise<SupportTicket> {
  return request('/support-tickets', { method: 'POST', body: JSON.stringify(input) });
}

export function getPlatformSupportTickets(
  status?: SupportTicketStatus,
): Promise<AdminSupportTicket[]> {
  const query = status ? `?${new URLSearchParams({ status }).toString()}` : '';
  return request(`/platform-admin/support-tickets${query}`);
}

export function addSupportTicketMessage(id: string, body: string): Promise<SupportTicket> {
  return request(`/support-tickets/${id}/messages`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  });
}

export function updatePlatformSupportTicketStatus(
  id: string,
  status: SupportTicketStatus,
): Promise<AdminSupportTicket> {
  return request(`/platform-admin/support-tickets/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export function addPlatformSupportTicketMessage(
  id: string,
  body: string,
): Promise<AdminSupportTicket> {
  return request(`/platform-admin/support-tickets/${id}/messages`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  });
}

// --- E-Tablolar (ortak duzenlenebilir Excel, bkz. docs/VARSAYIMLAR.md V88) ---

export interface SpreadsheetSheet {
  id: string;
  name: string;
  ordinal: number;
  rowCount: number;
  colCount: number;
  /** { "<col>": px } - tum kullanicilar icin ortak; tanimsiz sutun varsayilan genislikte. */
  colWidths: Record<string, number>;
  /** Gizli sutunlar (0-based, artan sirada) - tum kullanicilar icin ortak. */
  hiddenCols: number[];
}

/** Sutun gorunum durumu; genislik ve gizleme uclari ikisi de tamamini dondurur. */
export interface SpreadsheetColumnsState {
  colWidths: Record<string, number>;
  hiddenCols: number[];
}

export interface SpreadsheetSummary {
  id: string;
  name: string;
  originalFileName: string;
  sheetCount: number;
  createdByName: string;
  updatedByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SpreadsheetDetail extends SpreadsheetSummary {
  sheets: SpreadsheetSheet[];
}

/** [row, col, value, bgColor, fontColor, version] - backend'deki CompactCell ile ayni. */
export type SpreadsheetCompactCell = [
  number,
  number,
  string | null,
  string | null,
  string | null,
  number,
];

export interface SpreadsheetCellChange {
  row: number;
  col: number;
  value: string | null;
  bgColor: string | null;
  fontColor: string | null;
  baseVersion: number;
}

export interface SpreadsheetConflict {
  row: number;
  col: number;
  cell: string;
  value: string | null;
  bgColor: string | null;
  fontColor: string | null;
  version: number;
  updatedByName: string;
}

export interface SaveSpreadsheetChangesResult {
  savedCount: number;
  cells: SpreadsheetCompactCell[];
}

export interface SpreadsheetCellsUpdatedEvent {
  spreadsheetId: string;
  sheetId: string;
  cells: SpreadsheetCompactCell[];
  updatedById: string;
  updatedByName: string;
}

export interface SpreadsheetColumnsUpdatedEvent extends SpreadsheetColumnsState {
  spreadsheetId: string;
  sheetId: string;
  updatedById: string;
}

export function listSpreadsheets(
  params: { page?: number; pageSize?: number; q?: string } = {},
): Promise<PagedResult<SpreadsheetSummary>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  if (params.q) query.set('q', params.q);
  const qs = query.toString();
  return request(`/spreadsheets${qs ? `?${qs}` : ''}`);
}

export function getSpreadsheet(id: string): Promise<SpreadsheetDetail> {
  return request(`/spreadsheets/${id}`);
}

export function getSpreadsheetCells(
  id: string,
  sheetId: string,
): Promise<SpreadsheetCompactCell[]> {
  return request(`/spreadsheets/${id}/sheets/${sheetId}/cells`);
}

export function uploadSpreadsheet(input: {
  file: File;
  name?: string;
}): Promise<SpreadsheetDetail> {
  const formData = new FormData();
  formData.append('file', input.file);
  if (input.name) formData.append('name', input.name);
  return request('/spreadsheets', { method: 'POST', body: formData });
}

export function createBlankSpreadsheet(name: string): Promise<SpreadsheetDetail> {
  return request('/spreadsheets/blank', {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export function addSpreadsheetSheet(id: string, name?: string): Promise<SpreadsheetSheet> {
  return request(`/spreadsheets/${id}/sheets`, {
    method: 'POST',
    body: JSON.stringify(name ? { name } : {}),
  });
}

export function renameSpreadsheet(id: string, name: string): Promise<SpreadsheetDetail> {
  return request(`/spreadsheets/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  });
}

export function replaceSpreadsheetFile(id: string, file: File): Promise<SpreadsheetDetail> {
  const formData = new FormData();
  formData.append('file', file);
  return request(`/spreadsheets/${id}/file`, { method: 'PUT', body: formData });
}

export interface SpreadsheetReplacedEvent {
  spreadsheetId: string;
  updatedById: string;
  updatedByName: string;
}

export function exportSpreadsheet(id: string): Promise<Blob> {
  return requestBlob(`/spreadsheets/${id}/export`, 'GET');
}

export function deleteSpreadsheet(id: string): Promise<void> {
  return request(`/spreadsheets/${id}`, { method: 'DELETE' });
}

export function saveSpreadsheetChanges(
  id: string,
  sheetId: string,
  input: { changes: SpreadsheetCellChange[]; force?: boolean },
): Promise<SaveSpreadsheetChangesResult> {
  return request(`/spreadsheets/${id}/sheets/${sheetId}/changes`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/** width null -> sutun varsayilan genislige doner. Aninda kaydedilir (taslak degil). */
export function updateSpreadsheetColumnWidths(
  id: string,
  sheetId: string,
  widths: { col: number; width: number | null }[],
): Promise<SpreadsheetColumnsState> {
  return request(`/spreadsheets/${id}/sheets/${sheetId}/column-widths`, {
    method: 'PATCH',
    body: JSON.stringify({ widths }),
  });
}

/** hidden=true -> sutunlari gizle, false -> goster. Aninda kaydedilir, herkese yansir. */
export function updateSpreadsheetHiddenColumns(
  id: string,
  sheetId: string,
  input: { cols: number[]; hidden: boolean },
): Promise<SpreadsheetColumnsState> {
  return request(`/spreadsheets/${id}/sheets/${sheetId}/hidden-columns`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

// --- Musteri Excel teklif sablonlari (bkz. docs/VARSAYIMLAR.md V92) ---

/** Backend QUOTE_EXCEL_FIELDS ile ayni liste (kasitli tekrar, CLAUDE.md §3). */
export const QUOTE_EXCEL_FIELDS = [
  'account.name',
  'account.address',
  'account.phone',
  'account.email',
  'account.taxNumber',
  'contact.name',
  'contact.phone',
  'contact.email',
  'quote.number',
  'quote.date',
  'quote.title',
  'quote.paymentMethod',
  'quote.leadTime',
  'quote.validityPeriod',
  'quote.paymentTerms',
  'quote.salesTerms',
  'quote.deliveryTerms',
  'quote.generalTerms',
  'quote.createdBy',
] as const;
export type QuoteExcelField = (typeof QUOTE_EXCEL_FIELDS)[number];

/** [row, col, text, flags, bgColor] - flags: backend CELL_FLAG bit maskesi. */
export type QuoteExcelPreviewCell = [number, number, string, number, string | null];
/** [top, left, bottom, right] - 0-based, dahil. */
export type QuoteExcelPreviewRange = [number, number, number, number];

export interface QuoteExcelSheetPreview {
  name: string;
  rowCount: number;
  colCount: number;
  colWidths: number[];
  rowHeights: number[];
  merges: QuoteExcelPreviewRange[];
  images: QuoteExcelPreviewRange[];
  /** Gorsellerin (logo vb.) px konumu + data URL - sadece onizleme icin, eski kayitlarda yok. */
  imageBoxes?: { x: number; y: number; width: number; height: number; src: string }[];
  cells: QuoteExcelPreviewCell[];
}

export interface QuoteExcelItemsMapping {
  headerRow: number;
  firstRow: number;
  lastRow: number;
  columns: { col: number; label: string }[];
}

export interface QuoteExcelTemplateMapping {
  sheetName: string;
  fields: { row: number; col: number; field: QuoteExcelField }[];
  items: QuoteExcelItemsMapping | null;
}

export interface QuoteExcelTemplateSummary {
  id: string;
  name: string;
  originalFileName: string;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  hasItems: boolean;
}

export interface QuoteExcelTemplateDetail extends QuoteExcelTemplateSummary {
  preview: { sheets: QuoteExcelSheetPreview[] };
  mapping: QuoteExcelTemplateMapping;
}

export function listQuoteExcelTemplates(
  query: { page?: number; pageSize?: number; q?: string } = {},
): Promise<PagedResult<QuoteExcelTemplateSummary>> {
  const params = new URLSearchParams();
  if (query.page) params.set('page', String(query.page));
  if (query.pageSize) params.set('pageSize', String(query.pageSize));
  if (query.q) params.set('q', query.q);
  const search = params.toString();
  return request(`/quote-excel-templates${search ? `?${search}` : ''}`);
}

export function getQuoteExcelTemplate(id: string): Promise<QuoteExcelTemplateDetail> {
  return request(`/quote-excel-templates/${id}`);
}

export function uploadQuoteExcelTemplate(file: File): Promise<QuoteExcelTemplateDetail> {
  const formData = new FormData();
  formData.append('file', file);
  return request('/quote-excel-templates', { method: 'POST', body: formData });
}

export function updateQuoteExcelTemplate(
  id: string,
  input: { name?: string; mapping?: QuoteExcelTemplateMapping },
): Promise<QuoteExcelTemplateDetail> {
  return request(`/quote-excel-templates/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deleteQuoteExcelTemplate(id: string): Promise<void> {
  return request(`/quote-excel-templates/${id}`, { method: 'DELETE' });
}

export function downloadQuoteExcelTemplateFile(id: string): Promise<Blob> {
  return requestBlob(`/quote-excel-templates/${id}/file`, 'GET');
}

export function exportQuoteXlsx(quoteId: string): Promise<Blob> {
  return requestBlob(`/exports/quote/${quoteId}/xlsx`, 'GET');
}
