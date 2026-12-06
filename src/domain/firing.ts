import type { FiringResult } from '../db/types.ts';

// Firing notes: what went in the kiln, what she set, and how it came out, so a good
// result can be repeated. Her kiln has its own app for running programs; this is the
// notebook beside it.

export const FIRING_PROCESSES: { value: string; label: string }[] = [
  { value: 'full_fuse', label: 'Full fuse' },
  { value: 'tack_fuse', label: 'Tack fuse' },
  { value: 'contour', label: 'Contour fuse' },
  { value: 'slump', label: 'Slump' },
  { value: 'drape', label: 'Drape' },
  { value: 'fire_polish', label: 'Fire polish' },
  { value: 'other', label: 'Something else' },
];

export function processLabel(value: string): string {
  return FIRING_PROCESSES.find((p) => p.value === value)?.label ?? 'Firing';
}

export const FIRING_RESULTS: { value: FiringResult; label: string; icon: 'heart' | 'thumbs-up-outline' | 'refresh' }[] = [
  { value: 'loved', label: 'Loved it', icon: 'heart' },
  { value: 'okay', label: 'It was okay', icon: 'thumbs-up-outline' },
  { value: 'redo', label: 'Do it differently', icon: 'refresh' },
];

export function resultLabel(value: FiringResult | null): string | null {
  return FIRING_RESULTS.find((r) => r.value === value)?.label ?? null;
}

export type FiringInput = {
  fired_on: string;
  process: string;
  settings: string;
  result: FiringResult | null;
  result_notes: string;
  before_photo_uri: string | null;
  after_photo_uri: string | null;
};

export type FiringFields = {
  fired_on: string;
  process: string;
  settings: string | null;
  result: FiringResult | null;
  result_notes: string | null;
  before_photo_uri: string | null;
  after_photo_uri: string | null;
};

export function emptyFiringInput(today: string): FiringInput {
  return { fired_on: today, process: 'full_fuse', settings: '', result: null, result_notes: '', before_photo_uri: null, after_photo_uri: null };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Nothing is required but the day and the kind of firing, which always have a value. */
export function firingFields(input: FiringInput): FiringFields {
  return {
    fired_on: DAY.test(input.fired_on) ? input.fired_on : new Date().toISOString().slice(0, 10),
    process: input.process || 'other',
    settings: input.settings.trim() || null,
    result: input.result,
    result_notes: input.result_notes.trim() || null,
    before_photo_uri: input.before_photo_uri,
    after_photo_uri: input.after_photo_uri,
  };
}

/** A day moved by `days`, for the ‹ › buttons, so she never has to type a date. */
export function shiftDay(day: string, days: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "Today", "Yesterday", or "Sat, Dec 5". `today` is YYYY-MM-DD in her own time zone. */
export function dayLabel(day: string, today: string): string {
  if (day === today) return 'Today';
  if (day === shiftDay(today, -1)) return 'Yesterday';
  const d = new Date(`${day}T12:00:00Z`);
  const sameYear = day.slice(0, 4) === today.slice(0, 4);
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: sameYear ? undefined : 'numeric', timeZone: 'UTC' });
}

/** Today as YYYY-MM-DD in the phone's own time zone (toISOString would give London's date in the evening). */
export function localToday(now = new Date()): string {
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${m}-${d}`;
}
