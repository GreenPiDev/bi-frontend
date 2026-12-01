import { useCallback, useMemo, useState, type MouseEvent } from 'react';
import { useToast } from '../../components/ui/toast-context';
import { tr } from '../../i18n/tr';
import type { GridSelection } from './grid-keyboard';
import type { ColumnMenuItem } from './spreadsheet-column-menu';
import { hiddenColumnRuns, nextVisibleColumn, type HiddenRun } from './spreadsheet-columns';
import { columnLetter, normalizeRange } from './spreadsheet-model';
import { useUpdateHiddenColumnsMutation } from './use-spreadsheets';

interface UseHiddenColumnsOptions {
  spreadsheetId: string;
  sheetId: string;
  hiddenCols: number[];
  cols: number;
  canEdit: boolean;
  selection: GridSelection;
  onSelectionChange: (selection: GridSelection) => void;
}

interface MenuState {
  x: number;
  y: number;
  col: number;
}

function range(start: number, end: number): number[] {
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

/** Herkes icin ortak sutun gizleme: sag tik menusu, "goster" isaretcileri, tumunu goster. */
export function useHiddenColumns(options: UseHiddenColumnsOptions) {
  const { hiddenCols, cols, selection, onSelectionChange } = options;
  const toast = useToast();
  const { mutate } = useUpdateHiddenColumnsMutation(options.spreadsheetId, options.sheetId);
  const hiddenSet = useMemo(() => new Set(hiddenCols), [hiddenCols]);
  const runs = useMemo(() => hiddenColumnRuns(hiddenCols), [hiddenCols]);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);

  function update(targetCols: number[], hidden: boolean) {
    if (targetCols.length === 0) return;
    mutate(
      { cols: targetCols, hidden },
      { onError: () => toast.error(tr.spreadsheets.grid.hiddenError) },
    );
  }

  function hide(targetCols: number[]) {
    const next = new Set([...hiddenSet, ...targetCols]);
    const isHidden = (col: number) => next.has(col);
    // Tum sutunlar gizlenirse izgarada secilebilecek hucre kalmaz.
    if (range(0, cols - 1).every(isHidden)) return;
    update(targetCols, true);
    const { row, col } = selection.focus;
    if (!isHidden(col)) return;
    const target =
      nextVisibleColumn(col, 1, cols, isHidden) ?? nextVisibleColumn(col, -1, cols, isHidden);
    if (target !== null)
      onSelectionChange({ anchor: { row, col: target }, focus: { row, col: target } });
  }

  function menuItems(col: number): ColumnMenuItem[] {
    const sel = normalizeRange(selection.anchor, selection.focus);
    const multi = sel.right > sel.left && col >= sel.left && col <= sel.right;
    const targets = multi ? range(sel.left, sel.right).filter((c) => !hiddenSet.has(c)) : [col];
    const items: ColumnMenuItem[] = [
      {
        label: multi
          ? tr.spreadsheets.grid.hideColumns(targets.length)
          : tr.spreadsheets.grid.hideColumn(columnLetter(col)),
        onSelect: () => hide(targets),
      },
    ];
    const adjacent = runs.filter((run) => run.end === col - 1 || run.start === col + 1);
    if (adjacent.length > 0) {
      items.push({
        label: tr.spreadsheets.grid.showAdjacent,
        onSelect: () =>
          update(
            adjacent.flatMap((run) => range(run.start, run.end)),
            false,
          ),
      });
    }
    return items;
  }

  return {
    hiddenSet,
    runs,
    hiddenCount: hiddenCols.length,
    menu: menu ? { ...menu, items: menuItems(menu.col) } : null,
    closeMenu,
    openMenu: options.canEdit
      ? (col: number, event: MouseEvent<HTMLDivElement>) => {
          event.preventDefault();
          setMenu({ x: event.clientX, y: event.clientY, col });
        }
      : undefined,
    showRun: options.canEdit
      ? (run: HiddenRun) => update(range(run.start, run.end), false)
      : undefined,
    showAll: () => update(hiddenCols, false),
  };
}
