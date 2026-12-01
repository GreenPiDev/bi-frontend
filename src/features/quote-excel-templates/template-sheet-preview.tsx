import { clsx } from 'clsx';
import { ImageIcon } from 'lucide-react';
import { type CSSProperties, useMemo } from 'react';
import type { QuoteExcelSheetPreview, QuoteExcelTemplateMapping } from '../../lib/api';
import { tr } from '../../i18n/tr';
import { columnLetter } from '../spreadsheets/spreadsheet-model';
import { CELL_FLAG } from './quote-excel-template-model';

interface TemplateSheetPreviewProps {
  sheet: QuoteExcelSheetPreview;
  mapping: QuoteExcelTemplateMapping;
  selected: { row: number; col: number } | null;
  onSelect: (row: number, col: number) => void;
}

const texts = tr.quoteExcelTemplates;
const GRID = '1px solid #e5e7eb';
// Gorsel kutulari sayfanin A1 kosesine gore px - satir no sutunu ve harf basligi kadar kaydirilir.
const ROW_HEADER_WIDTH = 36;
const COL_HEADER_HEIGHT = 20;
const LINE = '1px solid #334155';

function borderStyle(flags: number): CSSProperties {
  return {
    borderTop: flags & CELL_FLAG.borderTop ? LINE : GRID,
    borderRight: flags & CELL_FLAG.borderRight ? LINE : GRID,
    borderBottom: flags & CELL_FLAG.borderBottom ? LINE : GRID,
    borderLeft: flags & CELL_FLAG.borderLeft ? LINE : GRID,
  };
}

/** Yuklenen Excel sablonunun salt-okunur gorunumu (birlesik hucre, kenarlik, kalin,
 * zemin rengi). Hucreye tiklanir; eslenen alanlar ve kalem bolgesi renkle isaretlenir. */
export function TemplateSheetPreview({
  sheet,
  mapping,
  selected,
  onSelect,
}: TemplateSheetPreviewProps) {
  const layout = useMemo(() => {
    const cells = new Map(sheet.cells.map((cell) => [`${cell[0]}:${cell[1]}`, cell]));
    const spans = new Map(
      sheet.merges.map(([t, l, b, r]) => [`${t}:${l}`, { rows: b - t + 1, cols: r - l + 1 }]),
    );
    const covered = new Set<string>();
    for (const [t, l, b, r] of sheet.merges) {
      for (let row = t; row <= b; row++) {
        for (let col = l; col <= r; col++) if (row !== t || col !== l) covered.add(`${row}:${col}`);
      }
    }
    // Gorselin sol ust kosesini iceren (birlesik bloksa ana) hucre.
    const imageCells = new Set(
      sheet.images.map(([t, l]) => {
        const merge = sheet.merges.find(
          ([mt, ml, mb, mr]) => t >= mt && t <= mb && l >= ml && l <= mr,
        );
        return merge ? `${merge[0]}:${merge[1]}` : `${t}:${l}`;
      }),
    );
    return { cells, spans, covered, imageCells };
  }, [sheet]);

  const hasImageData = (sheet.imageBoxes?.length ?? 0) > 0;
  const fieldAt = new Map(mapping.fields.map((f) => [`${f.row}:${f.col}`, f.field]));
  const items = mapping.items;
  const itemCols = new Set(items?.columns.map((c) => c.col) ?? []);

  return (
    <div className="overflow-auto rounded-lg border border-app-border bg-white">
      <div className="relative w-max">
        <table
          className="border-collapse text-[11px] text-slate-900"
          style={{ tableLayout: 'fixed' }}
        >
          <colgroup>
            <col style={{ width: ROW_HEADER_WIDTH }} />
            {sheet.colWidths.map((width, col) => (
              <col key={col} style={{ width }} />
            ))}
          </colgroup>
          <thead>
            <tr style={{ height: COL_HEADER_HEIGHT }}>
              <th className="sticky top-0 z-10 bg-slate-100" />
              {sheet.colWidths.map((_, col) => (
                <th
                  key={col}
                  className="sticky top-0 z-10 bg-slate-100 py-0.5 text-[10px] font-medium text-slate-500"
                >
                  {columnLetter(col)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sheet.rowHeights.map((height, row) => {
              const isHeader = items?.headerRow === row;
              const isItem = items !== null && row >= items.firstRow && row <= items.lastRow;
              return (
                <tr key={row} style={{ height }}>
                  <th className="bg-slate-100 text-[10px] font-medium text-slate-500">{row + 1}</th>
                  {sheet.colWidths.map((_, col) => {
                    const key = `${row}:${col}`;
                    if (layout.covered.has(key)) return null;
                    const [, , text = '', flags = 0, bg = null] = layout.cells.get(key) ?? [];
                    const span = layout.spans.get(key);
                    const field = fieldAt.get(key);
                    const isSelected = selected?.row === row && selected.col === col;
                    const tint = field
                      ? '#dbeafe'
                      : isHeader && itemCols.has(col)
                        ? '#fef3c7'
                        : isItem && itemCols.has(col)
                          ? '#dcfce7'
                          : (bg ?? undefined);
                    return (
                      <td
                        key={col}
                        rowSpan={span?.rows}
                        colSpan={span?.cols}
                        onClick={() => onSelect(row, col)}
                        title={field ? texts.fields[field] : undefined}
                        style={{ ...borderStyle(flags), backgroundColor: tint }}
                        className={clsx(
                          'cursor-pointer overflow-hidden px-1 align-middle whitespace-nowrap hover:bg-sky-50',
                          flags & CELL_FLAG.bold && 'font-bold',
                          flags & CELL_FLAG.alignCenter && 'text-center',
                          flags & CELL_FLAG.alignRight && 'text-right',
                          flags & CELL_FLAG.formula && 'font-mono text-[10px] text-slate-500',
                          isSelected && 'outline-2 -outline-offset-2 outline-app-primary',
                        )}
                      >
                        {field ? (
                          <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            {texts.fields[field]}
                          </span>
                        ) : layout.imageCells.has(key) && !text && !hasImageData ? (
                          <span className="inline-flex items-center gap-1 text-slate-400">
                            <ImageIcon size={14} /> {texts.mapping.imagePlaceholder}
                          </span>
                        ) : (
                          text
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
        {sheet.imageBoxes?.map((image, index) => (
          <img
            key={index}
            src={image.src}
            alt=""
            className="pointer-events-none absolute object-fill"
            style={{
              left: ROW_HEADER_WIDTH + image.x,
              top: COL_HEADER_HEIGHT + image.y,
              width: image.width,
              height: image.height,
            }}
          />
        ))}
      </div>
    </div>
  );
}
