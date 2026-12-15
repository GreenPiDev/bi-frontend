/**
 * Teklif satırları farklı para birimli ürünler (EUR/USD/TRY) içerebilir (bkz.
 * Product.currency) - bu yüzden her para birimi için ayrı alt toplamlar hesaplanır
 * (subtotal/vatTotal/grandTotal). Kullanıcının seçtiği "teklif para birimi"
 * (Quote.quoteCurrency) ve girdiği kur (Quote.exchangeRates) ile bu alt toplamlar TEK
 * bir genel toplama da çevrilebilir - bkz. convertTotalsToQuoteCurrency. quote-form-page/
 * quote-form-page/quote-detail-page/quotes-list-page'deki aynı hesaplama burada tek
 * yerde toplanır.
 */

import type { QuoteStatus } from './api';
import { tr } from '../i18n/tr';
import { DEFAULT_GROUP_VAT_PCT } from './group-price';

const DEFAULT_GROUP_VAT_PCT_NUMBER = Number(DEFAULT_GROUP_VAT_PCT);

export const QUOTE_STATUS_OPTIONS: { value: QuoteStatus; label: string }[] = (
  ['UNSPECIFIED', 'DRAFT', 'SENT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'REVIZE'] as const
).map((status) => ({ value: status, label: tr.crm.quotes.statusOptions[status] }));

export interface QuoteLineForTotals {
  quantity: number;
  unitPrice: number;
  discountPct: number;
  vatPct: number;
  currency: string;
}

export interface QuoteCurrencyTotals {
  currency: string;
  subtotal: number;
  vatTotal: number;
  grandTotal: number;
}

const formattersByCurrency = new Map<string, Intl.NumberFormat>();

export function formatCurrencyAmount(amount: number, currencyCode: string): string {
  // Bos/eksik currency (orn. eski Redis cache girdisi, migration'dan once serialize
  // edilmis) Intl.NumberFormat'i TypeError ile cokertir - TRY'ye dusulur, sayfa cokmez.
  const code = currencyCode || 'TRY';
  let formatter = formattersByCurrency.get(code);
  if (!formatter) {
    formatter = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: code });
    formattersByCurrency.set(code, formatter);
  }
  return formatter.format(amount);
}

const unitPriceFormattersByCurrency = new Map<string, Intl.NumberFormat>();

/** Birim fiyat gosterimi: kullanicinin girdigi ondaliklar yuvarlanmaz (1,035 -> "₺1,035"),
 * en az 2 basamak gosterilir. Ust sinir DB hassasiyetiyle ayni (Decimal(24,10)). */
export function formatUnitPrice(amount: number, currencyCode: string): string {
  const code = currencyCode || 'TRY';
  let formatter = unitPriceFormattersByCurrency.get(code);
  if (!formatter) {
    formatter = new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 10,
    });
    unitPriceFormattersByCurrency.set(code, formatter);
  }
  return formatter.format(amount);
}

const preciseFormattersByCurrency = new Map<string, Intl.NumberFormat>();

/** formatCurrencyAmount'un en fazla 4 ondalik basamakli hali - teklif maliyet tab'i (WAC
 * birim maliyet gibi kucuk kesirli farklarin 2 basamakta kaybolabilecegi) icin. Sondaki
 * sifirlar gosterilmez (minimumFractionDigits: 0) - tam sayi bir tutar "591 TRY" olarak
 * gorunur, "591,0000 TRY" degil. Diger ekranlardaki standart 2 basamakli para gosterimini
 * etkilemez. */
export function formatCurrencyAmountPrecise(amount: number, currencyCode: string): string {
  const code = currencyCode || 'TRY';
  let formatter = preciseFormattersByCurrency.get(code);
  if (!formatter) {
    formatter = new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: 0,
      maximumFractionDigits: 4,
    });
    preciseFormattersByCurrency.set(code, formatter);
  }
  return formatter.format(amount);
}

export function computeLineTotal(
  line: Pick<QuoteLineForTotals, 'quantity' | 'unitPrice' | 'discountPct' | 'vatPct'>,
): { lineSubtotal: number; lineTotal: number } {
  const lineSubtotal = line.quantity * line.unitPrice * (1 - line.discountPct / 100);
  const lineTotal = lineSubtotal * (1 + line.vatPct / 100);
  return { lineSubtotal, lineTotal };
}

/** Birden fazla para birimi bir arada gosterilirken kullanilacak standart sira - bu
 * listede olmayan (az rastlanan) para birimleri alfabetik olarak sona eklenir. */
const CURRENCY_DISPLAY_ORDER = ['USD', 'EUR', 'TRY'];

