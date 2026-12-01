import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  deleteQuoteExcelTemplate,
  getQuoteExcelTemplate,
  listQuoteExcelTemplates,
  updateQuoteExcelTemplate,
  uploadQuoteExcelTemplate,
  type QuoteExcelTemplateMapping,
} from '../../lib/api';

export const QUOTE_EXCEL_TEMPLATES_QUERY_KEY = ['quote-excel-templates'];

export function useQuoteExcelTemplatesQuery(
  params: { page?: number; pageSize?: number; q?: string } = {},
) {
  return useQuery({
    queryKey: [...QUOTE_EXCEL_TEMPLATES_QUERY_KEY, 'list', params],
    queryFn: () => listQuoteExcelTemplates(params),
  });
}

export function useQuoteExcelTemplateQuery(id: string | undefined) {
  return useQuery({
    queryKey: [...QUOTE_EXCEL_TEMPLATES_QUERY_KEY, 'detail', id],
    queryFn: () => getQuoteExcelTemplate(id!),
    enabled: Boolean(id),
  });
}

export function useUploadQuoteExcelTemplateMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => uploadQuoteExcelTemplate(file),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUOTE_EXCEL_TEMPLATES_QUERY_KEY }),
  });
}

export function useUpdateQuoteExcelTemplateMutation(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { name?: string; mapping?: QuoteExcelTemplateMapping }) =>
      updateQuoteExcelTemplate(id, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUOTE_EXCEL_TEMPLATES_QUERY_KEY }),
  });
}

export function useDeleteQuoteExcelTemplateMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteQuoteExcelTemplate(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUOTE_EXCEL_TEMPLATES_QUERY_KEY }),
  });
}
