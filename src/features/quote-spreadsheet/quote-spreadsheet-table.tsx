import clsx from 'clsx';
import type { QuoteSpreadsheet } from '../../lib/api';
import { fitColumnPercents, minColumnWidth } from './quote-sheet-column-widths';
import { quoteSheetMatrix, visibleQuoteSheetColumns } from './quote-spreadsheet-model';

interface QuoteSpreadsheetTableProps {
  sheet: QuoteSpreadsheet;
  isPrintMode: boolean;
  /** Tablonun en dis cercevesi - sadece ekranda; PDF'te (varsayilan) cizilmez. */
  framed?: boolean;
}

// Sayi/tutar gibi gorunen hucreler (1.234,56 / 12% / ₺ 100 / 100 TL) saga yaslanir.
const NUMERIC_PATTERN = /^[-+(]?\s*(₺|\$|€|£)?\s*[\d.,\s]+\s*(₺|TL|TRY|USD|EUR|\$|€|£|%)?\)?$/i;
// "Ara Toplam", "KDV", "Genel Toplam" gibi satirlar Excel'deki toplam blogudur -
// teklif sablonundaki toplam satirlari gibi kalin gosterilir (ekranda ust cizgili).
const SUMMARY_PATTERN =
  /^(ara\s*toplam|genel\s*toplam|toplam|kdv|iskonto|sub\s*total|grand\s*total|total|vat)\b/;

function isNumeric(value: string): boolean {
  return /\d/.test(value) && NUMERIC_PATTERN.test(value.trim());
}

function isSummaryRow(cells: string[]): boolean {
  return cells.some((cell) =>
    SUMMARY_PATTERN.test(cell.trim().toLocaleLowerCase('tr-TR').replace(/ı/g, 'i')),
  );
}

/**
 * Excel tablolu teklifin (Quote.itemsSpreadsheet) detay ve PDF gorunumu: ilk satir
 * standart sablonun tablo basligi renkleriyle baslik, govde sablonun zebra renkleriyle
 * cizilir (CSS degiskenleri --qp-* quote-detail-page.tsx'te tanimli). Sutun genislikleri
 * Excel'deki oranlarla korunur; Excel'deki hucre renkleri bilincli olarak tasinmaz.
 */
export function QuoteSpreadsheetTable({
  sheet,
  isPrintMode,
  framed = !isPrintMode,
}: QuoteSpreadsheetTableProps) {
  // Teklif ekraninda gizlenen sutunlar detay/PDF'te hic cizilmez.
  const visibleCols = visibleQuoteSheetColumns(sheet);
  const widths = visibleCols.map((col) => sheet.colWidths[col] ?? 0);
  const [header = [], ...body] = quoteSheetMatrix(sheet).map((row) =>
    visibleCols.map((col) => row[col]),
  );
  // Excel oranlari korunur ama hicbir sutun en uzun kelimesinden dar olmaz.
  const percents = fitColumnPercents(
    widths,
    header.map((label, col) =>
      minColumnWidth(
        label,
        body.map((row) => row[col]),
      ),
    ),
  );
  const numericCols = header.map((_, col) => {
    const filled = body.map((row) => row[col]).filter((value) => value.trim() !== '');
    return filled.length > 0 && filled.filter(isNumeric).length / filled.length >= 0.6;
  });
  const cellPadding = isPrintMode ? 'px-2 py-1' : 'px-3 py-2';

  return (
    <div className={clsx('overflow-x-auto bg-app-surface', framed && 'border border-app-border')}>
      <table
        className={clsx(
          'w-full table-fixed border-collapse text-left',
          isPrintMode ? 'text-[10px] leading-tight' : 'text-xs',
        )}
      >
        <colgroup>
          {percents.map((_, col) => (
            <col key={col} style={{ width: `${percents[col]}%` }} />
          ))}
        </colgroup>
        <thead
          className={clsx(
            isPrintMode
              ? 'bg-[color:var(--qp-th-bg)] text-[color:var(--qp-th-text)]'
              : 'bg-app-primary text-white',
          )}
        >
          <tr>
            {header.map((value, col) => (
              <th
                key={col}
                className={clsx(
                  cellPadding,
                  'font-semibold [overflow-wrap:normal] [word-break:normal] hyphens-none',
                  numericCols[col] && 'text-right',
                )}
              >
                {value}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((row, index) => {
            const summary = isSummaryRow(row);
            return (
              <tr
                key={index}
                className={clsx(
                  summary && 'font-bold',
                  // Toplam satirlari arasindaki ayirici cizgi sadece ekranda; PDF'te yok.
                  summary && framed && 'border-t border-app-text/40',
                  isPrintMode
                    ? index % 2 === 0
                      ? 'bg-[color:var(--qp-row-odd)]'
                      : 'bg-[color:var(--qp-row-even)]'
                    : index % 2 === 0
                      ? 'bg-app-surface'
                      : 'bg-app-bg',
                )}
              >
                {row.map((value, col) => (
                  <td
                    key={col}
                    className={clsx(
                      cellPadding,
                      'break-words whitespace-pre-wrap text-app-text',
                      (numericCols[col] || (summary && isNumeric(value))) &&
                        'text-right tabular-nums',
                    )}
                  >
                    {value}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
