import { DecimalField } from '../../components/ui/decimal-field';
import {
  DEFAULT_GROUP_VAT_PCT,
  deriveGrossPrice,
  deriveNetPrice,
  type GroupPriceValues,
} from '../../lib/group-price';
import { tr } from '../../i18n/tr';

interface GroupPriceFieldsProps {
  values: GroupPriceValues;
  onChange: (patch: GroupPriceValues) => void;
}

/**
 * KDV hariç fiyat + KDV oranı + KDV dahil fiyat. KDV hariç ya da oran değişince KDV
 * dahil tutar yeniden hesaplanır; KDV dahil tutar elle girilince KDV hariç tutar
 * mevcut orana göre geri hesaplanır (oran sabit kalır).
 */
export function GroupPriceFields({ values, onChange }: GroupPriceFieldsProps) {
  const vatPct = values.vatPct ?? DEFAULT_GROUP_VAT_PCT;
  const texts = tr.crm.quotes.form;
  return (
    <div className="flex flex-col gap-1">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <DecimalField
          label={texts.groupNetPriceLabel}
          value={values.netPrice}
          onValueChange={(netPrice) =>
            onChange({ netPrice, price: deriveGrossPrice(netPrice, vatPct) })
          }
        />
        <DecimalField
          label={texts.groupVatPctLabel}
          value={vatPct}
          onValueChange={(nextVatPct) =>
            onChange({
              vatPct: nextVatPct,
              price: deriveGrossPrice(values.netPrice, nextVatPct),
            })
          }
        />
        <DecimalField
          label={texts.groupPriceLabel}
          value={values.price}
          onValueChange={(price) => onChange({ price, netPrice: deriveNetPrice(price, vatPct) })}
        />
      </div>
      <p className="text-xs text-app-muted">{texts.groupPriceHint}</p>
    </div>
  );
}
