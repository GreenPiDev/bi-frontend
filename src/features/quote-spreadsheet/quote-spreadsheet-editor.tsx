import { useCallback, useMemo, useState } from 'react';
import type { QuoteSpreadsheet } from '../../lib/api';
import { tr } from '../../i18n/tr';
import type { GridSelection } from '../spreadsheets/grid-keyboard';
import { autoFitWidth, DEFAULT_COL_WIDTH } from '../spreadsheets/spreadsheet-columns';
import { SpreadsheetColumnMenu } from '../spreadsheets/spreadsheet-column-menu';
import { SpreadsheetGrid } from '../spreadsheets/spreadsheet-grid';
import { cellKey, normalizeRange, type CellContent } from '../spreadsheets/spreadsheet-model';
import { useHiddenColumns } from '../spreadsheets/use-hidden-columns';
import {
  MAX_QUOTE_SHEET_COLS,
  MAX_QUOTE_SHEET_ROWS,
  quoteSheetFromValueMap,
  quoteSheetValueMap,
} from './quote-spreadsheet-model';

const EXTRA_ROWS = 20;
const EXTRA_COLS = 3;
const NO_CONFLICTS = new Map();
const NO_HIDDEN: number[] = [];
const notDraft = () => false;

interface QuoteSpreadsheetEditorProps {
  value: QuoteSpreadsheet;
  onChange: (next: QuoteSpreadsheet) => void;
}

/**
 * Teklif formundaki Excel tablosu duzenleyicisi: E-Tablo ızgarasinin (SpreadsheetGrid)
 * aynisi, ama veriyi sunucuya degil teklifin kendi kopyasina (value) yazar. Deger, sutun
 * genisligi ve sutun gizleme (sag tik) desteklenir; gizlenen sutunlar detay/PDF'te
 * gosterilmez ama kopyada durur, istenince geri acilir.
 */
export function QuoteSpreadsheetEditor({ value, onChange }: QuoteSpreadsheetEditorProps) {
  const [selection, setSelection] = useState<GridSelection>({
    anchor: { row: 0, col: 0 },
    focus: { row: 0, col: 0 },
  });
  const values = useMemo(() => quoteSheetValueMap(value), [value]);
  const hiddenCols = value.hiddenCols ?? NO_HIDDEN;
  const rows = Math.min(MAX_QUOTE_SHEET_ROWS, value.rowCount + EXTRA_ROWS);
  const cols = Math.min(MAX_QUOTE_SHEET_COLS, value.colCount + EXTRA_COLS);
  const colWidths = useMemo(
    () => Object.fromEntries(value.colWidths.map((width, col) => [String(col), width])),
    [value.colWidths],
  );

  const getCell = useCallback(
    (row: number, col: number): CellContent => ({
      value: values.get(cellKey(row, col)) ?? null,
      bgColor: null,
      fontColor: null,
    }),
    [values],
  );

  const commit = useCallback(
    (next: Map<string, string>, widths: number[] = value.colWidths, hidden = hiddenCols) =>
      onChange(quoteSheetFromValueMap(value, next, widths, hidden)),
    [value, hiddenCols, onChange],
  );

  const hiddenColumns = useHiddenColumns({
    hiddenCols,
    // Sadece veri iceren sutunlar gizlenebilir; tablonun sagindaki bos sutunlar zaten
    // kopyaya girmez (bkz. compactQuoteSheet).
    onUpdate: (targetCols, hide) => {
      const next = new Set(hiddenCols);
      for (const col of targetCols) {
        if (hide) next.add(col);
        else next.delete(col);
      }
      commit(values, value.colWidths, [...next]);
    },
    cols: value.colCount,
    canEdit: true,
    selection,
    onSelectionChange: setSelection,
  });

  const handleCommitValue = useCallback(
    (row: number, col: number, text: string) => {
      const next = new Map(values);
      if (text.trim() === '') next.delete(cellKey(row, col));
      else next.set(cellKey(row, col), text);
      commit(next);
    },
    [values, commit],
  );

  function handleClearSelection() {
    const range = normalizeRange(selection.anchor, selection.focus);
    const next = new Map(values);
    for (let row = range.top; row <= range.bottom; row++) {
      for (let col = range.left; col <= range.right; col++) next.delete(cellKey(row, col));
    }
    commit(next);
  }

  const handleColumnResize = useCallback(
    (col: number, width: number) => {
      const widths = Array.from(
        { length: Math.max(value.colWidths.length, col + 1) },
        (_, c) => value.colWidths[c] ?? DEFAULT_COL_WIDTH,
      );
      widths[col] = width;
      commit(values, widths);
    },
    [value.colWidths, values, commit],
  );

  const handleColumnAutoFit = useCallback(
    (col: number) => {
      const columnValues = value.cells.filter(([, c]) => c === col).map(([, , text]) => text);
      handleColumnResize(col, autoFitWidth(columnValues));
    },
    [value.cells, handleColumnResize],
  );

  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-app-muted">
        {tr.quoteSpreadsheet.hideHint}
        {hiddenColumns.hiddenCount > 0 && (
          <>
            {' · '}
            {tr.spreadsheets.grid.hiddenCount(hiddenColumns.hiddenCount)}{' '}
            <button
              type="button"
              onClick={hiddenColumns.showAll}
              className="font-medium text-app-brand hover:underline"
            >
              {tr.spreadsheets.grid.showAll}
            </button>
          </>
        )}
      </p>
      <SpreadsheetGrid
        rows={rows}
        cols={cols}
        canEdit
        selection={selection}
        getCell={getCell}
        isDraft={notDraft}
        conflicts={NO_CONFLICTS}
        hiddenColumns={{
          set: hiddenColumns.hiddenSet,
          runs: hiddenColumns.runs,
          onShowRun: hiddenColumns.showRun,
          // Tablonun sagindaki bos sutunlarda menu acilmaz (kopyaya girmezler).
          onContextMenu: (col, event) => {
            if (col < value.colCount) hiddenColumns.openMenu?.(col, event);
            else event.preventDefault();
          },
        }}
        onSelectionChange={setSelection}
        onCommitValue={handleCommitValue}
        onClearSelection={handleClearSelection}
        colWidths={colWidths}
        onColumnResize={handleColumnResize}
        onColumnAutoFit={handleColumnAutoFit}
        heightClass="h-[480px]"
      />
      {hiddenColumns.menu && (
        <SpreadsheetColumnMenu
          x={hiddenColumns.menu.x}
          y={hiddenColumns.menu.y}
          items={hiddenColumns.menu.items}
          onClose={hiddenColumns.closeMenu}
        />
      )}
    </div>
  );
}
