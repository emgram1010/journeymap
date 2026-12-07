/**
 * MOB-1 — true below 768px wide (the same line AppLayout and Tailwind `md` use).
 *
 * Read synchronously on the first render so a phone never paints the desktop
 * layout first, and kept live so rotating a phone or resizing a window switches
 * layouts without a reload.
 */
import {useEffect, useState} from 'react';
import {PHONE_MEDIA_QUERY} from './phoneModel';

function read(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(PHONE_MEDIA_QUERY).matches
    : false;
}

export function useIsPhone(): boolean {
  const [isPhone, setIsPhone] = useState(read);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(PHONE_MEDIA_QUERY);
    const onChange = () => setIsPhone(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return isPhone;
}
