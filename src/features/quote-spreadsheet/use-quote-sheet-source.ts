import { useMemo, useState } from 'react';
import { useSpreadsheetCellsQuery, useSpreadsheetQuery } from '../spreadsheets/use-spreadsheets';
import { quoteSheetFromSpreadsheet } from './quote-spreadsheet-model';

/**
 * "Teklife dök" kaynagi: e-tablo + secilen sayfanin hucreleri -> teklif tablosu kopyasi
 * (gizli sutunlar cikarilmis). Kullanici duzenleyene kadar teklif bu kopyayi kullanir;
 * duzenleme sonrasi sayfa kendi state'indeki kopyaya gecer (bkz. quote-form-page.tsx).
 */
export function useQuoteSheetSource(spreadsheetId: string | undefined) {
  const detailQuery = useSpreadsheetQuery(spreadsheetId ?? '');
  const [chosenSheetId, setChosenSheetId] = useState<string | undefined>(undefined);
  const detail = detailQuery.data;
  const sheets = useMemo(() => detail?.sheets ?? [], [detail]);
  const sheet = sheets.find((s) => s.id === chosenSheetId) ?? sheets[0];
  const cellsQuery = useSpreadsheetCellsQuery(spreadsheetId ?? '', sheet?.id);
  const cells = cellsQuery.data;

  const snapshot = useMemo(() => {
    if (!spreadsheetId || !detail || !sheet || !cells) return null;
    return quoteSheetFromSpreadsheet(
      { sourceSpreadsheetId: spreadsheetId, sourceName: detail.name, sheetName: sheet.name },
      sheet,
      cells,
    );
  }, [spreadsheetId, detail, sheet, cells]);

  const enabled = Boolean(spreadsheetId);
  return {
    sheets,
    sheet,
    selectSheet: setChosenSheetId,
    snapshot,
    isLoading: enabled && (detailQuery.isPending || cellsQuery.isPending),
    isError: enabled && (detailQuery.isError || cellsQuery.isError),
  };
}

export type QuoteSheetSource = ReturnType<typeof useQuoteSheetSource>;
