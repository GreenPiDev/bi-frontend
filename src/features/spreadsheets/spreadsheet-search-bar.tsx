import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { tr } from '../../i18n/tr';
import type { SpreadsheetSearch } from './use-spreadsheet-search';

const ICON_BUTTON =
  'rounded p-1 text-app-muted hover:bg-app-bg hover:text-app-text disabled:pointer-events-none disabled:opacity-40';

/** Acik sayfada Excel'deki "Bul" (Ctrl+F) karsiligi. */
export function SpreadsheetSearchBar({ search }: { search: SpreadsheetSearch }) {
  const { query, matchCount, activeIndex } = search;
  const inputRef = useRef<HTMLInputElement>(null);

  // Ctrl+F / Cmd+F tarayicinin kendi aramasi yerine bu kutuyu acar.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);
  const hasQuery = query.trim() !== '';
  const status = !hasQuery
    ? null
    : matchCount === 0
      ? tr.spreadsheets.search.noResults
      : activeIndex >= 0
        ? tr.spreadsheets.search.counter(activeIndex + 1, matchCount)
        : tr.spreadsheets.search.total(matchCount);

  return (
    <div className="flex h-9 items-center gap-1 rounded-lg border border-app-border bg-app-surface pr-1 pl-2.5 focus-within:border-app-primary">
      <Search size={16} className="shrink-0 text-app-muted" />
      <input
        ref={inputRef}
        type="text"
        value={query}
        aria-label={tr.spreadsheets.search.placeholder}
        placeholder={tr.spreadsheets.search.placeholder}
        onChange={(event) => search.setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (event.key === 'ArrowUp' || (event.key === 'Enter' && event.shiftKey)) {
              search.previous();
            } else {
              search.next();
            }
          } else if (event.key === 'Escape') {
            search.setQuery('');
            event.currentTarget.blur();
          }
        }}
        className="w-44 bg-transparent px-1 text-sm text-app-text outline-none"
      />
      {status && (
        <span
          aria-live="polite"
          className={
            matchCount === 0
              ? 'text-xs whitespace-nowrap text-app-danger'
              : 'text-xs whitespace-nowrap text-app-muted'
          }
        >
          {status}
        </span>
      )}
      <button
        type="button"
        aria-label={tr.spreadsheets.search.previous}
        title={tr.spreadsheets.search.previous}
        disabled={matchCount === 0}
        onClick={() => search.previous()}
        className={ICON_BUTTON}
      >
        <ChevronUp size={16} />
      </button>
      <button
        type="button"
        aria-label={tr.spreadsheets.search.next}
        title={tr.spreadsheets.search.next}
        disabled={matchCount === 0}
        onClick={() => search.next()}
        className={ICON_BUTTON}
      >
        <ChevronDown size={16} />
      </button>
      {hasQuery && (
        <button
          type="button"
          aria-label={tr.spreadsheets.search.clear}
          title={tr.spreadsheets.search.clear}
          onClick={() => search.setQuery('')}
          className={ICON_BUTTON}
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}
