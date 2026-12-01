import { Button } from '../../components/ui/button';
import { Modal } from '../../components/ui/modal';
import { tr } from '../../i18n/tr';
import type { QuoteItemImportRowError } from '../../lib/api';

interface QuoteItemImportErrorsModalProps {
  errors: QuoteItemImportRowError[];
  onClose: () => void;
}

/** Excel'den kalem iceri aktarmada satir bazli dogrulama hatalari. */
export function QuoteItemImportErrorsModal({ errors, onClose }: QuoteItemImportErrorsModalProps) {
  const texts = tr.crm.quotes.form.excelImport;
  return (
    <Modal
      title={texts.rowErrorsTitle}
      subtitle={texts.rowErrorsHint}
      onClose={onClose}
      footer={
        <Button type="button" onClick={onClose}>
          {texts.close}
        </Button>
      }
    >
      <ul className="flex max-h-96 flex-col gap-2 overflow-y-auto text-sm">
        {errors.map((rowError) => (
          <li key={rowError.row} className="rounded-lg border border-app-border px-3 py-2">
            <span className="font-semibold text-app-text">{texts.rowLabel(rowError.row)}</span>
            <ul className="mt-1 list-disc pl-5 text-app-danger">
              {rowError.messages.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
