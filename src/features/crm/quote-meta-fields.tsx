import type { ReactNode } from 'react';
import { DateField } from '../../components/ui/date-field';
import { Select } from '../../components/ui/select';
import { TextField } from '../../components/ui/text-field';
import { tr } from '../../i18n/tr';
import { ContactAutocomplete } from './contact-autocomplete';
import { IbanSelect } from './iban-select';
import { PaymentMethodSelect } from './payment-method-select';
// PDF şablonu seçimi geçici olarak gizlendi - şimdilik herkes standart şablonu kullanıyor.
// import { QuoteTemplateSelect } from './quote-template-select';

/** Opportunity/Interaction formlarındaki CURRENCY_OPTIONS ile aynı desen - kur çevrimi
 * için teklifin desteklediği para birimleri de bu kayıt defterinden gelir. Satır bazlı
 * para birimi override'ı (quote-form-page.tsx) da bunu kullanır. */
export const QUOTE_CURRENCY_OPTIONS: { value: string; label: string }[] = (
  ['TRY', 'USD', 'EUR', 'GBP', 'CHF', 'JPY'] as const
).map((currency) => ({
  value: currency,
  label: tr.crm.opportunities.form.currencyOptions[currency],
}));

export interface QuoteMetaFieldsValues {
  contactId: string;
  quoteDate: string;
  leadTime: string;
  validityPeriod: string;
  paymentMethod: string;
  /** IbanSelect'in encode ettigi secimlerin dizisi - her eleman "option:<id>"
   * (tekil hesap) veya "group:<id>" (hesap grubu), bos dizi = secim yok.
   * Cagiran bunu decodeIbanSelections ile ibanOptionIds/ibanOptionGroupIds'e
   * ayirir. */
  ibanSelections: string[];
  quoteCurrency: string;
  templateId: string;
  senderId: string;
}

export interface QuoteMetaFieldsErrors {
  contactId?: string;
  quoteDate?: string;
  leadTime?: string;
  validityPeriod?: string;
  paymentMethod?: string;
  ibanSelections?: string;
  quoteCurrency?: string;
  templateId?: string;
  senderId?: string;
}

interface QuoteMetaFieldsProps {
  /** Firma alani ekranlar arasi farklilasiyor (yeni: duzenlenebilir Autocomplete,
   * duzenle: salt-okunur metin) - cagiran bu hucreyi kendisi render eder. */
  accountSlot: ReactNode;
  /** Secili firma; muhatap kisi listesi sunucuda bu firmaya gore filtrelenir. */
  accountId?: string;
  /** `/teklifler/yeni`de firma seçilince gösterilen "+ Yeni Kişi" butonu - seçili
   * firmaya bağlı yeni bir kişi oluşturup teklife atar (bkz. `QuoteNewContactModal`).
   * `/teklifler/duzenle` bu callback'i geçmez, eski davranışında kalır. */
  contactTrailingAction?: ReactNode;
  /** /quotes/assignable-users'tan - "Gonderen" secicisi (bkz. docs/VARSAYIMLAR.md). */
  senderOptions: { value: string; label: string }[];
  values: QuoteMetaFieldsValues;
  onChange: <K extends keyof QuoteMetaFieldsValues>(
    field: K,
    value: QuoteMetaFieldsValues[K],
  ) => void;
  errors?: QuoteMetaFieldsErrors;
  /** Duzenleme ekraninda, teklif zaten bir IBAN snapshot'i tasiyorsa ama kullanici
   * henuz yeni bir secim yapmadiysa gosterilecek bilgi notu - bkz. IbanOption doc
   * comment'i (snapshot, FK degil, bu yuzden mevcut secim otomatik isaretlenemez).
   * Grup secildiyse N elemanli olabilir. */
  ibanCurrentInfo?: { bankName: string; ibanNumber: string }[] | null;
  /** Verilirse (ve en az 1 deger tanimliysa) PaymentMethodSelect/IbanSelect'in
   * yaninda ayarlara gitmeden yeni deger eklemeye yarayan "+ Yeni ..." butonu
   * gosterilir - sadece /teklifler/yeni bu callback'leri gecer, /teklifler/duzenle
   * eski davranisinda kalir (bkz. kullanici istegi). */
  onRequestAddPaymentMethod?: () => void;
  onRequestAddIban?: () => void;
}

