import { describe, expect, it } from 'vitest';
import type { QuoteExcelTemplateDetail } from '../../lib/api';
import {
  CELL_FLAG,
  headerColumns,
  mappingProblem,
  quoteSheetFromExcelTemplate,
} from './quote-excel-template-model';

const template: QuoteExcelTemplateDetail = {
  id: 't1',
  name: 'AR-TAŞ',
  originalFileName: 'TEKLİF.xlsx',
  createdById: 'u1',
  createdAt: '',
  updatedAt: '',
  hasItems: true,
  preview: {
    sheets: [
      {
        name: 'Sayfa1',
        rowCount: 5,
        colCount: 4,
        colWidths: [40, 100, 30, 80],
        rowHeights: [20, 20, 20, 20, 20],
        merges: [[1, 1, 1, 2]],
        images: [],
        cells: [
          [1, 0, 'NO', CELL_FLAG.bold, null],
          [1, 1, 'ÜRÜN', CELL_FLAG.bold, null],
          [1, 3, 'TUTAR', CELL_FLAG.bold, null],
          [2, 0, '1.', 0, null],
          [2, 3, '=B3*2', CELL_FLAG.formula, null],
          [3, 0, '2.', 0, null],
        ],
      },
    ],
  },
  mapping: {
    sheetName: 'Sayfa1',
    fields: [],
    items: {
      headerRow: 1,
      firstRow: 2,
      lastRow: 3,
      columns: [
        { col: 0, label: 'NO' },
        { col: 1, label: 'ÜRÜN' },
      ],
    },
  },
};

describe('headerColumns', () => {
  it('baslik satirindaki metinli hucreleri sirayla, formul sutununu isaretli dondurur', () => {
    const sheet = template.preview.sheets[0];
    expect(headerColumns(sheet, 1, 2)).toEqual([
      { col: 0, label: 'NO', isFormula: false },
      { col: 1, label: 'ÜRÜN', isFormula: false },
      { col: 3, label: 'TUTAR', isFormula: true },
    ]);
  });
});

describe('quoteSheetFromExcelTemplate', () => {
  it('baslik + sablondaki kalem satirlarindan duzenlenebilir tablo uretir', () => {
    const sheet = quoteSheetFromExcelTemplate(template);
    expect(sheet).toMatchObject({ sourceName: 'AR-TAŞ', rowCount: 3, colCount: 2 });
    // ÜRÜN basligi B:C birlesik - genislik ikisinin toplami.
    expect(sheet?.colWidths).toEqual([60, 130]);
    expect(sheet?.cells).toEqual([
      [0, 0, 'NO'],
      [0, 1, 'ÜRÜN'],
      [1, 0, '1.'],
      [2, 0, '2.'],
    ]);
  });

  it('kalem tablosu yoksa null', () => {
    expect(
      quoteSheetFromExcelTemplate({ ...template, mapping: { ...template.mapping, items: null } }),
    ).toBeNull();
  });
});

describe('mappingProblem', () => {
  it('satir sirasi ve kalem bolgesindeki alanlari yakalar', () => {
    expect(mappingProblem(template.mapping)).toBeNull();
    const items = template.mapping.items!;
    expect(
      mappingProblem({ ...template.mapping, items: { ...items, firstRow: 1 } }),
    ).not.toBeNull();
    expect(
      mappingProblem({ ...template.mapping, fields: [{ row: 2, col: 1, field: 'account.name' }] }),
    ).not.toBeNull();
  });
});
