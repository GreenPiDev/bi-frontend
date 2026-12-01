import { parseCellKey, type CellContent, type CellPosition } from './spreadsheet-model';

/** Turkce buyuk/kucuk harf duyarsiz karsilastirma icin normalize eder. `tr-TR` kucuk
 * harfe cevirince "I" -> "ı" olur; "ISTANBUL" aramasinin "istanbul"u da bulmasi icin
 * noktali/noktasiz i ayrimi aramada yok sayilir. */
export function normalizeSearchText(text: string): string {
  return text.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i');
}

/**
 * Acik sayfada, ekranda gorunen degere (taslak varsa taslak, yoksa kayitli deger) gore
 * eslesen hucreleri satir-oncelikli sirayla (A1, B1, ..., A2) dondurur.
 */
export function findMatchingCells(
  serverCells: ReadonlyMap<string, CellContent>,
  drafts: ReadonlyMap<string, { content: CellContent }>,
  query: string,
): CellPosition[] {
  const needle = normalizeSearchText(query.trim());
  if (!needle) return [];
  const matches: CellPosition[] = [];
  const check = (key: string, value: string | null) => {
    if (value && normalizeSearchText(value).includes(needle)) matches.push(parseCellKey(key));
  };
  for (const [key, cell] of serverCells) {
    if (!drafts.has(key)) check(key, cell.value);
  }
  for (const [key, draft] of drafts) check(key, draft.content.value);
  return matches.sort((a, b) => a.row - b.row || a.col - b.col);
}