/** /teklifler/yeni ve /teklifler/duzenle/:id arasinda paylasilan "teklif meta
 * bilgileri" grid'i - firma haricinde alanlar tamamen kontrollu (value+onChange),
 * bu yuzden hem react-hook-form (Controller) hem duz useState ile calisir. */
export function QuoteMetaFields({
  accountSlot,
  accountId,
  contactTrailingAction,
  senderOptions,
  values,
  onChange,
  errors,
  ibanCurrentInfo,
  onRequestAddPaymentMethod,
  onRequestAddIban,
}: QuoteMetaFieldsProps) {
  return (
    <div className="grid grid-cols-1 gap-4 border-t border-app-border pt-6 sm:grid-cols-2 lg:grid-cols-3">
      {accountSlot}
      <ContactAutocomplete
        key={accountId ?? 'no-account'}
        label={tr.crm.quotes.form.contactLabel}
        placeholder={tr.crm.quotes.form.contactPlaceholder}
        hint={tr.crm.quotes.form.contactHint}
        error={errors?.contactId}
        value={values.contactId || undefined}
        onChange={(contactId) => onChange('contactId', contactId ?? '')}
        accountId={accountId}
        loadAllWhenEmpty
        trailingAction={contactTrailingAction}
      />
      <Select
        label={tr.crm.quotes.form.senderLabel}
        hint={tr.crm.quotes.form.senderHint}
        options={senderOptions}
        error={errors?.senderId}
        value={values.senderId}
        onChange={(event) => onChange('senderId', event.target.value)}
      />
      <DateField
        label={tr.crm.quotes.form.quoteDateLabel}
        required
        hint={tr.crm.quotes.form.quoteDateHint}
        error={errors?.quoteDate}
        value={values.quoteDate}
        onChange={(value) => onChange('quoteDate', value)}
      />
      <TextField
        label={tr.crm.quotes.form.leadTimeLabel}
        placeholder={tr.crm.quotes.form.leadTimePlaceholder}
        hint={tr.crm.quotes.form.leadTimeHint}
        error={errors?.leadTime}
        value={values.leadTime}
        onChange={(event) => onChange('leadTime', event.target.value)}
      />
      <TextField
        label={tr.crm.quotes.form.validityPeriodLabel}
        placeholder={tr.crm.quotes.form.validityPeriodPlaceholder}
        hint={tr.crm.quotes.form.validityPeriodHint}
        error={errors?.validityPeriod}
        value={values.validityPeriod}
        onChange={(event) => onChange('validityPeriod', event.target.value)}
      />
      <PaymentMethodSelect
        label={tr.crm.quotes.form.paymentMethodLabel}
        value={values.paymentMethod}
        onChange={(value) => onChange('paymentMethod', value)}
        error={errors?.paymentMethod}
        onRequestAddNew={onRequestAddPaymentMethod}
      />
      <Select
        label={tr.crm.quotes.form.quoteCurrencyLabel}
        hint={tr.crm.quotes.form.quoteCurrencyHint}
        options={QUOTE_CURRENCY_OPTIONS}
        error={errors?.quoteCurrency}
        value={values.quoteCurrency}
        onChange={(event) => onChange('quoteCurrency', event.target.value)}
      />
      <div>
        <IbanSelect
          label={tr.crm.quotes.form.ibanLabel}
          value={values.ibanSelections}
          onChange={(value) => onChange('ibanSelections', value)}
          error={errors?.ibanSelections}
          onRequestAddNew={onRequestAddIban}
        />
        {values.ibanSelections.length === 0 && ibanCurrentInfo && ibanCurrentInfo.length > 0 && (
          <p className="mt-1.5 text-xs text-app-muted">
            {ibanCurrentInfo.map((info) => `${info.bankName} · ${info.ibanNumber}`).join(' / ')}
          </p>
        )}
      </div>
      {/* PDF şablonu seçimi geçici olarak gizlendi - şimdilik herkes standart şablonu kullanıyor.
      <QuoteTemplateSelect
        value={values.templateId}
        onChange={(value) => onChange('templateId', value)}
        error={errors?.templateId}
      />
      */}
    </div>
  );
}
