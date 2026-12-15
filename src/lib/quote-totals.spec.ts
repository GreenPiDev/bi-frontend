import { describe, expect, it } from 'vitest';
import { getQuoteCurrencyTotals, quoteTotalsInQuoteCurrency } from './quote-totals';

const item = (groupName: string) => ({
  quantity: '1',
  unitPrice: '999',
  discountPct: '0',
  vatPct: '20',
  currency: 'TRY',
  groupName,
});

describe('getQuoteCurrencyTotals - group pricing', () => {
  const quote = {
    itemsEntryMode: 'ITEMIZED' as const,
    manualSubtotal: null,
    manualVatAmount: null,
    manualCurrency: null,
    groupItemsByProduct: true,
    groupPricingEnabled: true,
    groupPrices: { A: 1200, B: 1100 },
    groupVatRates: { A: 20, B: 10 },
    quoteCurrency: 'TRY',
    exchangeRates: null,
    items: [item('A'), item('A'), item('B')],
  };

  it('splits VAT-inclusive group prices into subtotal and VAT using group VAT rates', () => {
    const [totals] = getQuoteCurrencyTotals(quote);
    expect(totals.subtotal).toBeCloseTo(2000);
    expect(totals.vatTotal).toBeCloseTo(300);
    expect(totals.grandTotal).toBeCloseTo(2300);
  });

  it('falls back to the default VAT rate when a group has no saved rate', () => {
    const [totals] = getQuoteCurrencyTotals({ ...quote, groupVatRates: null });
    expect(totals.subtotal).toBeCloseTo(2300 / 1.2);
    expect(totals.grandTotal).toBeCloseTo(2300);
  });

  it('returns the breakdown in quote currency', () => {
    const breakdown = quoteTotalsInQuoteCurrency(quote);
    expect(breakdown?.subtotal).toBeCloseTo(2000);
    expect(breakdown?.vatTotal).toBeCloseTo(300);
  });
});