function compareCurrenciesForDisplay(a: string, b: string): number {
  const indexA = CURRENCY_DISPLAY_ORDER.indexOf(a);
  const indexB = CURRENCY_DISPLAY_ORDER.indexOf(b);
  if (indexA !== -1 && indexB !== -1) return indexA - indexB;
  if (indexA !== -1) return -1;
  if (indexB !== -1) return 1;
  return a.localeCompare(b);
}

/** Satırları currency'ye göre gruplayıp her grup için ara toplam/KDV/genel toplam
 * döner - sıra, satırlarda görülen para birimlerinden bağımsız, sabit standart bir
 * sıradır (USD, EUR, TRY, sonra alfabetik) - bkz. CURRENCY_DISPLAY_ORDER. */
export function groupQuoteItemTotals(items: QuoteLineForTotals[]): QuoteCurrencyTotals[] {
  const byCurrency = new Map<string, QuoteCurrencyTotals>();
  for (const item of items) {
    const currency = item.currency || 'TRY';
    const { lineSubtotal, lineTotal } = computeLineTotal(item);
    const existing = byCurrency.get(currency) ?? {
      currency,
      subtotal: 0,
      vatTotal: 0,
      grandTotal: 0,
    };
    existing.subtotal += lineSubtotal;
    existing.grandTotal += lineTotal;
    existing.vatTotal = existing.grandTotal - existing.subtotal;
    byCurrency.set(currency, existing);
  }
  return [...byCurrency.values()].sort((a, b) =>
    compareCurrenciesForDisplay(a.currency, b.currency),
  );
}

/** Para birimi bazlı alt toplamları, `rates` (her currency icin "1 currency = ?
 * quoteCurrency") kullanarak TEK bir quoteCurrency toplamına çevirir. quoteCurrency'nin
 * kendisi icin kur gerekmez (1 kabul edilir). Eksik kuru olan bir para birimi varsa
 * (henuz cekilmemis/girilmemis) o grup toplama dahil edilmez - caller
 * `missingRateCurrencies` ile bunu kullanıcıya bildirmeli. */
/** Ad-hoc /teklifler Excel ice aktarma (bkz. docs/VARSAYIMLAR.md) - MANUAL_TOTAL
 * tekliflerde items bos olur, kalem detayi yok, sadece tek bir toplam tutar var. */
export interface QuoteForTotals {
  itemsEntryMode: 'ITEMIZED' | 'MANUAL_TOTAL';
  manualSubtotal: string | null;
  manualVatAmount: string | null;
  manualCurrency: string | null;
  /** Opsiyonel - "Gruba fiyat ataması yap" (bkz. Quote.groupPricingEnabled). */
  groupItemsByProduct?: boolean;
  groupPricingEnabled?: boolean;
  groupPrices?: Record<string, number> | null;
  /** { [groupName]: KDV oranı (%) } - grup fiyatını KDV hariç tutar + KDV olarak
   * ayırmak için (bkz. Quote.groupVatRates). Eksikse DEFAULT_GROUP_VAT_PCT varsayılır. */
  groupVatRates?: Record<string, number> | null;
  quoteCurrency?: string;
  items: {
    quantity: string;
    unitPrice: string;
    discountPct: string;
    vatPct: string;
    currency: string;
    groupName?: string | null;
  }[];
}

/** groupQuoteItemTotals'un MANUAL_TOTAL farkindaligi olan sarmalayicisi - detay/liste/
 * yazdirma ekranlarinin tamami buradan gecer, boylece ikisi arasindaki fark tek yerde
 * yonetilir. */
export function getQuoteCurrencyTotals(quote: QuoteForTotals): QuoteCurrencyTotals[] {
  if (quote.itemsEntryMode === 'MANUAL_TOTAL') {
    const subtotal = Number(quote.manualSubtotal ?? 0);
    const vatTotal = Number(quote.manualVatAmount ?? 0);
    return [
      {
        currency: quote.manualCurrency || 'TRY',
        subtotal,
        vatTotal,
        grandTotal: subtotal + vatTotal,
      },
    ];
  }
  const useGroupPrices = Boolean(quote.groupItemsByProduct && quote.groupPricingEnabled);
  const regularItems = useGroupPrices ? quote.items.filter((item) => !item.groupName) : quote.items;
  const totals = groupQuoteItemTotals(
    regularItems.map((item) => ({
      quantity: Number(item.quantity),
      unitPrice: Number(item.unitPrice),
      discountPct: Number(item.discountPct),
      vatPct: Number(item.vatPct),
      currency: item.currency,
    })),
  );
  if (!useGroupPrices) return totals;
  // Elle fiyatlanan gruplar: girilen tutar KDV dahildir ve teklif para birimindedir.
  // Ara toplam/KDV ayrımı grubun kayıtlı KDV oranıyla geri türetilir.
  const groupNames = new Set(
    quote.items.map((item) => item.groupName).filter((name): name is string => Boolean(name)),
  );
  if (groupNames.size === 0) return totals;
  let groupGross = 0;
  let groupNet = 0;
  for (const name of groupNames) {
    const gross = Number(quote.groupPrices?.[name] ?? 0);
    const vatPct = Number(quote.groupVatRates?.[name] ?? DEFAULT_GROUP_VAT_PCT_NUMBER);
    groupGross += gross;
    groupNet += gross / (1 + (Number.isFinite(vatPct) ? vatPct : 0) / 100);
  }
  const currency = quote.quoteCurrency || 'TRY';
  const existing = totals.find((t) => t.currency === currency);
  if (existing) {
    existing.subtotal += groupNet;
    existing.grandTotal += groupGross;
    existing.vatTotal = existing.grandTotal - existing.subtotal;
  } else {
    totals.push({
      currency,
      subtotal: groupNet,
      vatTotal: groupGross - groupNet,
      grandTotal: groupGross,
    });
    totals.sort((a, b) => compareCurrenciesForDisplay(a.currency, b.currency));
  }
  return totals;
}

