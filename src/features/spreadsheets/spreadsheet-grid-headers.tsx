import { useEffect, useRef, type MouseEvent } from 'react';
import { tr } from '../../i18n/tr';
import { HEADER_HEIGHT, ROW_HEADER_WIDTH, ROW_HEIGHT } from './spreadsheet-grid-cell';
import { clampColWidth, type ColumnLayout, type HiddenRun } from './spreadsheet-columns';
import { columnLetter } from './spreadsheet-model';

const ACTIVE_CLASS = 'bg-app-brand/15 text-app-brand';
const HANDLE_WIDTH = 8;

export interface GridHiddenColumns {
  set: ReadonlySet<number>;
  runs: HiddenRun[];
  onShowRun?: (run: HiddenRun) => void;
  onContextMenu?: (col: number, event: MouseEvent<HTMLDivElement>) => void;
}
const MARKER_WIDTH = 12;

interface ColumnHeadersProps {
  first: number;
  last: number;
  layout: ColumnLayout;
  activeLeft: number;
  activeRight: number;
  scrollLeft: number;
  canResize: boolean;
  /** Surukleme sirasinda canli onizleme (null = onizlemeyi kaldir). */
  onResizePreview: (col: number, width: number | null) => void;
  onResizeCommit: (col: number, width: number) => void;
  onAutoFit: (col: number) => void;
  /** Gizli sutun gruplari - her grubun yerinde bir "goster" isaretcisi cizilir. */
  hiddenRuns: HiddenRun[];
  /** Verilmezse (salt okunur) isaretci tiklanamaz, sadece bilgi verir. */
  onShowRun?: (run: HiddenRun) => void;
  onContextMenu?: (col: number, event: MouseEvent<HTMLDivElement>) => void;
}

function runLabel(run: HiddenRun): string {
  return run.start === run.end
    ? columnLetter(run.start)
    : `${columnLetter(run.start)}–${columnLetter(run.end)}`;
}

/** Excel'deki gizli sutun izi: iki gorunur sutunun sinirinda kucuk bir cift cizgi. */
function HiddenRunMarker({
  run,
  left,
  onShow,
}: {
  run: HiddenRun;
  left: number;
  onShow?: (run: HiddenRun) => void;
}) {
  const label = runLabel(run);
  const className =
    'absolute z-20 flex items-center justify-center gap-px rounded-sm border border-app-brand/60 bg-app-surface';
  const style = { left: left - MARKER_WIDTH / 2, top: 6, width: MARKER_WIDTH, height: 16 };
  const bars = (
    <>
      <span className="h-2.5 w-px bg-app-brand" />
      <span className="h-2.5 w-px bg-app-brand" />
    </>
  );
  if (!onShow) {
    return (
      <span title={tr.spreadsheets.grid.hiddenColumns(label)} className={className} style={style}>
        {bars}
      </span>
    );
  }
  return (
    <button
      type="button"
      aria-label={tr.spreadsheets.grid.showHiddenColumns(label)}
      title={tr.spreadsheets.grid.showHiddenColumns(label)}
      data-show-hidden={run.start}
      onMouseDown={(event) => event.stopPropagation()}
      onClick={() => onShow(run)}
      className={`${className} cursor-pointer hover:bg-app-brand/15`}
      style={style}
    >
      {bars}
    </button>
  );
}

/**
 * Sutun basliklari + Excel'deki gibi sag kenardan genislik ayarlama: surukle =
 * istenen genislik, cift tikla = en uzun degere sigdir.
 */
export function ColumnHeaders(props: ColumnHeadersProps) {
  const { first, last, layout, activeLeft, activeRight, scrollLeft, canResize } = props;
  const cleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanupRef.current?.(), []);

  function startResize(event: MouseEvent<HTMLDivElement>, col: number) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth = layout.widths[col];
    let width = startWidth;
    const onMove = (move: globalThis.MouseEvent) => {
      width = clampColWidth(startWidth + move.clientX - startX);
      props.onResizePreview(col, width);
    };
    const onUp = () => {
      cleanup();
      if (width !== startWidth) props.onResizeCommit(col, width);
      props.onResizePreview(col, null);
    };
    const cleanup = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      document.body.style.cursor = '';
      cleanupRef.current = null;
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    document.body.style.cursor = 'col-resize';
    cleanupRef.current = cleanup;
  }

  const headers = [];
  for (let col = first; col <= last; col++) {
    if (layout.widths[col] === 0) continue;
    const active = col >= activeLeft && col <= activeRight;
    headers.push(
      <div
        key={col}
        data-col-header={col}
        onContextMenu={(event) => props.onContextMenu?.(col, event)}
        className={`absolute top-0 border-r border-app-border text-center text-xs leading-[28px] font-semibold ${active ? ACTIVE_CLASS : 'text-app-muted'}`}
        style={{ left: layout.offsets[col], width: layout.widths[col], height: HEADER_HEIGHT }}
      >
        {columnLetter(col)}
      </div>,
    );
    if (canResize) {
      headers.push(
        <div
          key={`resize-${col}`}
          role="separator"
          aria-orientation="vertical"
          aria-label={tr.spreadsheets.grid.resizeColumn(columnLetter(col))}
          title={tr.spreadsheets.grid.resizeHint}
          data-col-resize={col}
          onMouseDown={(event) => startResize(event, col)}
          onDoubleClick={() => props.onAutoFit(col)}
          className="absolute top-0 z-10 cursor-col-resize hover:bg-app-brand/40"
          style={{
            left: layout.offsets[col + 1] - HANDLE_WIDTH / 2,
            width: HANDLE_WIDTH,
            height: HEADER_HEIGHT,
          }}
        />,
      );
    }
  }

  return (
    <div
      className="absolute top-0 right-0 z-10 overflow-hidden border-b border-app-border bg-app-bg"
      style={{ left: ROW_HEADER_WIDTH, height: HEADER_HEIGHT }}
    >
      <div className="relative" style={{ transform: `translateX(${-scrollLeft}px)` }}>
        {headers}
        {props.hiddenRuns.map((run) => (
          <HiddenRunMarker
            key={run.start}
            run={run}
            left={layout.offsets[run.start] ?? 0}
            onShow={props.onShowRun}
          />
        ))}
      </div>
    </div>
  );
}

interface RowHeadersProps {
  first: number;
  last: number;
  activeTop: number;
  activeBottom: number;
  scrollTop: number;
}

export function RowHeaders({ first, last, activeTop, activeBottom, scrollTop }: RowHeadersProps) {
  const headers = [];
  for (let row = first; row <= last; row++) {
    const active = row >= activeTop && row <= activeBottom;
    headers.push(
      <div
        key={row}
        className={`absolute left-0 border-b border-app-border text-center text-xs leading-[28px] font-semibold ${active ? ACTIVE_CLASS : 'text-app-muted'}`}
        style={{ top: row * ROW_HEIGHT, width: ROW_HEADER_WIDTH, height: ROW_HEIGHT }}
      >
        {row + 1}
      </div>,
    );
  }
  return (
    <div
      className="absolute bottom-0 left-0 z-10 overflow-hidden border-r border-app-border bg-app-bg"
      style={{ top: HEADER_HEIGHT, width: ROW_HEADER_WIDTH }}
    >
      <div className="relative" style={{ transform: `translateY(${-scrollTop}px)` }}>
        {headers}
      </div>
    </div>
  );
}
