import type { QuoteExcelItemsMapping, QuoteExcelSheetPreview } from '../../lib/api';
import { Button } from '../../components/ui/button';
import { tr } from '../../i18n/tr';
import { columnLetter } from '../spreadsheets/spreadsheet-model';
import { headerColumns, mergeBottom } from './quote-excel-template-model';

interface TemplateItemsPanelProps {
  sheet: QuoteExcelSheetPreview;
  items: QuoteExcelItemsMapping | null;
  selected: { row: number; col: number } | null;
  onChange: (items: QuoteExcelItemsMapping | null) => void;
}

const texts = tr.quoteExcelTemplates.mapping;
const SMALL = '!px-2.5 !py-1 text-xs';

/** Kalem tablosu: baslik / ilk / son kalem satiri secili hucrenin satirindan alinir,
 * sutunlar baslik satirindaki metinli hucrelerden turetilir. */
export function TemplateItemsPanel({ sheet, items, selected, onChange }: TemplateItemsPanelProps) {
  const columns = items ? headerColumns(sheet, items.headerRow, items.firstRow) : [];
  const chosen = new Set(items?.columns.map((c) => c.col) ?? []);

  function setHeaderRow() {
    if (!selected) return;
    const headerRow = selected.row;
    const firstRow =
      items && items.firstRow > headerRow
        ? items.firstRow
        : mergeBottom(sheet, headerRow, selected.col) + 1;
    const lastRow = Math.max(items?.lastRow ?? firstRow, firstRow);
    const defaults = headerColumns(sheet, headerRow, firstRow).filter((c) => !c.isFormula);
    onChange({
      headerRow,
      firstRow,
      lastRow,
      columns: defaults.map(({ col, label }) => ({ col, label })),
    });
  }

  function setRow(key: 'firstRow' | 'lastRow') {
    if (!selected || !items) return;
    const next = { ...items, [key]: selected.row };
    if (key === 'firstRow' && next.lastRow < next.firstRow) next.lastRow = next.firstRow;
    onChange(next);
  }

  function toggleColumn(col: number, label: string, checked: boolean) {
    if (!items) return;
    const next = checked
      ? [...items.columns, { col, label }].sort((a, b) => a.col - b.col)
      : items.columns.filter((c) => c.col !== col);
    onChange({ ...items, columns: next });
  }

  return (
    <section className="flex flex-col gap-2 border-t border-app-border pt-4">
      <h3 className="text-sm font-bold text-app-text">{texts.itemsTitle}</h3>
      <p className="text-xs text-app-muted">{texts.itemsHint}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="secondary"
          className={SMALL}
          disabled={!selected}
          onClick={setHeaderRow}
        >
          {texts.setHeaderRow}
        </Button>
        <Button
          type="button"
          variant="secondary"
          className={SMALL}
          disabled={!selected || !items}
          onClick={() => setRow('firstRow')}
        >
          {texts.setFirstRow}
        </Button>
        <Button
          type="button"
          variant="secondary"
          className={SMALL}
          disabled={!selected || !items}
          onClick={() => setRow('lastRow')}
        >
          {texts.setLastRow}
        </Button>
      </div>
      <ul className="text-xs text-app-text">
        <li>{texts.headerRowValue(items ? items.headerRow + 1 : null)}</li>
        <li>{texts.firstRowValue(items ? items.firstRow + 1 : null)}</li>
        <li>{texts.lastRowValue(items ? items.lastRow + 1 : null)}</li>
      </ul>

      {items && (
        <>
          <h4 className="mt-1 text-xs font-semibold text-app-text">{texts.columnsTitle}</h4>
          {columns.length === 0 ? (
            <p className="text-xs text-app-muted">{texts.noColumns}</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {columns.map(({ col, label, isFormula }) => (
                <li key={col}>
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-app-text">
                    <input
                      type="checkbox"
                      checked={chosen.has(col)}
                      onChange={(event) => toggleColumn(col, label, event.target.checked)}
                    />
                    <span className="w-6 text-app-muted">{columnLetter(col)}</span>
                    <span className="font-medium">{label}</span>
                    {isFormula && <span className="text-app-muted">({texts.formulaColumn})</span>}
                  </label>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            onClick={() => onChange(null)}
            className="self-start text-xs font-semibold text-app-danger hover:underline"
          >
            {texts.clearItems}
          </button>
        </>
      )}
    </section>
  );
}
