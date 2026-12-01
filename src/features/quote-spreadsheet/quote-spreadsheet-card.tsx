import type { ReactNode } from 'react';
import { Info } from 'lucide-react';
import { Select } from '../../components/ui/select';
import type { QuoteSpreadsheet } from '../../lib/api';
import { tr } from '../../i18n/tr';
import { QuoteSpreadsheetEditor } from './quote-spreadsheet-editor';
import { quoteSheetLimitError } from './quote-spreadsheet-model';
import type { QuoteSheetSource } from './use-quote-sheet-source';

interface QuoteSpreadsheetCardProps {
  /** Olusturma modunda kaynak e-tablo; duzenlemede verilmez (teklifin kendi kopyasi). */
  source?: QuoteSheetSource;
  value: QuoteSpreadsheet | null;
  onChange: (next: QuoteSpreadsheet) => void;
  /** Sayfa secimi degisince duzenlenmis kopya atilir, yeni sayfadan bastan uretilir. */
  onSheetChange?: (sheetId: string) => void;
  /** Sistem ici tutar alanlari (react-hook-form'a sayfada baglanir). */
  totalsSlot: ReactNode;
  /** Verilirse baslikta "Excel tablosunu kaldır" gosterilir (urun secimine donus). */
  onRemove?: () => void;
  /** Kaynak etiketi yerine gosterilecek metin (ör. musteri Excel sablonu adi). */
  sourceText?: string;
}

const texts = tr.quoteSpreadsheet;

/** "Teklife dök": /teklifler/yeni'de urun listesi karti yerine gosterilen Excel tablosu. */
export function QuoteSpreadsheetCard(props: QuoteSpreadsheetCardProps) {
  const { source, value, onChange, onSheetChange, totalsSlot, onRemove, sourceText } = props;
  const limitError = value ? quoteSheetLimitError(value) : null;
  const hiddenCount = source?.sheet?.hiddenCols.length ?? 0;

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-app-border bg-app-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-app-text">{texts.title}</h2>
        <div className="flex flex-wrap items-center gap-3">
          {value && (
            <span className="text-xs text-app-muted">
              {sourceText ?? texts.sourceLabel(`${value.sourceName} / ${value.sheetName}`)}
            </span>
          )}
          {onRemove && (
            <button
              type="button"
              title={texts.removeHint}
              onClick={onRemove}
              className="text-xs font-semibold text-app-danger hover:underline"
            >
              {texts.removeButton}
            </button>
          )}
        </div>
      </div>

      {source && source.sheets.length > 1 && (
        <div className="flex flex-col gap-2">
          <Select
            label={texts.sheetLabel}
            options={source.sheets.map((s) => ({ value: s.id, label: s.name }))}
            value={source.sheet?.id ?? ''}
            onChange={(event) => onSheetChange?.(event.target.value)}
          />
          <p className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
            <Info size={14} className="mt-0.5 shrink-0" />
            {texts.singleSheetHint}
          </p>
        </div>
      )}

      {hiddenCount > 0 && (
        <p className="text-xs text-app-muted">{texts.hiddenColumnsNote(hiddenCount)}</p>
      )}

      {source?.isLoading ? (
        <p className="py-10 text-center text-sm text-app-muted">{texts.loading}</p>
      ) : source?.isError ? (
        <p className="py-10 text-center text-sm text-app-danger">{texts.loadError}</p>
      ) : value ? (
        <>
          <p className="text-xs text-app-muted">{texts.editHint}</p>
          <QuoteSpreadsheetEditor value={value} onChange={onChange} />
        </>
      ) : null}

      {limitError && <p className="text-sm font-semibold text-app-danger">{limitError}</p>}

      <div className="flex flex-col gap-2 border-t border-app-border pt-4">
        <h3 className="text-sm font-bold text-app-text">{texts.totalsTitle}</h3>
        <p className="text-xs text-app-muted">{texts.totalsHint}</p>
        {totalsSlot}
      </div>
    </div>
  );
}
