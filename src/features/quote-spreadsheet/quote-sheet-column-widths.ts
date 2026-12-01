/**
 * Excel tablolu teklifin detay/PDF tablosunda sutun genislikleri. Excel'deki oranlar
 * korunur ama her sutun en az en uzun kelimesi kadar genis olur - aksi halde A4'te dar
 * kalan sutunlarda tarayici kelimeyi ortadan boler ("BİRİ-M").
 */

/** PDF'teki tablonun yaklasik genisligi (A4, kenar bosluklari dusulmus) - px. */
const REFERENCE_TABLE_WIDTH = 720;
/** 10px kalin, buyuk harf agirlikli metin icin karakter basina yaklasik genislik. */
const CHAR_PX = 7;
/** Hucre ic boslugu (px-2 x 2) + kucuk pay. */
const CELL_PADDING_PX = 20;
/** Govdedeki cok uzun kelimeler (urun kodu vb.) sutunu sisirmesin - bunlar yine kirilir. */
const MAX_BODY_WORD_CHARS = 12;

function longestWord(value: string): number {
  return value.split(/\s+/).reduce((max, word) => Math.max(max, [...word].length), 0);
}

/** Sutunun kelime bolmeden sigabilecegi en dar genislik (px). */
export function minColumnWidth(header: string, body: string[]): number {
  const bodyChars = Math.min(
    MAX_BODY_WORD_CHARS,
    body.reduce((max, value) => Math.max(max, longestWord(value)), 0),
  );
  return Math.max(longestWord(header), bodyChars, 1) * CHAR_PX + CELL_PADDING_PX;
}

/**
 * Excel genisliklerini referans tablo genisligine olcekler; minimumun altinda kalan
 * sutunlar minimuma cekilir, kalan alan diger sutunlara Excel oranlariyla dagitilir.
 * Yuzde dizisi doner (toplam 100).
 */
export function fitColumnPercents(excelWidths: number[], minWidths: number[]): number[] {
  const count = excelWidths.length;
  if (count === 0) return [];
  const minTotal = minWidths.reduce((sum, w) => sum + w, 0);
  const total = Math.max(REFERENCE_TABLE_WIDTH, minTotal);
  const widths = new Array<number>(count).fill(0);
  const pinned = new Set<number>();

  // Her turda minimumun altina dusen sutunlar sabitlenir, kalan alan yeniden dagitilir.
  for (let pass = 0; pass < count; pass++) {
    const free = excelWidths.map((_, i) => i).filter((i) => !pinned.has(i));
    const freeExcel = free.reduce((sum, i) => sum + Math.max(excelWidths[i], 1), 0);
    const remaining = total - [...pinned].reduce((sum, i) => sum + minWidths[i], 0);
    let changed = false;
    for (const i of free) {
      widths[i] = (Math.max(excelWidths[i], 1) / freeExcel) * remaining;
      if (widths[i] < minWidths[i]) {
        pinned.add(i);
        changed = true;
      }
    }
    for (const i of pinned) widths[i] = minWidths[i];
    if (!changed) break;
  }
  return widths.map((w) => (w / total) * 100);
}
