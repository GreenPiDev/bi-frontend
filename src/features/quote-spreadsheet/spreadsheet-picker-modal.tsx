import { FileSpreadsheet, Search } from 'lucide-react';
import { useState } from 'react';
import { Modal } from '../../components/ui/modal';
import { Pagination } from '../../components/ui/table';
import type { SpreadsheetSummary } from '../../lib/api';
import { useDebouncedValue } from '../../lib/use-debounced-value';
import { tr } from '../../i18n/tr';
import { useSpreadsheetsQuery } from '../spreadsheets/use-spreadsheets';

const PAGE_SIZE = 10;
const dateFormatter = new Intl.DateTimeFormat('tr-TR');

interface SpreadsheetPickerModalProps {
  onSelect: (spreadsheet: SpreadsheetSummary) => void;
  onClose: () => void;
}

/** "Excel'den İçe Aktar > Kayıtlı e-tablolardan seç": sistemdeki e-tablolar, ada gore arama. */
export function SpreadsheetPickerModal({ onSelect, onClose }: SpreadsheetPickerModalProps) {
  const texts = tr.quoteSpreadsheet.picker;
  const [page, setPage] = useState(1);
  const [qInput, setQInput] = useState('');
  const q = useDebouncedValue(qInput.trim());
  const query = useSpreadsheetsQuery({ page, pageSize: PAGE_SIZE, q: q || undefined });
  const data = query.data;

  return (
    <Modal title={texts.title} subtitle={texts.subtitle} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <div className="relative">
          <Search
            size={16}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-app-muted"
          />
          <input
            type="search"
            autoFocus
            value={qInput}
            onChange={(event) => {
              setPage(1);
              setQInput(event.target.value);
            }}
            placeholder={texts.searchPlaceholder}
            className="w-full rounded-lg border border-app-border bg-app-surface py-2.5 pr-3 pl-9 text-sm text-app-text outline-none focus:border-app-primary"
          />
        </div>

        {query.isPending ? (
          <p className="py-8 text-center text-sm text-app-muted">{tr.spreadsheets.loading}</p>
        ) : query.isError ? (
          <p className="py-8 text-center text-sm text-app-danger">{texts.loadError}</p>
        ) : !data || data.data.length === 0 ? (
          <p className="py-8 text-center text-sm text-app-muted">
            {q ? texts.noResults : texts.empty}
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-app-border rounded-lg border border-app-border">
            {data.data.map((spreadsheet) => (
              <li key={spreadsheet.id}>
                <button
                  type="button"
                  onClick={() => onSelect(spreadsheet)}
                  className="flex w-full cursor-pointer items-start gap-3 px-3 py-2.5 text-left hover:bg-app-bg-muted"
                >
                  <FileSpreadsheet size={18} className="mt-0.5 shrink-0 text-app-success" />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-semibold text-app-text">
                      {spreadsheet.name}
                    </span>
                    <span className="truncate text-xs text-app-muted">
                      {texts.meta(
                        spreadsheet.originalFileName,
                        spreadsheet.sheetCount,
                        dateFormatter.format(new Date(spreadsheet.updatedAt)),
                      )}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {data && data.meta.totalPages > 1 && (
          <Pagination
            page={data.meta.page}
            totalPages={data.meta.totalPages}
            total={data.meta.total}
            onPageChange={setPage}
            onPrevious={() => setPage((p) => p - 1)}
            onNext={() => setPage((p) => p + 1)}
          />
        )}
      </div>
    </Modal>
  );
}