export function convertTotalsToQuoteCurrency(
  totals: QuoteCurrencyTotals[],
  quoteCurrency: string,
  rates: Record<string, number>,
): { grandTotal: number; missingRateCurrencies: string[] } {
  let grandTotal = 0;
  const missingRateCurrencies: string[] = [];
  for (const total of totals) {
    if (total.currency === quoteCurrency) {
      grandTotal += total.grandTotal;
      continue;
    }
    const rate = rates[total.currency];
    if (rate === undefined) {
      missingRateCurrencies.push(total.currency);
      continue;
    }
    grandTotal += total.grandTotal * rate;
  }
  return { grandTotal, missingRateCurrencies };
}

export interface QuoteCostRow {
  itemId: string;
  productName: string;
  quantity: number;
  currency: string;
  unitPrice: number;
  unitCost: number;
  /** Iskonto/KDV oncesi ham tutar: miktar * birim fiyat. */
  grossAmount: number;
  lineTotal: number;
  discountPct: number;
  discountAmount: number;
  /** Iskonto dustukten sonraki, KDV haric net satis tutari: grossAmount - discountAmount.
   * Kar bu tutardan maliyet cikarilarak bulunur (bkz. profit). */
  netSalesAmount: number;
  vatPct: number;
  vatAmount: number;
  cost: number;
  profit: number;
}

export interface QuoteCostBreakdown {
  rows: QuoteCostRow[];
  totalQuantity: number;
  grandTotal: number;
  totalDiscount: number;
  totalVat: number;
  totalCost: number;
  avgUnitCost: number;
  netProfit: number;
  totalGrossAmount: number;
  totalNetSalesAmount: number;
  /** Item para birimi quoteCurrency'den farkli ve rates'te kuru yoksa buraya eklenir -
   * bu durumda ilgili satir/toplamlar donusturulmemis (ham) tutarla hesaplanmistir. */
  missingRateCurrencies: string[];
}

export interface QuoteItemForCost {
  id: string;
  quantity: string;
  unitPrice: string;
  discountPct: string;
  vatPct: string;
  currency: string;
  /** Satir olusturulurken/guncellenirken Product.avgCost'tan alinan donmus (snapshot)
   * maliyet - urunun guncel avgCost'u (yeni stok girisiyle) degisse bile bu teklifteki
   * kar/maliyet hesabi degismez. */
  costPriceAtSale: string | null;
  product: { name: string };
}

export interface QuoteForCost {
  quoteCurrency: string;
  exchangeRates: { rates?: Record<string, number> } | null;
  items: QuoteItemForCost[];
}

/** Maliyet tab'i (ürün kalemi bazında satış/iskonto/KDV/maliyet/kâr) için tek yer -
 * her satırın DONMUŞ maliyeti (QuoteItem.costPriceAtSale, satır oluşturulurken/
 * güncellenirken Product.avgCost'tan alınan bir snapshot) ile satış tutarı
 * karşılaştırılır - böylece ürünün güncel ortalama maliyeti sonradan değişse bile bu
 * teklifteki kâr hesabı değişmez. Kalemler quoteCurrency dışında bir para biriminde
 * olabilir, aynı quote.exchangeRates.rates kuruyla (bkz. convertTotalsToQuoteCurrency)
 * quoteCurrency'ye çevrilir. */
