import { useCallback, useState } from 'react';

/**
 * Formun "kaydedilmemis degisiklik var mi" durumunu, react-hook-form'un isDirty'sine
 * guvenmeden, serilestirilmis bir snapshot'in baz cizgiyle (baseline) karsilastirilmasiyla
 * hesaplar. Gerekce: bazi formlar (orn. teklif formu) alanlari shouldDirty olmadan
 * setValue ile gunceller ve form disi state (gruplar, kurlar, e-tablo) tutar.
 *
 * Baz cizgi, kullanici forma henuz dokunmadigi (`markTouched` cagrilmadigi) VEYA
 * asenkron varsayilanlar (duzenlemede teklif verisi, olusturmada tenant ayarlari vb.)
 * henuz oturmadigi (`settled=false`) surece guncel snapshot'i takip eder - boylece
 * programatik on-doldurmalar "degisiklik" sayilmaz.
 */
export function useSnapshotDirty(snapshot: string, settled: boolean) {
  const [baseline, setBaseline] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  // Render sirasinda state ayarlama (React'in "adjusting state when a prop changes"
  // deseni) - effect'te yapilsaydi bir render boyunca yanlis "dirty" gorunurdu.
  if ((!touched || !settled) && snapshot !== baseline) {
    setBaseline(snapshot);
  }

  const markTouched = useCallback(() => setTouched(true), []);

  return {
    isDirty: touched && settled && baseline !== null && snapshot !== baseline,
    markTouched,
  };
}
