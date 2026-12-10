import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState } from 'react';
import { Controller, useFieldArray, useForm, type Resolver } from 'react-hook-form';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { FilePenLine, Save } from 'lucide-react';
import { AppShell } from './app-shell';
import { BackLink } from '../components/ui/back-link';
import { Button } from '../components/ui/button';
import { CircleIconButton } from '../components/ui/circle-icon-button';
import { FormError } from '../components/ui/form-error';
import { Select } from '../components/ui/select';
import { SettingsNavigateLink } from '../components/ui/settings-navigate-link';
import { Switch } from '../components/ui/switch';
import { TextareaField } from '../components/ui/textarea-field';
import { TextField } from '../components/ui/text-field';
import { DecimalField } from '../components/ui/decimal-field';
import { useToast } from '../components/ui/toast-context';
import { AccountAutocomplete } from '../features/crm/account-autocomplete';
import { AddIbanOptionModal } from '../features/crm/add-iban-option-modal';
import { AddOptionModal } from '../features/crm/add-option-modal';
import {
  decodeIbanSelections,
  deriveIbanSelectionsFromSnapshot,
  encodeIbanGroupSelection,
  encodeIbanOptionSelection,
} from '../features/crm/iban-selection';
import { useIbanOptionGroupsQuery } from '../features/crm/use-iban-option-groups';
import { useIbanOptionsQuery } from '../features/crm/use-iban-options';
import { NewAccountModal } from '../features/crm/new-account-modal';
import { AddProductListModal } from '../features/crm/add-product-list-modal';
import { NewProductModal } from '../features/crm/new-product-modal';
import { DEFAULT_GROUP_VAT_PCT, deriveNetPrice, type GroupPriceValues } from '../lib/group-price';
import { QuoteItemLinesCard, type QuoteProductGroup } from '../features/crm/quote-item-lines-card';
import { QuoteItemsExcelImport } from '../features/crm/quote-items-excel-import';
import { QuoteNewContactModal } from '../features/crm/quote-new-contact-modal';
import { useAccountQuery } from '../features/crm/use-accounts';
import { hasPermission } from '../features/auth/permissions';
import { useMeQuery } from '../features/auth/use-auth';
import { useIsPageModuleAccessible } from '../features/crm/use-page-access';
import {
  QuoteExchangeRatesSection,
  type QuoteExchangeRatesValue,
} from '../features/crm/quote-exchange-rates';
import { QuoteMetaFields } from '../features/crm/quote-meta-fields';
import { useCreateBrandOptionMutation } from '../features/crm/use-brand-options';
import { useCreatePaymentMethodOptionMutation } from '../features/crm/use-payment-method-options';
import { useProductListsQuery } from '../features/crm/use-product-lists';
import { useCreateProductMutation } from '../features/crm/use-products';
import {
  useCreateQuoteMutation,
  useQuoteAssignableUsersQuery,
  useQuoteQuery,
  useQuoteRevisionSummaryQuery,
  useUpdateQuoteMutation,
} from '../features/crm/use-quotes';
import { useTenantSettingsQuery } from '../features/crm/use-tenant-settings';
import { UnsavedQuoteChangesModal } from '../features/crm/unsaved-quote-changes-modal';
import { useSnapshotDirty } from '../lib/use-snapshot-dirty';
import { useUnsavedChangesGuard } from '../lib/use-unsaved-changes-guard';
import { useUnitOptionsQuery } from '../features/crm/use-unit-options';
import {
  DEFAULT_QUOTE_DELIVERY_TERMS_KEY,
  DEFAULT_QUOTE_GENERAL_TERMS_KEY,
  DEFAULT_QUOTE_PAYMENT_TERMS_KEY,
  DEFAULT_QUOTE_SALES_TERMS_KEY,
  DEFAULT_QUOTE_VAT_PCT,
  DEFAULT_QUOTE_VAT_PCT_KEY,
} from '../features/crm/tenant-settings.constants';
import {
  quoteDraftFormSchema,
  quoteFormSchema,
  spreadsheetQuoteDraftFormSchema,
  spreadsheetQuoteFormSchema,
  type QuoteFormValues,
} from '../features/crm/schemas';
import { QuoteSpreadsheetCard } from '../features/quote-spreadsheet/quote-spreadsheet-card';
import { useQuoteSheetSource } from '../features/quote-spreadsheet/use-quote-sheet-source';
import {
  buildQuoteSpreadsheetInput,
  quoteSheetLimitError,
} from '../features/quote-spreadsheet/quote-spreadsheet-model';
import { quoteSheetFromExcelTemplate } from '../features/quote-excel-templates/quote-excel-template-model';
import {
  ApiError,
  getQuoteExcelTemplate,
  type Account,
  type Contact,
  type CreateQuoteInput,
  type OpportunityStage,
  type Product,
  type QuoteExcelTemplateSummary,
  type QuoteItemImportResult,
  type QuoteSpreadsheet,
  type SpreadsheetSummary,
  type UpdateQuoteInput,
} from '../lib/api';
import { parseDecimalInput, parseOptionalDecimalInput } from '../lib/decimal-input';
import { groupQuoteItemTotals } from '../lib/quote-totals';
import { tr } from '../i18n/tr';
import { SETTINGS_TARGETS } from '../lib/settings-targets';

const itemsResolver = zodResolver(quoteFormSchema);
const spreadsheetResolver = zodResolver(
  spreadsheetQuoteFormSchema,
) as unknown as typeof itemsResolver;
const itemsDraftResolver = zodResolver(quoteDraftFormSchema) as unknown as typeof itemsResolver;
const spreadsheetDraftResolver = zodResolver(
  spreadsheetQuoteDraftFormSchema,
) as unknown as typeof itemsResolver;
/** "Teklife dök" modunda (spreadsheetMode) urun listesi/satiri dogrulanmaz, bunun yerine
 * sistem ici teklif tutari zorunludur - bkz. spreadsheetQuoteFormSchema. "Taslak Olarak
 * Kaydet" sirasinda (isDraftSave) gevsek taslak semalari kullanilir - sadece firma
 * zorunlu, urun listesi/satir/tutar sarti yok (bkz. quoteDraftFormSchema). */
function makeQuoteFormResolver(isDraftSave: () => boolean): Resolver<QuoteFormValues> {
  return (values, context, options) => {
    const draft = isDraftSave();
    if (values.spreadsheetMode) {
      return (draft ? spreadsheetDraftResolver : spreadsheetResolver)(values, context, options);
    }
    return (draft ? itemsDraftResolver : itemsResolver)(values, context, options);
  };
}

const STAGE_OPTIONS: { value: OpportunityStage; label: string }[] = (
  ['NEW', 'QUALIFIED', 'PROPOSAL', 'WON', 'LOST'] as const
).map((stage) => ({ value: stage, label: tr.crm.opportunities.stageOptions[stage] }));

/** Koşul metni alanlarının altında, tenant'ın varsayılan koşul metinleri ayarına
 * (yeni sekmede, ilgili bölüme scroll+flash ile) götüren kısa bağlantı - bkz.
 * `SettingsNavigateLink` / `CollapsibleSection`in `highlightKey` prop'u. */
function TermsDefaultLink() {
  return (
    <p className="text-xs text-app-muted">
      <SettingsNavigateLink target={SETTINGS_TARGETS.defaultQuoteTerms}>
        {tr.crm.quotes.form.termsSetDefaultLink}
      </SettingsNavigateLink>
    </p>
  );
}

/** productGroups icin GECICI client-id uretir - `crypto.randomUUID()` guvenli olmayan
 * (HTTPS/localhost disi) baglamlarda tanimsiz kalabiliyor (bkz. kullanici bildirimi),
 * bu yuzden sadece bu client-only id'ler icin baglamdan bagimsiz basit bir uretici
 * kullanilir. */
function generateClientId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function todayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Sag ustteki ikonlu "Kaydet" butonu form disinda durdugu icin `form` attribute'u ile
 * baglanir - alttaki submit butonuyla ayni onSubmit akisini tetikler. */
const QUOTE_FORM_ID = 'quote-form';

/** /teklifler/yeni ve /teklifler/duzenle/:id - proje konvansiyonu (bkz. account-form-page.tsx,
 * project-form-page.tsx, opportunity-form-page.tsx): olusturma/duzenleme icin TEK sayfa,
 * useParams'tan id varligina gore isEdit hesaplanir, farkliliklar isEdit dallanmasiyla
 * yonetilir - ayri bir "paylasilan alt bilesen" cikarilmaz. */
