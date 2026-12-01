import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import {
  addSpreadsheetSheet,
  createBlankSpreadsheet,
  deleteSpreadsheet,
  getSpreadsheet,
  getSpreadsheetCells,
  listSpreadsheets,
  renameSpreadsheet,
  replaceSpreadsheetFile,
  saveSpreadsheetChanges,
  updateSpreadsheetColumnWidths,
  updateSpreadsheetHiddenColumns,
  uploadSpreadsheet,
  type SpreadsheetCellChange,
  type SpreadsheetColumnsState,
  type SpreadsheetColumnsUpdatedEvent,
  type SpreadsheetReplacedEvent,
  type SpreadsheetDetail,
} from '../../lib/api';
import { useRealtimeEvent } from '../../lib/realtime';

export const SPREADSHEETS_QUERY_KEY = ['spreadsheets'] as const;

export function spreadsheetCellsQueryKey(id: string, sheetId: string) {
  return ['spreadsheets', id, 'sheets', sheetId, 'cells'] as const;
}

export function useSpreadsheetsQuery(params: { page: number; pageSize: number; q?: string }) {
  return useQuery({
    queryKey: [...SPREADSHEETS_QUERY_KEY, 'list', params],
    queryFn: () => listSpreadsheets(params),
    placeholderData: keepPreviousData,
  });
}

/** Denetim kaydi filtresindeki "Tablo" secicisi icin - tum listeyi (ilk 100) getirir. */
export function useAllSpreadsheetsQuery(enabled: boolean) {
  return useQuery({
    queryKey: [...SPREADSHEETS_QUERY_KEY, 'all'],
    queryFn: () => listSpreadsheets({ page: 1, pageSize: 100 }),
    enabled,
  });
}

export function useSpreadsheetQuery(id: string) {
  return useQuery({
    queryKey: [...SPREADSHEETS_QUERY_KEY, id],
    queryFn: () => getSpreadsheet(id),
    enabled: Boolean(id),
  });
}

export function useSpreadsheetCellsQuery(id: string, sheetId: string | undefined) {
  return useQuery({
    queryKey: spreadsheetCellsQueryKey(id, sheetId ?? ''),
    queryFn: () => getSpreadsheetCells(id, sheetId ?? ''),
    enabled: Boolean(id && sheetId),
    // Hucre verisi websocket ile guncel tutuluyor; arka planda yeniden cekmek
    // kullanicinin taslaklarini etkilemez ama gereksiz yuk olur.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
}

export function useUploadSpreadsheetMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: uploadSpreadsheet,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SPREADSHEETS_QUERY_KEY }),
  });
}

export function useCreateBlankSpreadsheetMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createBlankSpreadsheet,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SPREADSHEETS_QUERY_KEY }),
  });
}

/** Tabloya yeni (bos) sayfa sekmesi ekler. */
export function useAddSpreadsheetSheetMutation(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name?: string) => addSpreadsheetSheet(id, name),
    onSuccess: (sheet) => {
      // Yeni sekmeye hemen gecilebilsin diye once onbellege eklenir, sonra dogrulanir.
      queryClient.setQueryData<SpreadsheetDetail>([...SPREADSHEETS_QUERY_KEY, id], (old) =>
        old && !old.sheets.some((s) => s.id === sheet.id)
          ? { ...old, sheets: [...old.sheets, sheet], sheetCount: old.sheetCount + 1 }
          : old,
      );
      void queryClient.invalidateQueries({ queryKey: [...SPREADSHEETS_QUERY_KEY, id] });
    },
  });
}

export function useReplaceSpreadsheetMutation(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => replaceSpreadsheetFile(id, file),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SPREADSHEETS_QUERY_KEY }),
  });
}

export function useRenameSpreadsheetMutation(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => renameSpreadsheet(id, name),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SPREADSHEETS_QUERY_KEY }),
  });
}

export function useDeleteSpreadsheetMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteSpreadsheet,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SPREADSHEETS_QUERY_KEY }),
  });
}

export function useSaveSpreadsheetChangesMutation(id: string, sheetId: string) {
  return useMutation({
    mutationFn: (input: { changes: SpreadsheetCellChange[]; force?: boolean }) =>
      saveSpreadsheetChanges(id, sheetId, input),
  });
}

