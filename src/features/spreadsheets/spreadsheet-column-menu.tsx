import { useEffect, useRef } from 'react';
import { tr } from '../../i18n/tr';

export interface ColumnMenuItem {
  label: string;
  onSelect: () => void;
}

interface SpreadsheetColumnMenuProps {
  x: number;
  y: number;
  items: ColumnMenuItem[];
  onClose: () => void;
}

/** Sutun basligina sag tiklayinca acilan kucuk menu (fixed konumlu, imlecin yaninda). */
export function SpreadsheetColumnMenu({ x, y, items, onClose }: SpreadsheetColumnMenuProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.querySelector('button')?.focus();
    function handlePointer(event: MouseEvent) {
      if (!ref.current?.contains(event.target as Node)) onClose();
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('scroll', onClose, true);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('scroll', onClose, true);
      window.removeEventListener('resize', onClose);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={tr.spreadsheets.grid.columnMenuLabel}
      className="fixed z-50 min-w-48 rounded-lg border border-app-border bg-app-surface py-1 shadow-lg"
      style={{ left: x, top: y }}
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          onClick={() => {
            item.onSelect();
            onClose();
          }}
          className="block w-full px-3 py-1.5 text-left text-sm text-app-text hover:bg-app-bg focus:bg-app-bg focus:outline-none"
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
