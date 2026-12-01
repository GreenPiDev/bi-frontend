import type {
  QuoteSpreadsheet,
  QuoteSpreadsheetCell,
  QuoteSpreadsheetInput,
  SpreadsheetCompactCell,
  SpreadsheetSheet,
} from '../../lib/api';
import { tr } from '../../i18n/tr';
import { DEFAULT_COL_WIDTH } from '../spreadsheets/spreadsheet-columns';
import { cellKey, parseCellKey } from '../spreadsheets/spreadsheet-model';

/** Backend'deki QuoteSpreadsheetSchema sinirlariyla ayni. */
export const MAX_QUOTE_SHEET_ROWS = 2000;
export const MAX_QUOTE_SHEET_COLS = 60;
export const MAX_QUOTE_SHEET_CELLS = 40_000;
const MIN_WIDTH = 20;
const MAX_WIDTH = 1000;

export interface QuoteSheetSource {
  sourceSpreadsheetId?: string;
  sourceName: string;
  sheetName: string;
}

function clampWidth(width: number): number {
  return Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width)));
}

/**
 * Dolu hucrelerden tablo kopyasi uretir. `trimLeading` acikken bastaki bos satir/sutunlar
 * atilir (Excel'deki kenar bosluklari PDF'e tasinmasin); duzenleyicide kapali tutulur ki
 * ilk satiri silen kullanicinin secimi kaymasin. Sondaki bos satir/sutunlar hep atilir.
 */
export function compactQuoteSheet(
  source: QuoteSheetSource,
  entries: QuoteSpreadsheetCell[],
  widthOf: (col: number) => number,
  trimLeading: boolean,
  hiddenCols: readonly number[] = [],
): QuoteSpreadsheet {
  const filled = entries.filter(([, , value]) => value.trim() !== '');
  let minRow = 0;
  let minCol = 0;
  if (trimLeading && filled.length > 0) {
    minRow = Math.min(...filled.map(([row]) => row));
    minCol = Math.min(...filled.map(([, col]) => col));
  }
  let rowCount = 1;
  let colCount = 1;
  const cells: QuoteSpreadsheetCell[] = filled.map(([row, col, value]) => {
    const r = row - minRow;
    const c = col - minCol;
    rowCount = Math.max(rowCount, r + 1);
    colCount = Math.max(colCount, c + 1);
    return [r, c, value];
  });
  cells.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const colWidths = Array.from({ length: colCount }, (_, c) => clampWidth(widthOf(c + minCol)));
  const hidden = [...new Set(hiddenCols)].filter((col) => col < colCount).sort((a, b) => a - b);
  return { ...source, rowCount, colCount, colWidths, hiddenCols: hidden, cells };
}

/** E-Tablo sayfasindan teklif tablosu: gizli sutunlar tamamen cikarilir, kalan sutunlar
 * sola kaydirilir; renkler tasinmaz (PDF standart sablon renklerini kullanir). */
export function quoteSheetFromSpreadsheet(
  source: QuoteSheetSource,
  sheet: SpreadsheetSheet,
  cells: SpreadsheetCompactCell[],
): QuoteSpreadsheet {
  const hidden = new Set(sheet.hiddenCols);
  const maxCol = cells.reduce((max, [, col]) => Math.max(max, col), sheet.colCount - 1);
  const newIndex = new Map<number, number>();
  const originalOf: number[] = [];
  for (let col = 0; col <= maxCol; col++) {
    if (hidden.has(col)) continue;
    newIndex.set(col, originalOf.length);
    originalOf.push(col);
  }
  const entries: QuoteSpreadsheetCell[] = [];
  for (const [row, col, value] of cells) {
    const mapped = newIndex.get(col);
    if (mapped !== undefined && value !== null) entries.push([row, mapped, value]);
  }
  const widthOf = (col: number) => sheet.colWidths[String(originalOf[col])] ?? DEFAULT_COL_WIDTH;
  return compactQuoteSheet(source, entries, widthOf, true);
}

export function quoteSheetValueMap(sheet: QuoteSpreadsheet): Map<string, string> {
  return new Map(sheet.cells.map(([row, col, value]) => [cellKey(row, col), value]));
}

/** Duzenleyicideki deger haritasindan (hucre degisince) yeni tablo kopyasi. */
export function quoteSheetFromValueMap(
  base: QuoteSpreadsheet,
  values: Map<string, string>,
  colWidths: number[],
  hiddenCols: readonly number[] = base.hiddenCols ?? [],
): QuoteSpreadsheet {
  const entries: QuoteSpreadsheetCell[] = [];
  for (const [key, value] of values) {
    const { row, col } = parseCellKey(key);
    entries.push([row, col, value]);
  }
  const source = {
    sourceSpreadsheetId: base.sourceSpreadsheetId,
    sourceName: base.sourceName,
    sheetName: base.sheetName,
  };
  const widthOf = (col: number) => colWidths[col] ?? DEFAULT_COL_WIDTH;
  return compactQuoteSheet(source, entries, widthOf, false, hiddenCols);
}

/** Backend sinirlarini asan tablo icin kullaniciya gosterilecek mesaj; uygunsa null. */
export function quoteSheetLimitError(sheet: QuoteSpreadsheet): string | null {
  const texts = tr.quoteSpreadsheet;
  if (sheet.cells.length === 0) return texts.emptySheet;
  if (visibleQuoteSheetColumns(sheet).length === 0) return texts.allColumnsHidden;
  if (sheet.rowCount > MAX_QUOTE_SHEET_ROWS) return texts.tooManyRows(MAX_QUOTE_SHEET_ROWS);
  if (sheet.colCount > MAX_QUOTE_SHEET_COLS) return texts.tooManyCols(MAX_QUOTE_SHEET_COLS);
  if (sheet.cells.length > MAX_QUOTE_SHEET_CELLS) return texts.tooManyCells(MAX_QUOTE_SHEET_CELLS);
  return null;
}

/** Detay/PDF'te gosterilecek (teklif ekraninda gizlenmemis) sutunlar. */
export function visibleQuoteSheetColumns(sheet: QuoteSpreadsheet): number[] {
  const hidden = new Set(sheet.hiddenCols ?? []);
  return Array.from({ length: sheet.colCount }, (_, col) => col).filter((col) => !hidden.has(col));
}

/** Tablo olarak cizim icin satir x sutun matris (bos hucre = ''). */
export function quoteSheetMatrix(sheet: QuoteSpreadsheet): string[][] {
  const matrix = Array.from({ length: sheet.rowCount }, () =>
    Array.from({ length: sheet.colCount }, () => ''),
  );
  for (const [row, col, value] of sheet.cells) {
    if (row < sheet.rowCount && col < sheet.colCount) matrix[row][col] = value;
  }
  return matrix;
}

/** Form degerlerinden backend'e gidecek "teklife dök" govdesi (tutarlar zod ile
 * "1234.56" bicimine standardize edilmis olarak gelir). */
export function buildQuoteSpreadsheetInput(
  sheet: QuoteSpreadsheet,
  subtotal: string | undefined,
  vatAmount: string | undefined,
  currency: string,
): QuoteSpreadsheetInput {
  return {
    spreadsheet: sheet,
    totals: {
      manualSubtotal: Number(subtotal) || 0,
      manualVatAmount: Number(vatAmount) || 0,
      manualCurrency: currency,
    },
  };
}