function setSheetColumns(
  queryClient: QueryClient,
  id: string,
  sheetId: string,
  update: (old: SpreadsheetColumnsState) => SpreadsheetColumnsState,
) {
  queryClient.setQueryData<SpreadsheetDetail>([...SPREADSHEETS_QUERY_KEY, id], (old) =>
    old
      ? {
          ...old,
          sheets: old.sheets.map((sheet) =>
            sheet.id === sheetId
              ? {
                  ...sheet,
                  ...update({
                    colWidths: sheet.colWidths ?? {},
                    hiddenCols: sheet.hiddenCols ?? [],
                  }),
                }
              : sheet,
          ),
        }
      : old,
  );
}

/** Sutun genisligi aninda kaydedilir; ekran beklemeden (iyimser) guncellenir, hata
 * olursa tablo sunucudan yeniden cekilir. */
export function useUpdateColumnWidthsMutation(id: string, sheetId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (widths: { col: number; width: number | null }[]) =>
      updateSpreadsheetColumnWidths(id, sheetId, widths),
    onMutate: (widths) =>
      setSheetColumns(queryClient, id, sheetId, (old) => {
        const colWidths = { ...old.colWidths };
        for (const { col, width } of widths) {
          if (width === null) delete colWidths[String(col)];
          else colWidths[String(col)] = width;
        }
        return { ...old, colWidths };
      }),
    onSuccess: (result) => setSheetColumns(queryClient, id, sheetId, () => result),
    onError: () => queryClient.invalidateQueries({ queryKey: [...SPREADSHEETS_QUERY_KEY, id] }),
  });
}

/** Sutun gizleme/gosterme aninda kaydedilir; ekran iyimser guncellenir. */
export function useUpdateHiddenColumnsMutation(id: string, sheetId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { cols: number[]; hidden: boolean }) =>
      updateSpreadsheetHiddenColumns(id, sheetId, input),
    onMutate: ({ cols, hidden }) =>
      setSheetColumns(queryClient, id, sheetId, (old) => {
        const set = new Set(old.hiddenCols);
        for (const col of cols) {
          if (hidden) set.add(col);
          else set.delete(col);
        }
        return { ...old, hiddenCols: [...set].sort((a, b) => a - b) };
      }),
    onSuccess: (result) => setSheetColumns(queryClient, id, sheetId, () => result),
    onError: () => queryClient.invalidateQueries({ queryKey: [...SPREADSHEETS_QUERY_KEY, id] }),
  });
}

const COLUMNS_UPDATED_EVENT = 'spreadsheets.columns.updated';

/** Baska bir kullanici sutun genisligini/gizlemesini degistirince tabloyu acik olan herkese yansir. */
export function useSpreadsheetColumnsRealtimeSync(id: string) {
  const queryClient = useQueryClient();
  useRealtimeEvent<SpreadsheetColumnsUpdatedEvent>(COLUMNS_UPDATED_EVENT, (event) => {
    if (event.spreadsheetId !== id) return;
    setSheetColumns(queryClient, id, event.sheetId, () => ({
      colWidths: event.colWidths,
      hiddenCols: event.hiddenCols ?? [],
    }));
  });
}

const REPLACED_EVENT = 'spreadsheets.replaced';

/** Baska bir kullanici dosyayi degistirince acik tablonun sayfa/hucre onbellegi yenilenir
 * (sayfa kimlikleri degistigi icin eski hucre verisi gecersizdir). */
export function useSpreadsheetReplacedRealtimeSync(id: string, onReplaced: (by: string) => void) {
  const queryClient = useQueryClient();
  useRealtimeEvent<SpreadsheetReplacedEvent>(REPLACED_EVENT, (event) => {
    if (event.spreadsheetId !== id) return;
    queryClient.removeQueries({ queryKey: [...SPREADSHEETS_QUERY_KEY, id, 'sheets'] });
    void queryClient.invalidateQueries({ queryKey: [...SPREADSHEETS_QUERY_KEY, id] });
    onReplaced(event.updatedByName);
  });
}

const SHEETS_UPDATED_EVENT = 'spreadsheets.sheets.updated';

/** Baska bir kullanici sayfa ekleyince sekme listesi tablo acik olan herkeste guncellenir. */
export function useSpreadsheetSheetsRealtimeSync(id: string) {
  const queryClient = useQueryClient();
  useRealtimeEvent<{ spreadsheetId: string }>(SHEETS_UPDATED_EVENT, (event) => {
    if (event.spreadsheetId !== id) return;
    void queryClient.invalidateQueries({ queryKey: [...SPREADSHEETS_QUERY_KEY, id], exact: true });
  });
}
