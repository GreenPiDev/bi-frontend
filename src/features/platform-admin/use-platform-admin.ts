import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createTenant,
  deactivateDemoUser,
  extendDemoUser,
  flushAllTenantCaches,
  getPlatformContactSubmissions,
  getPlatformDemoUsers,
  getPlatformModuleDefinitions,
  getPlatformPageModules,
  getPlatformTenantModules,
  getPlatformTenants,
  resetTenantAdminPassword,
  setContactSubmissionHandled,
  setPlatformPageModule,
  setPlatformTenantModule,
  updateTenantAdminEmail,
  updateTenantSlug,
  type CreateTenantInput,
  type ExtendDemoUserInput,
  type ModuleDefinition,
  type PageModuleAssignment,
  type TenantModuleStatus,
  type TenantSummary,
} from '../../lib/api';

export const PLATFORM_TENANTS_QUERY_KEY = ['platform-admin', 'tenants'];

const CONTACT_SUBMISSIONS_QUERY_KEY = ['platform-admin', 'contact-submissions'];

export function usePlatformContactSubmissionsQuery() {
  return useQuery({
    queryKey: CONTACT_SUBMISSIONS_QUERY_KEY,
    queryFn: getPlatformContactSubmissions,
  });
}

export function useSetContactSubmissionHandledMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, handled }: { id: string; handled: boolean }) =>
      setContactSubmissionHandled(id, handled),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CONTACT_SUBMISSIONS_QUERY_KEY });
    },
  });
}

export function usePlatformDemoUsersQuery() {
  return useQuery({
    queryKey: ['platform-admin', 'demo-users'],
    queryFn: getPlatformDemoUsers,
  });
}

export function useExtendDemoUserMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: ExtendDemoUserInput & { id: string }) =>
      extendDemoUser(id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['platform-admin', 'demo-users'] });
    },
  });
}

export function useDeactivateDemoUserMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deactivateDemoUser(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['platform-admin', 'demo-users'] });
    },
  });
}

// List queries live under this prefix (one cache entry per search term); the shorter
// PLATFORM_TENANTS_QUERY_KEY prefix is still what mutations invalidate.
const PLATFORM_TENANTS_LIST_QUERY_KEY = [...PLATFORM_TENANTS_QUERY_KEY, 'list'];

export function usePlatformTenantsQuery(q?: string) {
  return useQuery({
    queryKey: [...PLATFORM_TENANTS_LIST_QUERY_KEY, q ?? ''],
    queryFn: () => getPlatformTenants(q),
  });
}

export function useCreateTenantMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTenantInput) => createTenant(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PLATFORM_TENANTS_QUERY_KEY });
    },
  });
}

export function useResetTenantAdminPasswordMutation() {
  return useMutation({
    mutationFn: (tenantId: string) => resetTenantAdminPassword(tenantId),
  });
}

export function useUpdateTenantSlugMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ tenantId, slug }: { tenantId: string; slug: string }) =>
      updateTenantSlug(tenantId, slug),
    onSuccess: (updated: TenantSummary) => {
      queryClient.setQueriesData<TenantSummary[]>(
        { queryKey: PLATFORM_TENANTS_LIST_QUERY_KEY },
        (current) => current?.map((tenant) => (tenant.id === updated.id ? updated : tenant)),
      );
    },
  });
}

export function useUpdateTenantAdminEmailMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ tenantId, email }: { tenantId: string; email: string }) =>
      updateTenantAdminEmail(tenantId, email),
    onSuccess: (updated: TenantSummary) => {
      queryClient.setQueriesData<TenantSummary[]>(
        { queryKey: PLATFORM_TENANTS_LIST_QUERY_KEY },
        (current) => current?.map((tenant) => (tenant.id === updated.id ? updated : tenant)),
      );
    },
  });
}

export function platformTenantModulesQueryKey(tenantId: string) {
  return ['platform-admin', 'tenants', tenantId, 'modules'];
}

export function usePlatformTenantModulesQuery(tenantId: string) {
  return useQuery({
    queryKey: platformTenantModulesQueryKey(tenantId),
    queryFn: () => getPlatformTenantModules(tenantId),
  });
}

export function useSetPlatformTenantModuleMutation(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ moduleKey, enabled }: { moduleKey: string; enabled: boolean }) =>
      setPlatformTenantModule(tenantId, moduleKey, enabled),
    onSuccess: (modules: TenantModuleStatus[]) => {
      queryClient.setQueryData(platformTenantModulesQueryKey(tenantId), modules);
    },
  });
}

export function usePlatformModuleDefinitionsQuery() {
  return useQuery<ModuleDefinition[]>({
    queryKey: ['platform-admin', 'modules'],
    queryFn: getPlatformModuleDefinitions,
  });
}

export const PLATFORM_PAGE_MODULES_QUERY_KEY = ['platform-admin', 'page-modules'];

export function usePlatformPageModulesQuery() {
  return useQuery({
    queryKey: PLATFORM_PAGE_MODULES_QUERY_KEY,
    queryFn: getPlatformPageModules,
  });
}

export function useSetPlatformPageModuleMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ pageKey, moduleKeys }: { pageKey: string; moduleKeys: string[] }) =>
      setPlatformPageModule(pageKey, moduleKeys),
    onSuccess: (assignments: PageModuleAssignment[]) => {
      queryClient.setQueryData(PLATFORM_PAGE_MODULES_QUERY_KEY, assignments);
    },
  });
}

export function useFlushAllTenantCachesMutation() {
  return useMutation({
    mutationFn: () => flushAllTenantCaches(),
  });
}
