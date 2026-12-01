import { describe, expect, it } from 'vitest';
import { cellKey, type CellContent } from './spreadsheet-model';
import { findMatchingCells, normalizeSearchText } from './spreadsheet-search';
import { pickMatch } from './use-spreadsheet-search';

function cell(value: string | null): CellContent {
  return { value, bgColor: null, fontColor: null };
}

describe('normalizeSearchText', () => {
  it('ignores Turkish dotted/dotless i and case', () => {
    expect(normalizeSearchText('İSTANBUL')).toBe(normalizeSearchText('istanbul'));
    expect(normalizeSearchText('ISPARTA')).toBe(normalizeSearchText('ısparta'));
    expect(normalizeSearchText('ÇAĞRI')).toBe('çağri');
  });
});

describe('findMatchingCells', () => {
  const server = new Map<string, CellContent>([
    [cellKey(2, 0), cell('İstanbul Şube')],
    [cellKey(0, 1), cell('ANKARA')],
    [cellKey(0, 0), cell('istanbul merkez')],
    [cellKey(1, 0), cell('İzmir')],
  ]);

  it('returns matches in row-major order, case-insensitive', () => {
    expect(findMatchingCells(server, new Map(), 'ISTANBUL')).toEqual([
      { row: 0, col: 0 },
      { row: 2, col: 0 },
    ]);
  });

  it('returns nothing for a blank query', () => {
    expect(findMatchingCells(server, new Map(), '   ')).toEqual([]);
  });

  it('searches draft values instead of the saved value', () => {
    const drafts = new Map([
      [cellKey(0, 0), { content: cell('Bursa') }],
      [cellKey(5, 3), { content: cell('İstanbul yeni') }],
    ]);
    expect(findMatchingCells(server, drafts, 'istanbul')).toEqual([
      { row: 2, col: 0 },
      { row: 5, col: 3 },
    ]);
  });
});

describe('pickMatch', () => {
  const matches = [
    { row: 0, col: 2 },
    { row: 3, col: 0 },
    { row: 7, col: 1 },
  ];

  it('moves to the next match after the active cell and wraps around', () => {
    expect(pickMatch(matches, { row: 1, col: 0 }, 1)).toEqual({ row: 3, col: 0 });
    expect(pickMatch(matches, { row: 7, col: 1 }, 1)).toEqual({ row: 0, col: 2 });
  });

  it('moves to the previous match and wraps around', () => {
    expect(pickMatch(matches, { row: 3, col: 0 }, -1)).toEqual({ row: 0, col: 2 });
    expect(pickMatch(matches, { row: 0, col: 2 }, -1)).toEqual({ row: 7, col: 1 });
  });

  it('stays on the active cell when inclusive and it matches', () => {
    expect(pickMatch(matches, { row: 3, col: 0 }, 1, true)).toEqual({ row: 3, col: 0 });
  });

  it('returns undefined when there are no matches', () => {
    expect(pickMatch([], { row: 0, col: 0 }, 1)).toBeUndefined();
  });
});
