// What a set is called, notes about it, and when it was started and last edited: shown at the top
// of the panel, and kept with the set wherever it goes (the browser, saved sets, share links).

import type { Scene } from './scene';

export const MAX_TITLE = 80;
export const MAX_NOTES = 2000;

// A set's name as typed, or none when it's blank (the panel then says "Untitled draft").
export function cleanTitle(text: string): string | undefined {
  const trimmed = text.trim().slice(0, MAX_TITLE);
  return trimmed === '' ? undefined : trimmed;
}

// Notes as written, keeping their lines, or none when they're blank.
export function cleanNotes(text: string): string | undefined {
  const trimmed = text.trimEnd().slice(0, MAX_NOTES);
  return trimmed.trim() === '' ? undefined : trimmed;
}

type Dates = Pick<Scene, 'startedAt' | 'editedAt'>;

// The scene without its dates, to tell whether anything else changed.
function withoutDates({ startedAt: _started, editedAt: _edited, ...rest }: Scene): Omit<Scene, keyof Dates> {
  return rest;
}

// `next` as it goes on stage after `previous`, with its dates kept up to date: a set seen for
// the first time is started now; one that changed is edited now, keeping when it was started
// (most changes build a scene without the dates, so they're carried over); and a different set
// opened on stage (one with a start of its own) keeps its own dates.
export function stamped(previous: Scene | undefined, next: Scene, now: Date = new Date()): Scene {
  const time = now.toISOString();
  if (!previous) {
    return { ...next, startedAt: next.startedAt ?? time, editedAt: next.editedAt ?? next.startedAt ?? time };
  }
  if (next.startedAt !== undefined && next.startedAt !== previous.startedAt) {
    return next;
  }
  const startedAt = previous.startedAt ?? time;
  if (JSON.stringify(withoutDates(next)) === JSON.stringify(withoutDates(previous))) {
    return { ...next, startedAt, editedAt: next.editedAt ?? previous.editedAt ?? startedAt };
  }
  return { ...next, startedAt, editedAt: time };
}

const sameDay = (first: Date, second: Date) => first.toDateString() === second.toDateString();

// "Started Nov 23, 2026 · Last edited today at 3:42 PM", or nothing before a set has dates.
export function datesLine(scene: Dates, now: Date = new Date(), locale?: string): string {
  if (!scene.startedAt) {
    return '';
  }
  const day = (date: Date) => date.toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric' });
  const clock = (date: Date) => date.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  const started = new Date(scene.startedAt);
  const edited = new Date(scene.editedAt ?? scene.startedAt);
  const when = sameDay(edited, now) ? `today at ${clock(edited)}` : `${day(edited)} at ${clock(edited)}`;
  return `Started ${day(started)} · Last edited ${when}`;
}
