import type {
  QuoteExcelSheetPreview,
  QuoteExcelTemplateDetail,
  QuoteExcelTemplateMapping,
  QuoteSpreadsheet,
  QuoteSpreadsheetCell,
} from '../../lib/api';
import { tr } from '../../i18n/tr';
import { columnLetter } from '../spreadsheets/spreadsheet-model';

/** Backend quote-excel-template-preview.ts CELL_FLAG ile ayni bit maskesi. */
export const CELL_FLAG = {
  bold: 1,
  formula: 2,
  alignCenter: 4,
  alignRight: 8,
  borderTop: 16,
  borderRight: 32,
  borderBottom: 64,
  borderLeft: 128,
} as const;

const texts = tr.quoteExcelTemplates.mapping;

export const cellAddress = (row: number, col: number) => `${columnLetter(col)}${row + 1}`;

export function findSheet(
  template: Pick<QuoteExcelTemplateDetail, 'preview'>,
  sheetName: string,
): QuoteExcelSheetPreview | undefined {
  return template.preview.sheets.find((sheet) => sheet.name === sheetName);
}

/** row:col -> [text, flags] hizli erisim. */
export function previewCellMap(sheet: QuoteExcelSheetPreview): Map<string, [string, number]> {
  return new Map(sheet.cells.map(([r, c, text, flags]) => [`${r}:${c}`, [text, flags]]));
}

/** Hucrenin dahil oldugu birlesik blogun alt satiri (birlesik degilse kendi satiri). */
export function mergeBottom(sheet: QuoteExcelSheetPreview, row: number, col: number): number {
  const merge = sheet.merges.find(([t, l, b, r]) => row >= t && row <= b && col >= l && col <= r);
  return merge ? merge[2] : row;
}

export interface HeaderColumn {
  col: number;
  label: string;
  isFormula: boolean;
}

/** Baslik satirindaki metinli hucreler = kalem sutunlari. Ilk kalem satirinda formul
 * olan sutun (ör. TUTAR = ADET*FİYAT) kullaniciya sorulmaz. */
export function headerColumns(
  sheet: QuoteExcelSheetPreview,
  headerRow: number,
  firstRow: number | null,
): HeaderColumn[] {
  const cells = previewCellMap(sheet);
  return sheet.cells
    .filter(([row, , text]) => row === headerRow && text.trim() !== '')
    .sort((a, b) => a[1] - b[1])
    .map(([, col, text]) => ({
      col,
      label: text.trim().slice(0, 100),
      isFormula:
        firstRow !== null &&
        ((cells.get(`${firstRow}:${col}`)?.[1] ?? 0) & CELL_FLAG.formula) !== 0,
    }));
}

/** Kaydetmeden once istemci tarafi kontrol - backend ayni kurallari tekrar dogrular. */
export function mappingProblem(mapping: QuoteExcelTemplateMapping): string | null {
  const items = mapping.items;
  if (!items) return null;
  if (!(items.firstRow > items.headerRow && items.lastRow >= items.firstRow)) {
    return texts.itemsOrderError;
  }
  if (items.columns.length === 0) return texts.itemsNoColumns;
  if (mapping.fields.some((f) => f.row >= items.headerRow && f.row <= items.lastRow)) {
    return texts.fieldInsideItems;
  }
  return null;
}

/** Birlesik baslik hucresinin kapladigi toplam genislik (px). */
function columnWidth(sheet: QuoteExcelSheetPreview, row: number, col: number): number {
  const merge = sheet.merges.find(([t, l, b]) => t <= row && b >= row && l === col);
  const right = merge ? merge[3] : col;
  let width = 0;
  for (let c = col; c <= right; c++) width += sheet.colWidths[c] ?? 64;
  return Math.min(1000, Math.max(60, width));
}

/**
 * Teklif formundaki duzenlenebilir tablo: satir 0 = sablonun kalem sutun basliklari,
 * sonraki satirlar = sablondaki kalem satirlari (icindeki sabit metinler, ör. "1.",
 * hazir gelir; formuller gelmez). Kalem tablosu tanimsizsa null.
 */
export function quoteSheetFromExcelTemplate(
  template: QuoteExcelTemplateDetail,
): QuoteSpreadsheet | null {
  const items = template.mapping.items;
  const sheet = findSheet(template, template.mapping.sheetName);
  if (!items || !sheet) return null;
  const cellsByKey = previewCellMap(sheet);
  const capacity = items.lastRow - items.firstRow + 1;
  const cells: QuoteSpreadsheetCell[] = items.columns.map((c, i) => [0, i, c.label]);
  for (let r = 0; r < capacity; r++) {
    items.columns.forEach(({ col }, i) => {
      const [text = '', flags = 0] = cellsByKey.get(`${items.firstRow + r}:${col}`) ?? [];
      if (text.trim() && !(flags & CELL_FLAG.formula)) cells.push([r + 1, i, text]);
    });
  }
  return {
    sourceName: template.name,
    sheetName: sheet.name,
    rowCount: capacity + 1,
    colCount: items.columns.length,
    colWidths: items.columns.map(({ col }) => columnWidth(sheet, items.headerRow, col)),
    hiddenCols: [],
    cells,
  };
}
