/**
 * COMM-1 story 06 - the in-app notice list, people's addresses and the "who is missing an address" flag.
 * Pure functions, no network. renderMessage is the app twin of functions/communication/render_message.xs;
 * noticeFixtures.json holds the golden cases both twins run.
 */
import {reasonLabel} from './ruleCatalog';

export interface NoticeValues {
  job: string;
  step: string;
  item_count: number;
  reason: string;
  link: string;
}

const PLACEHOLDER = /\{(job|step|item_count|reason|link)\}/g;

/**
 * Fills a rule's message template. One pass over the TEMPLATE, so a value that itself looks like a placeholder
 * is never filled again. An unknown placeholder is left exactly as written. An empty reason is empty text.
 * The reason is shown as plain words ("missing information"), never the stored code.
 */
export function renderMessage(template: string, values: NoticeValues): string {
  return template.replace(PLACEHOLDER, (_m, key: keyof NoticeValues) => {
    if (key === 'reason') return values.reason === '' ? '' : reasonLabel(values.reason);
    if (key === 'item_count') return String(values.item_count);
    return values[key] ?? '';
  });
}

/** Badge text for the count of open notices. Nothing when there are none; "9+" from ten up. */
export function badgeLabel(count: number): string {
  if (!(count > 0)) return '';
  return count > 9 ? '9+' : String(count);
}

/** "in 15 min", "2 h late". Empty when the notice has no deadline. */
export function deadlineLabel(deadlineMs: number, nowMs: number): string {
  if (!(deadlineMs > 0)) return '';
  const diff = deadlineMs - nowMs;
  const abs = Math.abs(diff);
  const minutes = Math.floor(abs / 60_000);
  const hours = Math.floor(abs / 3_600_000);
  const days = Math.floor(abs / 86_400_000);
  const span = days >= 1 ? `${days} ${days === 1 ? 'day' : 'days'}` : hours >= 1 ? `${hours} h` : `${minutes} min`;
  if (diff >= 0) return minutes < 1 ? 'in under a minute' : `in ${span}`;
  return minutes < 1 ? 'just now due' : `${span} late`;
}

export interface SortableNotice {
  id: number;
  deadline_at: number;
  opened_at: number;
}

/** Soonest deadline first; no deadline last; ties by who opened first. Returns a new list. */
export function sortNotices<T extends SortableNotice>(items: T[]): T[] {
  const key = (n: T) => (n.deadline_at > 0 ? n.deadline_at : Number.MAX_SAFE_INTEGER);
  return [...items].sort((a, b) => key(a) - key(b) || a.opened_at - b.opened_at || a.id - b.id);
}

export const ADDRESS_MAX = 200;

export interface AddressCheck {
  ok: boolean;
  address: string;
  message: string;
}

/** A pipe's address is an id on that pipe (a user id, a number): never a link, never multi-line. */
export function validateAddress(raw: string): AddressCheck {
  const address = raw.trim();
  const fail = (friendly: string): AddressCheck => ({ok: false, address, message: `${friendly} (E-COMM-022)`});
  if (address === '') return fail('Enter the address for this person.');
  if (address.length > ADDRESS_MAX) return fail(`An address can be up to ${ADDRESS_MAX} characters.`);
  if (/[\r\n]/.test(address)) return fail('An address is one line.');
  if (/:\/\//.test(address)) return fail('An address is an id on the pipe, not a web link.');
  return {ok: true, address, message: ''};
}

/** True when an outside pipe is connected and this person has an address on none of them. */
export function flaggedNoOutsideAddress(person: {addresses: Record<string, string>}, connectedOutsideKinds: string[]): boolean {
  if (connectedOutsideKinds.length === 0) return false;
  return !connectedOutsideKinds.some((k) => (person.addresses[k] ?? '') !== '');
}
