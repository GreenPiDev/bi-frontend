import { useMemo, useState } from 'react';
import { cellKey, type CellContent, type CellPosition } from './spreadsheet-model';
import { findMatchingCells } from './spreadsheet-search';

function compare(a: CellPosition, b: CellPosition): number {
  return a.row - b.row || a.col - b.col;
}

/** Excel'deki gibi aktif hucreye gore sonraki/onceki eslesme; sona gelince basa sarar.
 * `inclusive` ile aktif hucre de eslesiyorsa yerinde kalinir (yazarken atlama olmasin). */
export function pickMatch(
  matches: CellPosition[],
  from: CellPosition,
  direction: 1 | -1,
  inclusive = false,
): CellPosition | undefined {
  if (matches.length === 0) return undefined;
  if (direction === 1) {
    return (
      matches.find((m) => (inclusive ? compare(m, from) >= 0 : compare(m, from) > 0)) ?? matches[0]
    );
  }
  for (let i = matches.length - 1; i >= 0; i--) {
    if (compare(matches[i], from) < 0) return matches[i];
  }
  return matches[matches.length - 1];
}

interface UseSpreadsheetSearchOptions {
  serverCells: ReadonlyMap<string, CellContent>;
  drafts: ReadonlyMap<string, { content: CellContent }>;
  activeCell: CellPosition;
  /** Gizli sutunlardaki eslesmeler atlanir (gidilecek gorunur hucre yok). */
  hiddenCols: ReadonlySet<number>;
  onSelectCell: (cell: CellPosition) => void;
}

export function useSpreadsheetSearch({
  serverCells,
  drafts,
  activeCell,
  hiddenCols,
  onSelectCell,
}: UseSpreadsheetSearchOptions) {
  const visibleMatches = (text: string) =>
    findMatchingCells(serverCells, drafts, text).filter((m) => !hiddenCols.has(m.col));
  const [query, setQueryState] = useState('');
  const matches = useMemo(
    () => findMatchingCells(serverCells, drafts, query).filter((m) => !hiddenCols.has(m.col)),
    [serverCells, drafts, query, hiddenCols],
  );
  const matchKeys = useMemo(() => new Set(matches.map((m) => cellKey(m.row, m.col))), [matches]);
  const activeIndex = matches.findIndex((m) => compare(m, activeCell) === 0);

  function setQuery(next: string) {
    setQueryState(next);
    const target = pickMatch(visibleMatches(next), activeCell, 1, true);
    if (target) onSelectCell(target);
  }

  function go(direction: 1 | -1) {
    const target = pickMatch(matches, activeCell, direction);
    if (target) onSelectCell(target);
  }

  return {
    query,
    setQuery,
    matchCount: matches.length,
    activeIndex,
    matchKeys,
    next: () => go(1),
    previous: () => go(-1),
  };
}

export type SpreadsheetSearch = ReturnType<typeof useSpreadsheetSearch>;
