import { columnAt } from './spreadsheet-columns';
import { ROW_HEIGHT } from './spreadsheet-grid-cell';

/** Gorunur alanin disinda da birkac satir/sutun cizilir ki hizli kaydirmada bosluk gorunmesin. */
const OVERSCAN = 4;

export function visibleRowRange(offset: number, size: number, count: number) {
  const first = Math.max(0, Math.floor(offset / ROW_HEIGHT) - OVERSCAN);
  const last = Math.min(count - 1, Math.ceil((offset + size) / ROW_HEIGHT) + OVERSCAN);
  return { first, last };
}

export function visibleColRange(offsets: number[], offset: number, size: number, count: number) {
  const first = Math.max(0, columnAt(offsets, offset) - OVERSCAN);
  const last = Math.min(count - 1, columnAt(offsets, offset + size) + OVERSCAN);
  return { first, last };
}