export function QuoteFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const prefillAccountId = searchParams.get('accountId') ?? undefined;
  // "Teklife dök" (/datasets?tab=spreadsheets): kalemler bu e-tablodan gelir.
  // "Excel'den İçe Aktar > Kayıtlı e-tablolardan seç" ile sayfa icinden de secilebilir.
  const [pickedSpreadsheetId, setPickedSpreadsheetId] = useState<string | undefined>(undefined);
  const sourceSpreadsheetId = isEdit
    ? undefined
    : (pickedSpreadsheetId ?? searchParams.get('spreadsheetId') ?? undefined);
  const sheetSource = useQuoteSheetSource(sourceSpreadsheetId);
  // Kullanici duzenleyene (veya duzenleme modunda teklif yuklenene) kadar null - o zamana
  // kadar kaynaktan uretilen kopya gecerlidir.
  const [editedSheet, setEditedSheet] = useState<QuoteSpreadsheet | null>(null);
  const quoteSheet = editedSheet ?? sheetSource.snapshot;
  // Kullanicinin e-tabloda yaptigi her duzenlemede artar - kaydedilmemis degisiklik
  // takibi (useSnapshotDirty) buyuk tabloyu her render'da serilestirmek yerine bunu kullanir.
  const [sheetEditVersion, setSheetEditVersion] = useState(0);
  function handleSheetEdited(sheet: QuoteSpreadsheet) {
    setEditedSheet(sheet);
    setSheetEditVersion((version) => version + 1);
  }
  // Musteri Excel sablonu (V92): tablo sablonun kalem sutunlariyla uretildiyse sablon id'si.
  const [excelTemplateId, setExcelTemplateId] = useState<string | null>(null);
  const toast = useToast();
  const meQuery = useMeQuery();
  const spreadsheetsAccessible = useIsPageModuleAccessible('spreadsheets');
  const canPickSpreadsheet =
    spreadsheetsAccessible && hasPermission(meQuery.data?.permissions, 'spreadsheets', 'VIEW');
  const quoteTemplatesAccessible = useIsPageModuleAccessible('quote-templates');
  const canPickExcelTemplate =
    quoteTemplatesAccessible && hasPermission(meQuery.data?.permissions, 'quote-templates', 'VIEW');
  const assignableUsersQuery = useQuoteAssignableUsersQuery();
  const productListsQuery = useProductListsQuery();
  const unitOptionsQuery = useUnitOptionsQuery();
  const createProductMutation = useCreateProductMutation();
  const tenantSettingsQuery = useTenantSettingsQuery();
  const defaultVatPctSetting = tenantSettingsQuery.data?.find(
    (setting) => setting.key === DEFAULT_QUOTE_VAT_PCT_KEY,
  );
  const defaultVatPct = String(defaultVatPctSetting?.value ?? DEFAULT_QUOTE_VAT_PCT);

  const quoteQuery = useQuoteQuery(id ?? '');
  const ibanOptionsQuery = useIbanOptionsQuery();
  const createMutation = useCreateQuoteMutation();
  const updateMutation = useUpdateQuoteMutation(id ?? '');
  const mutation = isEdit ? updateMutation : createMutation;
  const createPaymentMethodOptionMutation = useCreatePaymentMethodOptionMutation();
  const createBrandOptionMutation = useCreateBrandOptionMutation();
  // Odeme Yontemi/IBAN/Marka icin "+ Yeni ..." modallari, urun formundaki
  // Birim/Kategori/Marka desenindeki gibi bilincli olarak <form>'un DISINDA render
  // edilir - Select'lerin kendi icinde render edilselerdi modal'in <form>'u disardaki
  // teklif formunun <form>'una ic ice girer, "Kaydet" native submit'e dusup sayfayi
  // yeniler ve eklenen deger hic kaydedilmez (bkz. product-form-page.tsx).
  const [activeOptionModal, setActiveOptionModal] = useState<
    'paymentMethod' | 'iban' | 'brand' | null
  >(null);
  // "+ Yeni Marka" hangi kalem satirindan tetiklendi - modal'dan donen yeni marka
  // etiketi o satirin brand alanina yazilir (bkz. AddOptionModal onCreated).
  const [brandTargetIndex, setBrandTargetIndex] = useState<number | null>(null);
  const [isNewProductModalOpen, setIsNewProductModalOpen] = useState(false);
  const [isNewProductListModalOpen, setIsNewProductListModalOpen] = useState(false);
  const [isNewAccountModalOpen, setIsNewAccountModalOpen] = useState(false);
  const [isNewContactModalOpen, setIsNewContactModalOpen] = useState(false);
  // Sadece duzenleme + REVIZE durumunda kullanilir (bkz. asagidaki isRevisionMode).
  const [revisionNote, setRevisionNote] = useState('');
  const [revisionNoteTouched, setRevisionNoteTouched] = useState(false);
  // "Ürünleri Gruplayarak Ekle" (bkz. QuoteItemLinesCard doc comment'i) - bu UI-only
  // state, items alanindaki her satirin `groupId` degeri uzerinden eslenir; submit'te
  // bu id'ler uzerinden guncel grup adi `groupName` olarak backend'e gonderilir.
  const [productGroups, setProductGroups] = useState<QuoteProductGroup[]>([]);
  // "Taslak Olarak Kaydet" sirasinda true - resolver gevsek taslak semasina gecer.
  const draftSaveRef = useRef(false);
  const [quoteFormResolver] = useState(() => makeQuoteFormResolver(() => draftSaveRef.current));

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    getValues,
    reset,
    formState: { errors, dirtyFields, isSubmitting },
  } = useForm<QuoteFormValues>({
    resolver: quoteFormResolver,
    defaultValues: {
      spreadsheetMode: Boolean(sourceSpreadsheetId),
      accountId: prefillAccountId,
      quoteDate: todayDateString(),
      items: [],
      hasOpportunity: false,
      quoteCurrency: 'TRY',
      groupItemsByProduct: false,
    },
  });
  const { fields, append, remove, move } = useFieldArray({ control, name: 'items' });
  const hasOpportunity = watch('hasOpportunity');
  const selectedAccountId = watch('accountId');
  const selectedProductListId = watch('productListId');
  const watchedItems = watch('items');
  const isSpreadsheetMode = watch('spreadsheetMode') ?? false;
  const quoteCurrency = watch('quoteCurrency') || 'TRY';
  const [exchangeRates, setExchangeRates] = useState<QuoteExchangeRatesValue>({ rates: {} });
  // Kur input'lari currency koduyla anahtarlanir (hangi quoteCurrency'ye gore
  // hesaplandigi tutulmaz) - para birimi degisince eski degerler yanlis referansa
  // gore kalir, sifirlanip yeniden cekilmeli.
  useEffect(() => {
    setExchangeRates({ rates: {} });
  }, [quoteCurrency]);
  const revisionSummaryQuery = useQuoteRevisionSummaryQuery(selectedAccountId);
  // "+ Yeni Kişi" modalında "X şirketine eklenecek" notu için - AccountAutocomplete
  // sadece id tutar, ismi göstermek için ayrıca çekilir (interaction-form-page.tsx'teki
  // prefillAccountQuery ile aynı desen).
  const selectedAccountQuery = useAccountQuery(selectedAccountId ?? '');

  // Duzenleme modunda, teklif verisi gelince formu (react-hook-form'un reset()'i ile,
  // proje konvansiyonu - bkz. project-form-page.tsx) ve form disi state'leri (kur) bir
  // kerelige doldurur.
  const [initializedForQuoteId, setInitializedForQuoteId] = useState<string | null>(null);
  useEffect(() => {
    if (!isEdit || !quoteQuery.data || quoteQuery.data.id === initializedForQuoteId) return;
    const quote = quoteQuery.data;
    setInitializedForQuoteId(quote.id);
    // Gruplu modda duzenlemeye girerken, kalemlerdeki serbest metin `groupName`
    // degerlerinden (ilk goruldukleri sirada, tekilleştirilmis) productGroups
    // state'i yeniden olusturulur - her gruba taze bir id atanir, kalemler bu
    // id'ye `groupId` ile baglanir (bkz. QuoteItemLinesCard doc comment'i).
    const groupNameToId = new Map<string, string>();
    const reconstructedGroups: QuoteProductGroup[] = [];
    for (const item of quote.items) {
      const name = item.groupName;
      if (!name || groupNameToId.has(name)) continue;
      const groupId = generateClientId();
      groupNameToId.set(name, groupId);
      const savedPrice = quote.groupPrices?.[name];
      const savedVatRate = quote.groupVatRates?.[name];
      const price = savedPrice !== undefined ? String(savedPrice).replace('.', ',') : '';
      const vatPct =
        savedVatRate !== undefined ? String(savedVatRate).replace('.', ',') : DEFAULT_GROUP_VAT_PCT;
      reconstructedGroups.push({
        id: groupId,
        name,
        price,
        vatPct,
        netPrice: deriveNetPrice(price, vatPct),
      });
    }
    setProductGroups(reconstructedGroups);
    setEditedSheet(quote.itemsSpreadsheet ?? null);
    setExcelTemplateId(quote.excelTemplateId ?? null);
    reset({
      spreadsheetMode: Boolean(quote.itemsSpreadsheet),
      spreadsheetSubtotal: quote.manualSubtotal ?? '',
      spreadsheetVatAmount: quote.manualVatAmount ?? '',
      accountId: quote.accountId,
      contactId: quote.contactId ?? undefined,
      quoteDate: quote.quoteDate.slice(0, 10),
      productListId: quote.items[0]?.product.productListId,
      items: quote.items.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        unit: item.unit ?? item.product.unit,
        unitPrice: item.unitPrice,
        currency: item.currency,
        discountPct: item.discountPct,
        vatPct: item.vatPct,
        brand: item.brand ?? '',
        groupId: item.groupName ? groupNameToId.get(item.groupName) : undefined,
      })),
      title: quote.title ?? undefined,
      leadTime: quote.leadTime ?? undefined,
      validityPeriod: quote.validityPeriod ?? undefined,
      paymentMethod: quote.paymentMethod ?? undefined,
      paymentTerms: quote.paymentTerms ?? undefined,
      salesTerms: quote.salesTerms ?? undefined,
      deliveryTerms: quote.deliveryTerms ?? undefined,
      generalTerms: quote.generalTerms ?? undefined,
      templateId: quote.templateId ?? undefined,
      senderId: quote.senderId ?? undefined,
      quoteCurrency: quote.quoteCurrency,
      hasOpportunity: false,
      groupItemsByProduct: quote.groupItemsByProduct,
      groupPricingEnabled: quote.groupPricingEnabled,
    });
    const savedRates = quote.exchangeRates;
    setExchangeRates({
      rates: Object.fromEntries(
        Object.entries(savedRates?.rates ?? {}).map(([currency, rate]) => [currency, String(rate)]),
      ),
      asOf: savedRates?.asOf,
    });
  }, [isEdit, quoteQuery.data, initializedForQuoteId, reset]);

  // ibanSelections, duzenleme modunda quote + guncel IBAN hesap listesi ikisi de gelince
  // ayrica kurulur (quote genelde iban listesinden once gelir) - bkz.
  // deriveIbanSelectionsFromSnapshot doc comment'i.
  const [ibanInitializedForQuoteId, setIbanInitializedForQuoteId] = useState<string | null>(null);
  useEffect(() => {
    if (
      !isEdit ||
      !quoteQuery.data ||
      !ibanOptionsQuery.data ||
      ibanInitializedForQuoteId === quoteQuery.data.id
    ) {
      return;
    }
    setIbanInitializedForQuoteId(quoteQuery.data.id);
    setValue(
      'ibanSelections',
      deriveIbanSelectionsFromSnapshot(quoteQuery.data.ibanAccounts ?? [], ibanOptionsQuery.data),
    );
  }, [isEdit, quoteQuery.data, ibanOptionsQuery.data, ibanInitializedForQuoteId, setValue]);

  // Gonderen varsayilan olarak istegi yapan kullanici (bkz. docs/VARSAYIMLAR.md) - SADECE
  // olusturma modunda; duzenlemede senderId zaten quote'tan geliyor (yukaridaki reset).
  // Kullanici elle degistirirse (dirty) bir sonraki /auth/me yanitiyla ezilmez.
  useEffect(() => {
    if (!isEdit && meQuery.data && !dirtyFields.senderId) {
      setValue('senderId', meQuery.data.id);
    }
  }, [isEdit, meQuery.data, dirtyFields.senderId, setValue]);

  // Varsayilan hesap grubu (bkz. IbanOptionGroup.isDefault) - SADECE olusturma modunda;
  // duzenlemede yukaridaki iban snapshot eslestirmesi kullanilir. Kullanici elle
  // degistirirse (dirty) bir sonraki fetch ile ezilmez, senderId ile ayni desen.
  const ibanOptionGroupsQuery = useIbanOptionGroupsQuery();
  useEffect(() => {
    if (isEdit) return;
    const defaultGroup = ibanOptionGroupsQuery.data?.find((group) => group.isDefault);
    if (defaultGroup && !dirtyFields.ibanSelections) {
      setValue('ibanSelections', [encodeIbanGroupSelection(defaultGroup.id)]);
    }
  }, [isEdit, ibanOptionGroupsQuery.data, dirtyFields.ibanSelections, setValue]);

  // Kosul metni alanlari (odeme/satis/teslimat/genel hukumler), ayarlardaki varsayilan
  // degerlerle doldurulur - SADECE olusturma modunda; duzenlemede degerler zaten
  // quote'tan geliyor (yukaridaki reset). tenantSettingsQuery baska bir sekmede ayar
  // kaydedilince realtime ile yeniden fetch olur (bkz. useTenantSettingsRealtimeSync) ve
  // bu ekran da guncellenir - ama kullanicinin zaten elle degistirdigi (dirty) alanlar
  // ezilmez.
  useEffect(() => {
    if (isEdit || !tenantSettingsQuery.data) return;
    const findSetting = (key: string) =>
      tenantSettingsQuery.data?.find((setting) => setting.key === key)?.value;
    const paymentTerms = findSetting(DEFAULT_QUOTE_PAYMENT_TERMS_KEY);
    const salesTerms = findSetting(DEFAULT_QUOTE_SALES_TERMS_KEY);
    const deliveryTerms = findSetting(DEFAULT_QUOTE_DELIVERY_TERMS_KEY);
    const generalTerms = findSetting(DEFAULT_QUOTE_GENERAL_TERMS_KEY);
    if (paymentTerms && !dirtyFields.paymentTerms) setValue('paymentTerms', String(paymentTerms));
    if (salesTerms && !dirtyFields.salesTerms) setValue('salesTerms', String(salesTerms));
    if (deliveryTerms && !dirtyFields.deliveryTerms)
      setValue('deliveryTerms', String(deliveryTerms));
    if (generalTerms && !dirtyFields.generalTerms) setValue('generalTerms', String(generalTerms));
  }, [
    isEdit,
    tenantSettingsQuery.data,
    setValue,
    dirtyFields.paymentTerms,
    dirtyFields.salesTerms,
    dirtyFields.deliveryTerms,
    dirtyFields.generalTerms,
  ]);

  // Kaydedilmemis degisiklik takibi: yeni teklifte kaydetmeden ayrilirken "taslak olarak
  // kaydet", duzenlemede "degisiklikleri kaydet" modali (bkz. UnsavedQuoteChangesModal).
  // Sayfa yenileme/kapatmada tarayici ozel modal gostermeye izin vermez - orada
  // tarayicinin kendi "sayfadan ayrilmak istiyor musunuz" uyarisi cikar.
  const allFormValues = watch();
  const unsavedSnapshot = JSON.stringify({
    values: allFormValues,
    productGroups,
    exchangeRates,
    revisionNote,
    excelTemplateId,
    pickedSpreadsheetId,
    sheetEditVersion,
  });
  const defaultsSettled = isEdit
    ? initializedForQuoteId === id && !ibanOptionsQuery.isPending
    : !tenantSettingsQuery.isPending && !meQuery.isPending && !ibanOptionGroupsQuery.isPending;
  const unsaved = useSnapshotDirty(unsavedSnapshot, defaultsSettled);
  const [isSavingBeforeLeave, setIsSavingBeforeLeave] = useState(false);
  const leaveGuard = useUnsavedChangesGuard(unsaved.isDirty && !isSavingBeforeLeave);

  // "Ürünleri Gruplayarak Ekle" grup yonetimi (bkz. productGroups state'i doc comment'i).
  function handleAddGroup() {
    setProductGroups((prev) => [...prev, { id: generateClientId(), name: '' }]);
  }
  function handleRemoveGroup(groupId: string) {
    setProductGroups((prev) => prev.filter((group) => group.id !== groupId));
    // Grupla birlikte ona ait satirlar da kaldirilir - "grup dışı" artik kalemler
    // gruplu modda anlamsiz olurdu (bkz. QuoteItemLinesCard'in render mantigi).
    const indexesToRemove = (watchedItems ?? [])
      .map((item, index) => (item.groupId === groupId ? index : -1))
      .filter((index) => index !== -1);
    if (indexesToRemove.length > 0) remove(indexesToRemove);
  }
  // "Ürünleri Gruplayarak Ekle" açılırken, henüz hiçbir gruba bağlı olmayan satırlar
  // (checkbox kapalıyken eklenenler) gruplu görünümde hiçbir grubun altında
  // listelenmez ve kaybolmuş gibi görünür. Bu yüzden böyle satırlar varsa adı boş yeni
  // bir grup otomatik oluşturulur ve satırlar o gruba bağlanır.
  function handleGroupItemsByProductChange(enabled: boolean) {
    setValue('groupItemsByProduct', enabled, { shouldDirty: true });
    if (!enabled) return;
    const ungroupedIndexes = (watchedItems ?? [])
      .map((item, index) => (item.groupId ? -1 : index))
      .filter((index) => index !== -1);
    if (ungroupedIndexes.length === 0) return;
    const groupId = generateClientId();
    setProductGroups((prev) => [...prev, { id: groupId, name: '' }]);
    for (const index of ungroupedIndexes) {
      setValue(`items.${index}.groupId`, groupId, { shouldDirty: true });
    }
  }
  function handleGroupPriceChange(groupId: string, patch: GroupPriceValues) {
    setProductGroups((prev) =>
      prev.map((group) => (group.id === groupId ? { ...group, ...patch } : group)),
    );
  }
  function handleGroupPricingEnabledChange(enabled: boolean) {
    setValue('groupPricingEnabled', enabled, { shouldDirty: true });
  }
  function handleGroupNameChange(groupId: string, name: string) {
    setProductGroups((prev) =>
      prev.map((group) => (group.id === groupId ? { ...group, name } : group)),
    );
  }

  // "+ Yeni Ürün" ile sistemde hiç kayıtlı olmayan bir ürün oluşturulunca, hem seçtiği
  // ürün listesine kalıcı olarak eklenir (NewProductModal içinde) hem de bu teklife
  // varsayılan miktar/fiyatla doğrudan satır olarak eklenir.
  function handleProductCreated(product: Product) {
    append({
      productId: product.id,
      quantity: '1',
      unit: product.unit,
      unitPrice: product.price ?? '',
      currency: product.currency,
      discountPct: '0',
      vatPct: defaultVatPct,
      brand: product.brand ?? '',
      // Gruplu modda ilk gruba eklenir ki satir gorunmez/kaybolmus olmasin (bkz.
      // QuoteItemLinesCard'in gruba gore filtreleyen render mantigi) - hangi gruba
      // ait olacagi belirsizse (hic grup yoksa) grupsuz kalir, kullanici elle tasir.
      groupId: watch('groupItemsByProduct') ? productGroups[0]?.id : undefined,
    });
    setIsNewProductModalOpen(false);
  }

  // Grupsuz şablondan içe aktarma, grupsuz modda (bkz. handleExcelImported):
  // backend kalemleri ürünlere çözümleyip döner, satırlar forma eklenir. Henüz ürün
  // seçilmemiş boş satırlar (sadece "Satır Ekle"ye basılmış) atılır ki içe aktarma
  // sonrası doğrulama hatası vermesinler. Sistemde olmayan ürünler için yeni bir ürün
  // listesi oluşturulduysa o liste seçilir; aksi halde liste henüz seçilmemişse ilk
  // kalemin listesi seçilir (kalem tablosu liste seçilmeden görünmüyor).
  function removeEmptyItemRows() {
    const emptyRowIndexes = (watchedItems ?? [])
      .map((item, index) => (!item.productId && !item.productName?.trim() ? index : -1))
      .filter((index) => index !== -1);
    if (emptyRowIndexes.length > 0) remove(emptyRowIndexes);
  }
  function selectImportedProductList(result: QuoteItemImportResult) {
    const nextProductListId =
      result.productList?.id ??
      (selectedProductListId ? undefined : result.items[0]?.productListId);
    if (nextProductListId) {
      setValue('productListId', nextProductListId, { shouldValidate: true });
    }
  }
  function handleItemsImported(result: QuoteItemImportResult) {
    removeEmptyItemRows();
    append(
      result.items.map((item) => ({
        productId: item.productId,
        quantity: String(item.quantity),
        unit: item.unit,
        unitPrice: String(item.unitPrice),
        currency: item.currency,
        discountPct: String(item.discountPct),
        vatPct: item.vatPct === null ? defaultVatPct : String(item.vatPct),
        brand: item.brand ?? '',
      })),
    );
    selectImportedProductList(result);
  }

  // Gruplu şablondan içe aktarma (bkz. handleExcelImported, docs/VARSAYIMLAR.md V86):
  // gruplu mod ve "Gruba fiyat ataması yap" (sadece gruplu şablonda) otomatik açılır, dosyadaki her grup adı
  // için (formda aynı adlı grup yoksa) yeni bir grup oluşturulur ve satırlar o gruba
  // bağlanır. Grup fiyatları boş gelir - kullanıcı elle girer. Formda zaten grupsuz
  // satırlar varsa (grupsuz modda eklenmiş) adı boş bir gruba toplanır, aynı
  // handleGroupItemsByProductChange davranışı.
  function handleGroupedItemsImported(result: QuoteItemImportResult) {
    removeEmptyItemRows();
    setValue('groupItemsByProduct', true, { shouldDirty: true });
    // watchedItems boş satırlar silinmeden önceki snapshot - indeksler kaymış
    // olabileceği için güncel değerler getValues ile okunur.
    const leftoverUngrouped = (getValues('items') ?? [])
      .map((item, index) => (item.groupId ? -1 : index))
      .filter((index) => index !== -1);
    const newGroups: QuoteProductGroup[] = [];
    if (leftoverUngrouped.length > 0) {
      const fallbackGroupId = generateClientId();
      newGroups.push({ id: fallbackGroupId, name: '' });
      for (const index of leftoverUngrouped) {
        setValue(`items.${index}.groupId`, fallbackGroupId, { shouldDirty: true });
      }
    }
    const groupIdByName = new Map(
      productGroups.filter((group) => group.name.trim()).map((g) => [g.name.trim(), g.id]),
    );
    for (const item of result.items) {
      const name = (item.groupName ?? '').trim();
      if (!groupIdByName.has(name)) {
        const id = generateClientId();
        groupIdByName.set(name, id);
        newGroups.push({ id, name });
      }
    }
    if (newGroups.length > 0) setProductGroups((prev) => [...prev, ...newGroups]);
    append(
      result.items.map((item) => ({
        productId: item.productId,
        quantity: String(item.quantity),
        unit: item.unit,
        unitPrice: String(item.unitPrice),
        currency: item.currency,
        discountPct: String(item.discountPct),
        vatPct: item.vatPct === null ? defaultVatPct : String(item.vatPct),
        brand: item.brand ?? '',
        groupId: groupIdByName.get((item.groupName ?? '').trim()),
      })),
    );
    if (result.format === 'GROUPED') {
      setValue('groupPricingEnabled', true, { shouldDirty: true });
    }
    selectImportedProductList(result);
  }

  // Tek "Excel'den İçe Aktar" butonu: backend dosya başlıklarından şablonu algılar
  // (result.format). Gruplu dosya her zaman gruplu akışa gider. Grupsuz dosya, form
  // gruplu moddaysa satırlar kaybolmasın diye (gruplu görünüm sadece gruba bağlı
  // satırları listeler) adı boş yeni bir gruba konur - kullanıcı grup adını yazar.
  // Kayitli e-tablo secilince urun satirlari yerine teklifin Excel tablosu kullanilir;
  // girilmis urun satirlari bu modda gonderilmez.
  function handlePickSpreadsheet(spreadsheet: SpreadsheetSummary) {
    setPickedSpreadsheetId(spreadsheet.id);
    setExcelTemplateId(null);
    setEditedSheet(null);
    setValue('spreadsheetMode', true);
  }

  function clearSpreadsheetSource() {
    setPickedSpreadsheetId(undefined);
    setSearchParams(
      (params) => {
        params.delete('spreadsheetId');
        return params;
      },
      { replace: true },
    );
  }

  // Musteri Excel sablonu: urun satirlari yerine sablonun kalem sutunlariyla bos bir tablo
  // acilir; teklif kaydedilince detaydan sablonun doldurulmus hali indirilir (V92).
  async function handlePickExcelTemplate(summary: QuoteExcelTemplateSummary) {
    try {
      const sheet = quoteSheetFromExcelTemplate(await getQuoteExcelTemplate(summary.id));
      if (!sheet) {
        toast.error(tr.quoteExcelTemplates.picker.empty);
        return;
      }
      clearSpreadsheetSource();
      setExcelTemplateId(summary.id);
      setEditedSheet(sheet);
      setValue('spreadsheetMode', true);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : tr.common.unexpectedError);
    }
  }

  function handleExcelImported(result: QuoteItemImportResult) {
    if (result.format === 'GROUPED' || watch('groupItemsByProduct')) {
      handleGroupedItemsImported(result);
    } else {
      handleItemsImported(result);
    }
  }

  // "+ Yeni Firma" ile sistemde hiç kayıtlı olmayan bir firma oluşturulunca, doğrudan
  // bu teklifin firma alanına seçili olarak atanır (NewProductModal'daki
  // handleProductCreated ile aynı desen). Sadece olusturma modunda ulasilabilir (firma
  // duzenlemede degistirilemez, bkz. accountSlot).
  function handleAccountCreated(account: Account) {
    setValue('accountId', account.id, { shouldValidate: true });
    setIsNewAccountModalOpen(false);
  }

  // "+ Yeni Kişi" ile seçili firmaya bağlı yeni bir kişi oluşturulunca, doğrudan bu
  // teklifin muhatap kişi alanına seçili olarak atanır - handleAccountCreated ile
  // aynı desen.
  function handleContactCreated(contact: Contact) {
    setValue('contactId', contact.id, { shouldValidate: true });
    setIsNewContactModalOpen(false);
  }

  const senderOptions = (assignableUsersQuery.data ?? []).map((user) => ({
    value: user.id,
    label: user.name,
  }));

  // Para birimi bazli ara toplam/KDV/genel toplam - satir detayi/tablosu artik
  // QuoteItemLinesCard'in kendi icinde hesaplaniyor, bu toplamlar sadece
  // QuoteExchangeRatesSection'a (kur bilgisi bolumu) aktarilmak icin burada tutulur.
  const summaryTotalsByCurrency = groupQuoteItemTotals(
    (watchedItems ?? []).map((item) => ({
      quantity: parseDecimalInput(item.quantity) || 0,
      unitPrice: parseDecimalInput(item.unitPrice) || 0,
      discountPct: Number(item.discountPct) || 0,
      vatPct: Number(item.vatPct) || 0,
      currency: item.currency || 'TRY',
    })),
  );
  // errors.items is an object ({ message, type, root }) when the array-level rule fails
  // (e.g. "at least 1 item"), and only an array when individual rows have field errors.
  // Calling .map on the object form crashed the page on an empty submit.
  const rawItemErrors = (Array.isArray(errors.items) ? errors.items : undefined) as
    | Array<
        | {
            productId?: { message?: string };
            quantity?: { message?: string };
            unitPrice?: { message?: string };
            discountPct?: { message?: string };
            vatPct?: { message?: string };
          }
        | undefined
      >
    | undefined;
  const itemRowErrors = (rawItemErrors ?? []).map((itemError) =>
    itemError
      ? {
          productId: itemError.productId?.message,
          quantity: itemError.quantity?.message,
          unitPrice: itemError.unitPrice?.message,
          discountPct: itemError.discountPct?.message,
          vatPct: itemError.vatPct?.message,
        }
      : undefined,
  );

  // Satirda gercek bir urun secilmemis ama ProductAutocomplete'e serbest metin bir ad
  // yazilmissa (hizli urun ekleme - bkz. kullanici talebi), submit oncesi o urunu
  // secili urun listesine gercekten olusturup productId'sini doldurur. Birim secimi
  // kullaniciya sorulmaz, tenant'in varsayilan birimi (UnitOption.isDefault)
  // kullanilir - backend'deki CreateProductManualSchema'nin 'adet' varsayilanindan
  // farkli olarak burada tenant'in gercek varsayilan birimi tercih edilir.
  async function resolveQuickAddedProducts(
    items: QuoteFormValues['items'],
  ): Promise<QuoteFormValues['items']> {
    const defaultUnit =
      unitOptionsQuery.data?.find((option) => option.isDefault)?.label ??
      unitOptionsQuery.data?.[0]?.label ??
      'adet';
    const resolved = [...items];
    for (let index = 0; index < resolved.length; index += 1) {
      const item = resolved[index];
      if (item.productId) continue;
      const quickAddName = (item.productName ?? '').trim();
      if (!quickAddName) continue;
      const product = await createProductMutation.mutateAsync({
        productListId: selectedProductListId!,
        name: quickAddName,
        sku: item.productSku?.trim() || undefined,
        unit: defaultUnit,
        price: Number(item.unitPrice),
        currency: item.currency || quoteCurrency || 'TRY',
        brand: item.brand || undefined,
      });
      resolved[index] = { ...item, productId: product.id };
    }
    return resolved;
  }

  // Satirin GECICI groupId'sini, backend'e gonderilecek guncel grup adina (groupName)
  // cevirir - bkz. productGroups state'i doc comment'i.
  function resolveGroupName(groupId: string | undefined): string | undefined {
    if (!groupId) return undefined;
    return productGroups.find((group) => group.id === groupId)?.name || undefined;
  }

  // "Gruba fiyat ataması yap" - grup adı -> KDV dahil tutar. Sadece gruplu mod ve
  // checkbox birlikte açıkken gönderilir, aksi halde fiyatlar temizlenir.
  function buildGroupPricingPayload(values: QuoteFormValues) {
    const enabled = Boolean(values.groupItemsByProduct && values.groupPricingEnabled);
    const prices: Record<string, number> = {};
    const vatRates: Record<string, number> = {};
    if (enabled) {
      for (const group of productGroups) {
        const name = group.name.trim();
        if (!name) continue;
        prices[name] = parseDecimalInput(group.price) || 0;
        vatRates[name] = parseDecimalInput(group.vatPct ?? DEFAULT_GROUP_VAT_PCT) || 0;
      }
    }
    return {
      groupPricingEnabled: enabled,
      groupPrices: enabled ? prices : null,
      groupVatRates: enabled ? vatRates : null,
    };
  }

  // afterSavePath: kayit basarili olunca gidilecek yer (kaydedilmemis degisiklik
  // modalindan "Kaydet" ile gelindiyse kullanicinin gitmek istedigi sayfa). Verilmezse
  // teklif detayina gidilir.
  // asDraft: "Taslak Olarak Kaydet" - eksik taslak (sadece firma zorunlu). Yeni teklifte
  // ve DRAFT durumundaki teklifin duzenlenmesinde kullanilabilir; backend kalemsiz
  // teklifin DRAFT'tan cikmasini ve PDF'ini engeller.
  const canSaveDraft = !isEdit || quoteQuery.data?.status === 'DRAFT';
  const buildSubmitHandler = (afterSavePath: string | undefined, asDraft: boolean) =>
    handleSubmit(
      async (values) => {
        draftSaveRef.current = false;
        try {
          await submitValues(values, afterSavePath, asDraft);
        } finally {
          setIsSavingBeforeLeave(false);
        }
      },
      () => {
        draftSaveRef.current = false;
        if (afterSavePath || asDraft) {
          setIsSavingBeforeLeave(false);
          toast.error(
            asDraft
              ? tr.crm.quotes.unsavedGuard.draftInvalid
              : tr.crm.quotes.unsavedGuard.saveInvalid,
          );
        }
      },
    );
  const onSubmit = buildSubmitHandler(undefined, false);

  function runSave(afterSavePath: string | undefined, asDraft: boolean) {
    if (asDraft) {
      draftSaveRef.current = true;
      // Hic doldurulmamis satirlar (sadece "Satır Ekle"ye basilmis) taslakta atilir.
      removeEmptyItemRows();
    }
    void buildSubmitHandler(afterSavePath, asDraft)();
  }

  function handleSaveBeforeLeave() {
    const path = leaveGuard.pendingPath;
    leaveGuard.cancelNavigation();
    if (!path) return;
    setIsSavingBeforeLeave(true);
    runSave(path, canSaveDraft);
  }

  async function submitValues(
    values: QuoteFormValues,
    afterSavePath: string | undefined,
    asDraft: boolean,
  ) {
    const sheetLimitError = quoteSheet ? quoteSheetLimitError(quoteSheet) : null;
    if (values.spreadsheetMode && (!quoteSheet || sheetLimitError)) {
      toast.error(sheetLimitError ?? tr.quoteSpreadsheet.loadError);
      return;
    }
    const spreadsheetInput =
      values.spreadsheetMode && quoteSheet
        ? {
            ...buildQuoteSpreadsheetInput(
              quoteSheet,
              values.spreadsheetSubtotal,
              values.spreadsheetVatAmount,
              values.quoteCurrency,
            ),
            excelTemplateId,
          }
        : undefined;
    let resolvedItems: QuoteFormValues['items'];
    try {
      resolvedItems = await resolveQuickAddedProducts(values.items);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : tr.common.unexpectedError);
      return;
    }
    values = { ...values, items: resolvedItems };

    if (isEdit) {
      const isRevisionMode = quoteQuery.data?.status === 'REVIZE';
      if (isRevisionMode && !revisionNote.trim()) {
        setRevisionNoteTouched(true);
        toast.error(tr.crm.quotes.edit.revisionNoteRequired);
        return;
      }
      const updateInput: UpdateQuoteInput = {
        ...(isRevisionMode ? { revisionNote: revisionNote.trim() } : {}),
        // Validasyon + resolveQuickAddedProducts yukarida gectiyse her satirin
        // productId'si garanti doludur (hizli eklenenler de artik gercek bir urune
        // sahip) - bkz. superRefine. Excel tablolu teklifte satir yerine tablo gider.
        ...(spreadsheetInput ? { spreadsheetInput } : {}),
        items: spreadsheetInput
          ? undefined
          : values.items.map((item) => ({
              productId: item.productId!,
              quantity: Number(item.quantity),
              unitPrice: item.unitPrice ? Number(item.unitPrice) : undefined,
              currency: item.currency || undefined,
              discountPct: item.discountPct ? Number(item.discountPct) : 0,
              vatPct: item.vatPct ? Number(item.vatPct) : 0,
              brand: item.brand ?? undefined,
              unit: item.unit || undefined,
              groupName: resolveGroupName(item.groupId),
            })),
        contactId: values.contactId || null,
        quoteDate: values.quoteDate ? new Date(values.quoteDate).toISOString() : undefined,
        title: values.title || null,
        leadTime: values.leadTime || null,
        validityPeriod: values.validityPeriod || null,
        paymentMethod: values.paymentMethod || null,
        // Kullanici hic secim yapmadiysa (bos dizi) hicbir alan gonderilmez - backend
        // bunu "degistirilmedi" sayar ve mevcut snapshot'i korur (bkz.
        // UpdateQuoteSchema.ibanOptionIds doc comment'i).
        ...((values.ibanSelections ?? []).length > 0
          ? decodeIbanSelections(values.ibanSelections ?? [])
          : {}),
        paymentTerms: values.paymentTerms || null,
        salesTerms: values.salesTerms || null,
        deliveryTerms: values.deliveryTerms || null,
        generalTerms: values.generalTerms || null,
        // Duzenlemede undefined "dokunma" anlamina gelir (bkz. UpdateQuoteSchema) - bu
        // yuzden burada daima acik deger gonderilir.
        templateId: values.templateId || null,
        senderId: values.senderId || undefined,
        quoteCurrency: values.quoteCurrency,
        groupItemsByProduct: values.groupItemsByProduct,
        ...buildGroupPricingPayload(values),
        exchangeRates:
          Object.keys(exchangeRates.rates).length > 0
            ? {
                asOf: exchangeRates.asOf,
                rates: Object.fromEntries(
                  Object.entries(exchangeRates.rates)
                    .filter(([, rate]) => rate)
                    .map(([currency, rate]) => [currency, Number(rate)]),
                ),
              }
            : undefined,
      };
      try {
        const updated = await updateMutation.mutateAsync(updateInput);
        toast.success(tr.crm.quotes.edit.updateSuccess);
        navigate(afterSavePath ?? `/teklifler/${updated.id}`);
      } catch (error) {
        toast.error(error instanceof ApiError ? error.message : tr.common.unexpectedError);
      }
      return;
    }

    const input: CreateQuoteInput = {
      accountId: values.accountId,
      ...(asDraft ? { isDraft: true } : {}),
      contactId: values.contactId || undefined,
      senderId: values.senderId,
      spreadsheetInput,
      items: (spreadsheetInput ? [] : values.items).map((item) => ({
        productId: item.productId!,
        quantity: Number(item.quantity),
        unitPrice: item.unitPrice ? Number(item.unitPrice) : undefined,
        currency: item.currency || undefined,
        discountPct: item.discountPct ? Number(item.discountPct) : 0,
        vatPct: item.vatPct ? Number(item.vatPct) : 0,
        brand: item.brand ?? undefined,
        unit: item.unit || undefined,
        groupName: resolveGroupName(item.groupId),
      })),
      ...(values.hasOpportunity && values.opportunityName
        ? {
            opportunity: {
              name: values.opportunityName,
              stage: values.opportunityStage,
              estimatedValue: parseOptionalDecimalInput(values.opportunityValue),
            },
          }
        : {}),
      quoteDate: new Date(values.quoteDate).toISOString(),
      leadTime: values.leadTime || undefined,
      validityPeriod: values.validityPeriod || undefined,
      paymentMethod: values.paymentMethod || undefined,
      title: values.title || undefined,
      paymentTerms: values.paymentTerms || undefined,
      salesTerms: values.salesTerms || undefined,
      deliveryTerms: values.deliveryTerms || undefined,
      generalTerms: values.generalTerms || undefined,
      ...decodeIbanSelections(values.ibanSelections ?? []),
      quoteCurrency: values.quoteCurrency,
      groupItemsByProduct: values.groupItemsByProduct,
      ...buildGroupPricingPayload(values),
      // Bos birakilirsa backend tenant'in varsayilan sablonunu otomatik atar
      // (bkz. QuotesService.resolveTemplateId) - bu yuzden burada undefined.
      templateId: values.templateId || undefined,
      exchangeRates:
        Object.keys(exchangeRates.rates).length > 0
          ? {
              asOf: exchangeRates.asOf,
              rates: Object.fromEntries(
                Object.entries(exchangeRates.rates)
                  .filter(([, rate]) => rate)
                  .map(([currency, rate]) => [currency, Number(rate)]),
              ),
            }
          : undefined,
    };

    try {
      const quote = await createMutation.mutateAsync(input);
      toast.success(asDraft ? tr.crm.quotes.form.draftSaved : tr.crm.quotes.form.createSuccess);
      navigate(afterSavePath ?? `/teklifler/${quote.id}`);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : tr.common.unexpectedError);
    }
  }

  const apiErrorMessage = mutation.error instanceof ApiError ? mutation.error.message : undefined;

  if (isEdit && quoteQuery.isPending) {
    return (
      <AppShell>
        <p className="mt-6 text-sm text-app-muted">{tr.common.loading}</p>
      </AppShell>
    );
  }
  if (isEdit && !quoteQuery.data) {
    return null;
  }

  const quote = quoteQuery.data;
  const isRevisionMode = quote?.status === 'REVIZE';
  if (quote) {
    const isEditableStatus =
      quote.status === 'DRAFT' ||
      quote.status === 'SENT' ||
      quote.status === 'PENDING_APPROVAL' ||
      quote.status === 'REVIZE';
    if (!isEditableStatus) {
      return (
        <AppShell>
          <BackLink to={`/teklifler/${quote.id}`} label={tr.crm.quotes.edit.back} />
          <div className="mt-6 rounded-lg border border-app-border bg-app-surface p-6 text-center">
            <h1 className="text-lg font-bold text-app-text">
              {tr.crm.quotes.edit.notEditableTitle}
            </h1>
            <p className="mt-2 text-sm text-app-muted">{tr.crm.quotes.edit.notEditableMessage}</p>
          </div>
        </AppShell>
      );
    }
  }

  return (
    <AppShell>
      <BackLink
        to={quote ? `/teklifler/${quote.id}` : '/teklifler'}
        label={isEdit ? tr.crm.quotes.edit.back : tr.crm.quotes.title}
      />

      <div
        className="mt-6"
        onPointerDownCapture={unsaved.markTouched}
        onKeyDownCapture={unsaved.markTouched}
      >
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-lg font-bold text-app-text">
            {quote ? (
              <>
                {tr.crm.quotes.edit.title} — {quote.quoteNumber}
              </>
            ) : (
              tr.crm.quotes.form.newTitle
            )}
          </h1>
          <div className="flex items-center gap-2">
            {canSaveDraft && (
              <CircleIconButton
                icon={FilePenLine}
                tooltip={tr.crm.quotes.form.saveDraft}
                disabled={isSubmitting || mutation.isPending}
                onClick={() => runSave(undefined, true)}
              />
            )}
            <CircleIconButton
              icon={Save}
              type="submit"
              form={QUOTE_FORM_ID}
              tooltip={isEdit ? tr.crm.quotes.edit.submit : tr.crm.quotes.form.submit}
              disabled={isSubmitting || mutation.isPending}
            />
          </div>
        </div>

        <form id={QUOTE_FORM_ID} onSubmit={onSubmit} className="mt-6 flex flex-col gap-6">
          <FormError message={apiErrorMessage} />

          <QuoteMetaFields
            accountSlot={
              quote ? (
                <div>
                  <p className="text-xs font-semibold text-app-muted">
                    {tr.crm.quotes.edit.accountLabel}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-app-text">{quote.account.name}</p>
                </div>
              ) : (
                <div>
                  <Controller
                    name="accountId"
                    control={control}
                    render={({ field }) => (
                      <AccountAutocomplete
                        label={tr.crm.quotes.form.accountLabel}
                        required
                        placeholder={tr.crm.quotes.form.accountPlaceholder}
                        hint={tr.crm.quotes.form.accountHint}
                        error={errors.accountId?.message}
                        value={field.value}
                        onChange={field.onChange}
                        loadAllWhenEmpty
                        trailingAction={
                          <Button
                            type="button"
                            variant="navy"
                            className="shrink-0"
                            onClick={() => setIsNewAccountModalOpen(true)}
                          >
                            {tr.crm.quotes.form.newAccountButton}
                          </Button>
                        }
                      />
                    )}
                  />
                  {selectedAccountId && (revisionSummaryQuery.data?.count ?? 0) > 0 && (
                    <p className="mt-1.5 text-xs font-semibold text-app-danger">
                      {tr.crm.quotes.form.accountRevisionWarning(revisionSummaryQuery.data!.count)}
                    </p>
                  )}
                </div>
              )
            }
            accountId={selectedAccountId || undefined}
            contactTrailingAction={
              !isEdit ? (
                <Button
                  type="button"
                  variant="navy"
                  className="shrink-0"
                  disabled={!selectedAccountId}
                  onClick={() => setIsNewContactModalOpen(true)}
                >
                  {tr.crm.quotes.form.newContactButton}
                </Button>
              ) : undefined
            }
            senderOptions={senderOptions}
            values={{
              contactId: watch('contactId') ?? '',
              quoteDate: watch('quoteDate') ?? '',
              leadTime: watch('leadTime') ?? '',
              validityPeriod: watch('validityPeriod') ?? '',
              paymentMethod: watch('paymentMethod') ?? '',
              ibanSelections: watch('ibanSelections') ?? [],
              quoteCurrency,
              templateId: watch('templateId') ?? '',
              senderId: watch('senderId') ?? '',
            }}
            onChange={(field, value) => setValue(field, value as never, { shouldValidate: true })}
            errors={{
              contactId: errors.contactId?.message,
              quoteDate: errors.quoteDate?.message,
              leadTime: errors.leadTime?.message,
              validityPeriod: errors.validityPeriod?.message,
              paymentMethod: errors.paymentMethod?.message,
              ibanSelections: errors.ibanSelections?.message,
              quoteCurrency: errors.quoteCurrency?.message,
              templateId: errors.templateId?.message,
              senderId: errors.senderId?.message,
            }}
            onRequestAddPaymentMethod={
              !isEdit ? () => setActiveOptionModal('paymentMethod') : undefined
            }
            onRequestAddIban={!isEdit ? () => setActiveOptionModal('iban') : undefined}
            ibanCurrentInfo={
              quote
                ? quote.ibanAccounts && quote.ibanAccounts.length > 0
                  ? quote.ibanAccounts.map((account) => ({
                      bankName: account.bankName,
                      ibanNumber: account.iban,
                    }))
                  : null
                : undefined
            }
          />

          <TextField
            label={isEdit ? tr.crm.quotes.edit.titleLabel : tr.crm.quotes.form.titleLabel}
            placeholder={tr.crm.quotes.form.titlePlaceholder}
            hint={tr.crm.quotes.form.titleHint}
            error={errors.title?.message}
            {...register('title')}
          />

          {isSpreadsheetMode ? (
            <QuoteSpreadsheetCard
              source={sourceSpreadsheetId && !excelTemplateId ? sheetSource : undefined}
              sourceText={
                excelTemplateId && quoteSheet
                  ? tr.quoteExcelTemplates.sourceName(quoteSheet.sourceName)
                  : undefined
              }
              value={quoteSheet}
              onChange={handleSheetEdited}
              onSheetChange={(sheetId) => {
                sheetSource.selectSheet(sheetId);
                setEditedSheet(null);
                setSheetEditVersion((version) => version + 1);
              }}
              onRemove={
                isEdit
                  ? undefined
                  : () => {
                      clearSpreadsheetSource();
                      setExcelTemplateId(null);
                      setEditedSheet(null);
                      setValue('spreadsheetMode', false);
                    }
              }
              totalsSlot={
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <TextField
                    label={`${tr.quoteSpreadsheet.subtotalLabel} (${quoteCurrency})`}
                    required
                    inputMode="decimal"
                    error={errors.spreadsheetSubtotal?.message}
                    {...register('spreadsheetSubtotal')}
                  />
                  <TextField
                    label={`${tr.quoteSpreadsheet.vatAmountLabel} (${quoteCurrency})`}
                    inputMode="decimal"
                    error={errors.spreadsheetVatAmount?.message}
                    {...register('spreadsheetVatAmount')}
                  />
                </div>
              }
            />
          ) : (
            <QuoteItemLinesCard
              sheetLayout
              texts={{
                title: tr.crm.quotes.form.summaryTitle,
                emptyState: tr.crm.quotes.form.summaryFormEmpty,
              }}
              productListId={selectedProductListId}
              productListOptions={(productListsQuery.data?.data ?? []).map((productList) => ({
                value: productList.id,
                label: productList.name,
              }))}
              productListError={errors.productListId?.message}
              onProductListChange={(value) =>
                setValue('productListId', value, { shouldValidate: true })
              }
              onRequestAddProductList={() => setIsNewProductModalOpen(true)}
              onRequestCreateProductList={() => setIsNewProductListModalOpen(true)}
              itemKeys={fields.map((field) => field.id)}
              items={watchedItems ?? []}
              itemErrors={itemRowErrors}
              itemsError={errors.items?.message}
              defaultVatPct={defaultVatPct}
              onAddItem={(groupId) =>
                append({
                  productId: '',
                  quantity: '1',
                  // Urun secilene kadar tenant'in varsayilan birimi (UnitOption.isDefault) on-secili gelir.
                  unit: unitOptionsQuery.data?.find((option) => option.isDefault)?.label ?? '',
                  unitPrice: '',
                  currency: quoteCurrency || 'TRY',
                  discountPct: '0',
                  vatPct: defaultVatPct,
                  brand: '',
                  groupId,
                })
              }
              onRemoveItem={remove}
              onMoveItem={move}
              onItemChange={(index, field, value) =>
                setValue(`items.${index}.${field}` as const, value as never, {
                  shouldValidate: true,
                })
              }
              onRequestAddBrand={(index) => {
                setBrandTargetIndex(index);
                setActiveOptionModal('brand');
              }}
              onProductFreeTextChange={(index, text) =>
                setValue(`items.${index}.productName`, text)
              }
              groupItemsByProduct={watch('groupItemsByProduct') ?? false}
              onGroupItemsByProductChange={handleGroupItemsByProductChange}
              productGroups={productGroups}
              onAddGroup={handleAddGroup}
              onRemoveGroup={handleRemoveGroup}
              onGroupNameChange={handleGroupNameChange}
              groupPricingEnabled={watch('groupPricingEnabled') ?? false}
              onGroupPricingEnabledChange={handleGroupPricingEnabledChange}
              onGroupPriceChange={handleGroupPriceChange}
              quoteCurrency={quoteCurrency}
              headerActions={
                isEdit ? undefined : (
                  <QuoteItemsExcelImport
                    onImported={handleExcelImported}
                    onPickSpreadsheet={canPickSpreadsheet ? handlePickSpreadsheet : undefined}
                    onPickExcelTemplate={
                      canPickExcelTemplate ? (t) => void handlePickExcelTemplate(t) : undefined
                    }
                  />
                )
              }
              footer={
                <QuoteExchangeRatesSection
                  quoteCurrency={quoteCurrency}
                  totalsByCurrency={summaryTotalsByCurrency}
                  value={exchangeRates}
                  onChange={setExchangeRates}
                />
              }
            />
          )}

          <div className="flex flex-col gap-4">
            <div>
              <TextareaField
                label={
                  isEdit
                    ? tr.crm.quotes.edit.paymentTermsLabel
                    : tr.crm.quotes.form.paymentTermsLabel
                }
                placeholder={tr.crm.quotes.form.paymentTermsPlaceholder}
                hint={tr.crm.quotes.form.paymentTermsHint}
                error={errors.paymentTerms?.message}
                {...register('paymentTerms')}
              />
              <TermsDefaultLink />
            </div>
            <div>
              <TextareaField
                label={
                  isEdit ? tr.crm.quotes.edit.salesTermsLabel : tr.crm.quotes.form.salesTermsLabel
                }
                placeholder={tr.crm.quotes.form.salesTermsPlaceholder}
                hint={tr.crm.quotes.form.salesTermsHint}
                error={errors.salesTerms?.message}
                {...register('salesTerms')}
              />
              <TermsDefaultLink />
            </div>
            <div>
              <TextareaField
                label={
                  isEdit
                    ? tr.crm.quotes.edit.deliveryTermsLabel
                    : tr.crm.quotes.form.deliveryTermsLabel
                }
                placeholder={tr.crm.quotes.form.deliveryTermsPlaceholder}
                hint={tr.crm.quotes.form.deliveryTermsHint}
                error={errors.deliveryTerms?.message}
                {...register('deliveryTerms')}
              />
              <TermsDefaultLink />
            </div>
            <div>
              <TextareaField
                label={
                  isEdit
                    ? tr.crm.quotes.edit.generalTermsLabel
                    : tr.crm.quotes.form.generalTermsLabel
                }
                placeholder={tr.crm.quotes.form.generalTermsPlaceholder}
                hint={tr.crm.quotes.form.generalTermsHint}
                error={errors.generalTerms?.message}
                {...register('generalTerms')}
              />
              <TermsDefaultLink />
            </div>
          </div>

          {!isEdit && (
            <div className="rounded-lg border border-app-border bg-app-surface p-4">
              <Controller
                name="hasOpportunity"
                control={control}
                render={({ field }) => (
                  <div className="flex items-center gap-2">
                    <Switch checked={field.value ?? false} onChange={field.onChange} />
                    <span className="text-sm font-semibold text-app-text">
                      {tr.crm.quotes.form.opportunityCheckboxLabel}
                    </span>
                  </div>
                )}
              />
              {hasOpportunity && (
                <div className="mt-4 flex flex-col gap-4">
                  <TextField
                    label={tr.crm.quotes.form.opportunityNameLabel}
                    required
                    hint={tr.crm.quotes.form.opportunityNameHint}
                    error={errors.opportunityName?.message}
                    {...register('opportunityName')}
                  />
                  <Select
                    label={tr.crm.quotes.form.opportunityStageLabel}
                    hint={tr.crm.quotes.form.opportunityStageHint}
                    options={STAGE_OPTIONS}
                    error={errors.opportunityStage?.message}
                    {...register('opportunityStage')}
                  />
                  <Controller
                    name="opportunityValue"
                    control={control}
                    render={({ field }) => (
                      <DecimalField
                        label={tr.crm.quotes.form.opportunityValueLabel}
                        hint={tr.crm.quotes.form.opportunityValueHint}
                        error={errors.opportunityValue?.message}
                        value={field.value}
                        onValueChange={field.onChange}
                      />
                    )}
                  />
                </div>
              )}
            </div>
          )}

          {isRevisionMode && (
            <TextareaField
              label={tr.crm.quotes.edit.revisionNoteLabel}
              required
              placeholder={tr.crm.quotes.edit.revisionNotePlaceholder}
              hint={tr.crm.quotes.edit.revisionNoteHint}
              value={revisionNote}
              onChange={(event) => setRevisionNote(event.target.value)}
              error={
                revisionNoteTouched && !revisionNote.trim()
                  ? tr.crm.quotes.edit.revisionNoteRequired
                  : undefined
              }
            />
          )}

          <div className={canSaveDraft ? 'grid grid-cols-3 gap-4' : 'grid grid-cols-2 gap-4'}>
            <Button
              type="button"
              variant="danger"
              className="w-full border border-white"
              onClick={() =>
                leaveGuard.requestNavigation(quote ? `/teklifler/${quote.id}` : '/teklifler')
              }
            >
              {isEdit ? tr.crm.quotes.edit.cancel : tr.crm.quotes.form.cancel}
            </Button>
            {canSaveDraft && (
              <Button
                type="button"
                variant="secondary"
                className="w-full bg-white! hover:bg-app-brand/10!"
                disabled={isSubmitting || mutation.isPending}
                onClick={() => runSave(undefined, true)}
              >
                {tr.crm.quotes.form.saveDraft}
              </Button>
            )}
            <Button type="submit" className="w-full" disabled={isSubmitting || mutation.isPending}>
              {isSubmitting || mutation.isPending
                ? isEdit
                  ? tr.crm.quotes.edit.submitting
                  : tr.crm.quotes.form.submitting
                : isEdit
                  ? tr.crm.quotes.edit.submit
                  : tr.crm.quotes.form.submit}
            </Button>
          </div>
        </form>
      </div>

      {activeOptionModal === 'paymentMethod' && (
        <AddOptionModal
          title={tr.crm.quotes.form.paymentMethodNewModalTitle}
          fieldLabel={tr.crm.quotes.form.paymentMethodNewFieldLabel}
          placeholder={tr.crm.quotes.form.paymentMethodNewPlaceholder}
          successMessage={tr.crm.quotes.form.paymentMethodNewSuccess}
          createMutation={createPaymentMethodOptionMutation}
          onClose={() => setActiveOptionModal(null)}
          onCreated={(label) => {
            setValue('paymentMethod', label, { shouldValidate: true });
            setActiveOptionModal(null);
          }}
        />
      )}
      {activeOptionModal === 'iban' && (
        <AddIbanOptionModal
          onClose={() => setActiveOptionModal(null)}
          onCreated={(option) => {
            setValue(
              'ibanSelections',
              [...(watch('ibanSelections') ?? []), encodeIbanOptionSelection(option.id)],
              { shouldValidate: true, shouldDirty: true },
            );
            setActiveOptionModal(null);
          }}
        />
      )}
      {activeOptionModal === 'brand' && (
        <AddOptionModal
          title={tr.crm.products.form.brandNewModalTitle}
          fieldLabel={tr.crm.products.form.brandNewFieldLabel}
          placeholder={tr.crm.products.form.brandNewPlaceholder}
          successMessage={tr.crm.products.form.brandNewSuccess}
          createMutation={createBrandOptionMutation}
          onClose={() => {
            setActiveOptionModal(null);
            setBrandTargetIndex(null);
          }}
          onCreated={(label) => {
            if (brandTargetIndex !== null) {
              setValue(`items.${brandTargetIndex}.brand`, label);
            }
            setActiveOptionModal(null);
            setBrandTargetIndex(null);
          }}
        />
      )}
      {isNewProductListModalOpen && (
        <AddProductListModal
          onClose={() => setIsNewProductListModalOpen(false)}
          onCreated={(productList) => {
            setValue('productListId', productList.id, { shouldValidate: true });
            setIsNewProductListModalOpen(false);
          }}
        />
      )}
      {isNewProductModalOpen && (
        <NewProductModal
          defaultProductListId={selectedProductListId}
          onClose={() => setIsNewProductModalOpen(false)}
          onCreated={handleProductCreated}
        />
      )}
      {isNewAccountModalOpen && (
        <NewAccountModal
          onClose={() => setIsNewAccountModalOpen(false)}
          onCreated={handleAccountCreated}
        />
      )}
      {isNewContactModalOpen && selectedAccountId && (
        <QuoteNewContactModal
          accountId={selectedAccountId}
          accountName={selectedAccountQuery.data?.name ?? ''}
          onClose={() => setIsNewContactModalOpen(false)}
          onCreated={handleContactCreated}
        />
      )}
      {leaveGuard.pendingPath && (
        <UnsavedQuoteChangesModal
          isEdit={isEdit}
          isSaving={isSavingBeforeLeave}
          onSave={handleSaveBeforeLeave}
          onDiscard={leaveGuard.confirmNavigation}
          onStay={leaveGuard.cancelNavigation}
        />
      )}
    </AppShell>
  );
}
