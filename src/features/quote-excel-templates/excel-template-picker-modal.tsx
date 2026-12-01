import { FileSpreadsheet } from 'lucide-react';
import { Modal } from '../../components/ui/modal';
import type { QuoteExcelTemplateSummary } from '../../lib/api';
import { tr } from '../../i18n/tr';
import { useQuoteExcelTemplatesQuery } from './use-quote-excel-templates';

interface ExcelTemplatePickerModalProps {
  onSelect: (template: QuoteExcelTemplateSummary) => void;
  onClose: () => void;
}

const texts = tr.quoteExcelTemplates.picker;

/** "Excel'den İçe Aktar > Müşteri Excel şablonu kullan": kalem tablosu tanimli sablonlar. */
export function ExcelTemplatePickerModal({ onSelect, onClose }: ExcelTemplatePickerModalProps) {
  const query = useQuoteExcelTemplatesQuery({ pageSize: 100 });
  const ready = (query.data?.data ?? []).filter((template) => template.hasItems);

  return (
    <Modal title={texts.title} subtitle={texts.subtitle} onClose={onClose}>
      {query.isPending ? (
        <p className="py-8 text-center text-sm text-app-muted">{tr.quoteExcelTemplates.loading}</p>
      ) : query.isError ? (
        <p className="py-8 text-center text-sm text-app-danger">{texts.loadError}</p>
      ) : ready.length === 0 ? (
        <p className="py-8 text-center text-sm text-app-muted">{texts.empty}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-app-border rounded-lg border border-app-border">
          {ready.map((template) => (
            <li key={template.id}>
              <button
                type="button"
                onClick={() => onSelect(template)}
                className="flex w-full cursor-pointer items-start gap-3 px-3 py-2.5 text-left hover:bg-app-bg-muted"
              >
                <FileSpreadsheet size={18} className="mt-0.5 shrink-0 text-app-success" />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-semibold text-app-text">
                    {template.name}
                  </span>
                  <span className="truncate text-xs text-app-muted">
                    {template.originalFileName}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
