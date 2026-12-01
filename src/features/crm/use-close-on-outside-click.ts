import { type RefObject, useEffect } from 'react';

/** Acik menu disina tiklayinca kapatir - export-menu-button.tsx'teki ayni desen. */
export function useCloseOnOutsideClick(
  ref: RefObject<HTMLDivElement | null>,
  open: boolean,
  close: () => void,
) {
  useEffect(() => {
    if (!open) return;
    function handleClickOutside(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) close();
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [ref, open, close]);
}
