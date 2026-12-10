import { parseDecimalInput } from './decimal-input';

/** "Gruba fiyat ataması yap" açıkken yeni bir grubun varsayılan KDV oranı (%). */
export const DEFAULT_GROUP_VAT_PCT = '20';

/** Grup fiyatının üç form alanı (hepsi kullanıcının yazdığı ham metin). `price` KDV
 * dahil tutardır ve toplamların/backend'in tek kaynağıdır (Quote.groupPrices);
 * `netPrice` ve `vatPct` sadece girişi kolaylaştırır (vatPct Quote.groupVatRates'e
 * de kaydedilir). */
export interface GroupPriceValues {
  netPrice?: string;
  vatPct?: string;
  price?: string;
}

function formatComputed(value: number): string {
  return String(Math.round(value * 100) / 100).replace('.', ',');
}

function vatMultiplier(vatPct: string | undefined): number {
  return 1 + (parseDecimalInput(vatPct ?? DEFAULT_GROUP_VAT_PCT) || 0) / 100;
}

/** KDV dahil tutardan, verilen oranla KDV hariç tutarı türetir (boşsa boş). */
export function deriveNetPrice(price: string | undefined, vatPct: string | undefined): string {
  if (!price?.trim()) return '';
  return formatComputed((parseDecimalInput(price) || 0) / vatMultiplier(vatPct));
}

export function deriveGrossPrice(netPrice: string | undefined, vatPct: string | undefined): string {
  if (!netPrice?.trim()) return '';
  return formatComputed((parseDecimalInput(netPrice) || 0) * vatMultiplier(vatPct));
}
