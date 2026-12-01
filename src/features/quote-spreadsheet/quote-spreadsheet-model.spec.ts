import { describe, expect, it } from 'vitest';
import type { SpreadsheetCompactCell, SpreadsheetSheet } from '../../lib/api';
import {
  buildQuoteSpreadsheetInput,
  quoteSheetFromSpreadsheet,
  quoteSheetFromValueMap,
  quoteSheetLimitError,
  quoteSheetMatrix,
  quoteSheetValueMap,
  visibleQuoteSheetColumns,
} from './quote-spreadsheet-model';

const source = { sourceSpreadsheetId: 'src-1', sourceName: 'Fiyatlar', sheetName: 'Sayfa1' };

function sheet(overrides: Partial<SpreadsheetSheet> = {}): SpreadsheetSheet {
  return {
    id: 'sheet-1',
    name: 'Sayfa1',
    ordinal: 0,
    rowCount: 4,
    colCount: 4,
    colWidths: {},
    hiddenCols: [],
    ...overrides,
  };
}

function cell(row: number, col: number, value: string | null): SpreadsheetCompactCell {
  return [row, col, value, null, null, 1];
}

describe('quoteSheetFromSpreadsheet', () => {
  it('drops hidden columns and shifts the rest left', () => {
    const result = quoteSheetFromSpreadsheet(
      source,
      sheet({ hiddenCols: [1], colWidths: { '2': 200 } }),
      [cell(0, 0, 'Ürün'), cell(0, 1, 'Maliyet'), cell(0, 2, 'Fiyat'), cell(1, 2, '10')],
    );
    expect(result.colCount).toBe(2);
    expect(result.cells).toEqual([
      [0, 0, 'Ürün'],
      [0, 1, 'Fiyat'],
      [1, 1, '10'],
    ]);
    expect(result.colWidths).toEqual([120, 200]);
  });

  it('trims leading empty rows/columns and ignores blank values', () => {
    const result = quoteSheetFromSpreadsheet(source, sheet(), [
      cell(2, 1, 'A'),
      cell(3, 2, 'B'),
      cell(0, 0, '   '),
      cell(1, 0, null),
    ]);
    expect(result.rowCount).toBe(2);
    expect(result.colCount).toBe(2);
    expect(result.cells).toEqual([
      [0, 0, 'A'],
      [1, 1, 'B'],
    ]);
  });
});

describe('quoteSheetFromValueMap', () => {
  it('keeps leading empty rows while editing but trims trailing ones', () => {
    const base = quoteSheetFromSpreadsheet(source, sheet(), [cell(0, 0, 'A'), cell(3, 3, 'Z')]);
    const values = quoteSheetValueMap(base);
    values.delete('0:0');
    values.delete('3:3');
    values.set('1:1', 'B');
    const next = quoteSheetFromValueMap(base, values, base.colWidths);
    expect(next.rowCount).toBe(2);
    expect(next.colCount).toBe(2);
    expect(next.cells).toEqual([[1, 1, 'B']]);
    expect(next.sourceName).toBe('Fiyatlar');
  });
});

describe('quote-level hidden columns', () => {
  it('keeps hidden columns inside the table and drops ones beyond it', () => {
    const base = quoteSheetFromSpreadsheet(source, sheet(), [cell(0, 0, 'A'), cell(0, 2, 'C')]);
    const next = quoteSheetFromValueMap(base, quoteSheetValueMap(base), base.colWidths, [1, 7]);
    expect(next.hiddenCols).toEqual([1]);
    expect(visibleQuoteSheetColumns(next)).toEqual([0, 2]);
  });

  it('reports an error when every column is hidden', () => {
    const base = quoteSheetFromSpreadsheet(source, sheet(), [cell(0, 0, 'A')]);
    expect(quoteSheetLimitError({ ...base, hiddenCols: [0] })).not.toBeNull();
  });
});

describe('quoteSheetLimitError / matrix / input', () => {
  it('rejects an empty sheet', () => {
    const empty = { ...source, rowCount: 1, colCount: 1, colWidths: [120], cells: [] };
    expect(quoteSheetLimitError(empty)).not.toBeNull();
  });

  it('builds a dense matrix', () => {
    const value = quoteSheetFromSpreadsheet(source, sheet(), [cell(0, 0, 'A'), cell(1, 1, 'B')]);
    expect(quoteSheetMatrix(value)).toEqual([
      ['A', ''],
      ['', 'B'],
    ]);
  });

  it('converts normalized amounts to numbers', () => {
    const value = quoteSheetFromSpreadsheet(source, sheet(), [cell(0, 0, 'A')]);
    expect(buildQuoteSpreadsheetInput(value, '1234.5', undefined, 'TRY').totals).toEqual({
      manualSubtotal: 1234.5,
      manualVatAmount: 0,
      manualCurrency: 'TRY',
    });
  });
});
