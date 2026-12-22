import type { WarehouseSlot, WarehouseStorageElement } from '../../lib/api';
import { tr } from '../../i18n/tr';

/** "A1 · 3. kat · 2. göz"; a floor area has no levels to mention. */
export function slotLabel(
  element: Pick<WarehouseStorageElement, 'code' | 'type'>,
  slot: Pick<WarehouseSlot, 'level' | 'bay'>,
): string {
  const strings = tr.crm.warehouseMap;
  return element.type === 'AREA'
    ? strings.areaSlot(element.code, slot.bay)
    : strings.slot(element.code, slot.level, slot.bay);
}
