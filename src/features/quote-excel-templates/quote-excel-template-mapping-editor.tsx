import { X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Select } from '../../components/ui/select';
import { TextField } from '../../components/ui/text-field';
import { useToast } from '../../components/ui/toast-context';
import { tr } from '../../i18n/tr';
import {
  ApiError,
  QUOTE_EXCEL_FIELDS,
  type QuoteExcelField,
  type QuoteExcelTemplateDetail,
  type QuoteExcelTemplateMapping,
} from '../../lib/api';
import { cellAddress, findSheet, mappingProblem } from './quote-excel-template-model';
import { TemplateItemsPanel } from './template-items-panel';
import { TemplateSheetPreview } from './template-sheet-preview';
import { useUpdateQuoteExcelTemplateMutation } from './use-quote-excel-templates';

const texts = tr.quoteExcelTemplates;
const FIELD_OPTIONS = [
  { value: '', label: texts.mapping.fieldNone },
  ...QUOTE_EXCEL_FIELDS.map((field) => ({ value: field, label: texts.fields[field] })),
];

/** Excel sablonu esleme ekrani: solda sablon onizlemesi, sagda secili hucrenin alani ve
 * kalem tablosu. State sablon yuklendiginde bir kez baslatilir (sayfa key ile yeniden kurar). */
export function QuoteExcelTemplateMappingEditor({
  template,
}: {
  template: QuoteExcelTemplateDetail;
}) {
  const toast = useToast();
  const updateMutation = useUpdateQuoteExcelTemplateMutation(template.id);
  const [name, setName] = useState(template.name);
  const [mapping, setMapping] = useState<QuoteExcelTemplateMapping>(template.mapping);
  const [selected, setSelected] = useState<{ row: number; col: number } | null>(null);
  const sheet = findSheet(template, mapping.sheetName) ?? template.preview.sheets[0];
  const problem = mappingProblem(mapping);
  const selectedField = selected
    ? mapping.fields.find((f) => f.row === selected.row && f.col === selected.col)?.field
    : undefined;
  const selectedInItems =
    selected !== null &&
    mapping.items !== null &&
    selected.row >= mapping.items.headerRow &&
    selected.row <= mapping.items.lastRow;

  function setField(value: string) {
    if (!selected) return;
    const rest = mapping.fields.filter((f) => f.row !== selected.row || f.col !== selected.col);
    const next = value ? [...rest, { ...selected, field: value as QuoteExcelField }] : rest;
    setMapping({ ...mapping, fields: next });
  }

  function handleSave() {
    updateMutation.mutate(
      { name: name.trim() || template.name, mapping },
      {
        onSuccess: () => toast.success(texts.mapping.saveSuccess),
        onError: (error) =>
          toast.error(error instanceof ApiError ? error.message : tr.common.unexpectedError),
      },
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-2">
        <p className="text-xs text-app-muted">{texts.mapping.intro}</p>
        <div className="flex flex-wrap gap-3 text-[11px] text-app-muted">
          <span className="flex items-center gap-1">
            <i className="h-3 w-3 rounded bg-blue-100" />
            {texts.mapping.legendField}
          </span>
          <span className="flex items-center gap-1">
            <i className="h-3 w-3 rounded bg-amber-100" />
            {texts.mapping.legendHeader}
          </span>
          <span className="flex items-center gap-1">
            <i className="h-3 w-3 rounded bg-green-100" />
            {texts.mapping.legendItems}
          </span>
        </div>
        <TemplateSheetPreview
          sheet={sheet}
          mapping={mapping}
          selected={selected}
          onSelect={(row, col) => setSelected({ row, col })}
        />
      </div>

      <aside className="flex flex-col gap-4 rounded-lg border border-app-border bg-app-surface p-4 lg:sticky lg:top-4 lg:self-start">
        <TextField
          label={texts.mapping.nameLabel}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        {template.preview.sheets.length > 1 && (
          <Select
            label={texts.mapping.sheetLabel}
            value={mapping.sheetName}
            options={template.preview.sheets.map((s) => ({ value: s.name, label: s.name }))}
            onChange={(event) => {
              setSelected(null);
              setMapping({ sheetName: event.target.value, fields: [], items: null });
            }}
          />
        )}

        <section className="flex flex-col gap-2 border-t border-app-border pt-4">
          <h3 className="text-sm font-bold text-app-text">
            {selected
              ? texts.mapping.selectedCell(cellAddress(selected.row, selected.col))
              : texts.mapping.noCellSelected}
          </h3>
          {selected &&
            (selectedInItems ? (
              <p className="text-xs text-app-muted">{texts.mapping.fieldInsideItems}</p>
            ) : (
              <Select
                label={texts.mapping.fieldLabel}
                value={selectedField ?? ''}
                options={FIELD_OPTIONS}
                onChange={(event) => setField(event.target.value)}
              />
            ))}
        </section>

        <TemplateItemsPanel
          sheet={sheet}
          items={mapping.items}
          selected={selected}
          onChange={(items) => setMapping({ ...mapping, items })}
        />

        <section className="flex flex-col gap-2 border-t border-app-border pt-4">
          <h3 className="text-sm font-bold text-app-text">{texts.mapping.fieldsTitle}</h3>
          {mapping.fields.length === 0 ? (
            <p className="text-xs text-app-muted">{texts.mapping.noFields}</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {mapping.fields.map((f) => (
                <li key={`${f.row}:${f.col}`} className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    className="w-10 text-left text-app-muted hover:underline"
                    onClick={() => setSelected({ row: f.row, col: f.col })}
                  >
                    {cellAddress(f.row, f.col)}
                  </button>
                  <span className="flex-1 font-medium text-app-text">{texts.fields[f.field]}</span>
                  <button
                    type="button"
                    aria-label={texts.mapping.fieldNone}
                    className="text-app-muted hover:text-app-danger"
                    onClick={() =>
                      setMapping({ ...mapping, fields: mapping.fields.filter((x) => x !== f) })
                    }
                  >
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {problem && <p className="text-xs font-semibold text-app-danger">{problem}</p>}
        <Button
          type="button"
          disabled={Boolean(problem) || updateMutation.isPending}
          onClick={handleSave}
        >
          {updateMutation.isPending ? texts.mapping.saving : texts.mapping.save}
        </Button>
      </aside>
    </div>
  );
}