export function computeQuoteCostBreakdown(quote: QuoteForCost): QuoteCostBreakdown {
  const rates = quote.exchangeRates?.rates ?? {};
  const quoteCurrency = quote.quoteCurrency;
  const missing = new Set<string>();

  function convert(amount: number, currency: string): number {
    if (currency === quoteCurrency) return amount;
    const rate = rates[currency];
    if (rate === undefined) {
      missing.add(currency);
      return amount;
    }
    return amount * rate;
  }

  const rows: QuoteCostRow[] = quote.items.map((item) => {
    const quantity = Number(item.quantity);
    const unitPrice = Number(item.unitPrice);
    const discountPct = Number(item.discountPct);
    const vatPct = Number(item.vatPct);
    const currency = item.currency || 'TRY';
    const { lineSubtotal, lineTotal } = computeLineTotal({
      quantity,
      unitPrice,
      discountPct,
      vatPct,
    });
    const grossAmount = quantity * unitPrice;
    const discountAmount = quantity * unitPrice * (discountPct / 100);
    const vatAmount = lineTotal - lineSubtotal;
    const unitCost = Number(item.costPriceAtSale ?? 0);
    const cost = quantity * unitCost;
    const profit = lineSubtotal - cost;

    return {
      itemId: item.id,
      productName: item.product.name,
      quantity,
      currency,
      unitPrice: convert(unitPrice, currency),
      unitCost: convert(unitCost, currency),
      grossAmount: convert(grossAmount, currency),
      lineTotal: convert(lineTotal, currency),
      discountPct,
      discountAmount: convert(discountAmount, currency),
      netSalesAmount: convert(lineSubtotal, currency),
      vatPct,
      vatAmount: convert(vatAmount, currency),
      cost: convert(cost, currency),
      profit: convert(profit, currency),
    };
  });

  const totalQuantity = rows.reduce((sum, row) => sum + row.quantity, 0);
  const totalCost = rows.reduce((sum, row) => sum + row.cost, 0);

  return {
    rows,
    totalQuantity,
    grandTotal: rows.reduce((sum, row) => sum + row.lineTotal, 0),
    totalDiscount: rows.reduce((sum, row) => sum + row.discountAmount, 0),
    totalVat: rows.reduce((sum, row) => sum + row.vatAmount, 0),
    totalCost,
    avgUnitCost: totalQuantity > 0 ? totalCost / totalQuantity : 0,
    netProfit: rows.reduce((sum, row) => sum + row.profit, 0),
    totalGrossAmount: rows.reduce((sum, row) => sum + row.grossAmount, 0),
    totalNetSalesAmount: rows.reduce((sum, row) => sum + row.netSalesAmount, 0),
    missingRateCurrencies: [...missing],
  };
}

export interface QuoteForGrandTotalDisplay extends QuoteForTotals {
  quoteCurrency: string;
  exchangeRates: { rates?: Record<string, number> } | null;
}

/** Teklif kalemleri farklı para birimlerinde olabilir - bu yüzden tek bir "Genel Toplam"
 * göstermek için hepsi teklifin kendi para birimine (quote.quoteCurrency) çevrilir. Eksik
 * kur varsa (henüz girilmemiş) tek satırda gösterilemez, para birimi bazlı toplamlar "+"
 * ile ayrılarak listelenir. quotes-list-page.tsx/project-detail-page.tsx'teki aynı ekran
 * burada tek yerde toplanır. */
export function quoteGrandTotalDisplay(quote: QuoteForGrandTotalDisplay): string {
  const totals = getQuoteCurrencyTotals(quote);
  const foreignCurrencyTotals = totals.filter((t) => t.currency !== quote.quoteCurrency);
  if (foreignCurrencyTotals.length === 0) {
    return totals.map((t) => formatCurrencyAmount(t.grandTotal, t.currency)).join(' + ');
  }
  const conversion = convertTotalsToQuoteCurrency(
    totals,
    quote.quoteCurrency,
    quote.exchangeRates?.rates ?? {},
  );
  if (conversion.missingRateCurrencies.length > 0) {
    return totals.map((t) => formatCurrencyAmount(t.grandTotal, t.currency)).join(' + ');
  }
  return formatCurrencyAmount(conversion.grandTotal, quote.quoteCurrency);
}

/** Teklifin ara toplam/KDV/genel toplamını teklif para birimine (quote.quoteCurrency)
 * çevrilmiş TEK bir döküm olarak döner - gruplu teklifin özet toplam bölümü için.
 * Eksik kur varsa `null` döner (caller tek satırlık quoteGrandTotalDisplay'e düşmeli). */
export function quoteTotalsInQuoteCurrency(
  quote: QuoteForGrandTotalDisplay,
): { subtotal: number; vatTotal: number; grandTotal: number } | null {
  const rates = quote.exchangeRates?.rates ?? {};
  const result = { subtotal: 0, vatTotal: 0, grandTotal: 0 };
  for (const total of getQuoteCurrencyTotals(quote)) {
    const rate = total.currency === quote.quoteCurrency ? 1 : rates[total.currency];
    if (rate === undefined) return null;
    result.subtotal += total.subtotal * rate;
    result.vatTotal += total.vatTotal * rate;
    result.grandTotal += total.grandTotal * rate;
  }
  return result;
}
