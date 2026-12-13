import { tn } from "./i18n";

// Shared 24-hour time helpers for booking screens.
//
// Courts open 08:00 - 02:00. Hours are counted on the "operating day" the session starts on,
// so after midnight continues past 24: 24 = 00:00 (+1), 25 = 01:00 (+1), 26 = 02:00 (+1).

export const OPENING_HOUR = 8;   // 08:00
export const CLOSING_HOUR = 26;  // 02:00 next day
export const LAST_START_HOUR = CLOSING_HOUR - 1; // 01:00 next day
export const MAX_DURATION = 6;

const pad = (n: number) => String(n).padStart(2, "0");

const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * Earliest bookable operating date (for <input type="date" min>).
 * Until 02:00 the previous day's session is still open, so it stays selectable.
 */
export function minBookingDate(): string {
  const d = new Date();
  d.setHours(d.getHours() - (CLOSING_HOUR - 24));
  return isoDate(d);
}

/** 24-hour label: 21 -> "21:00", 25 -> "01:00 (+1)". */
export function hourLabel(hour: number): string {
  return `${pad(hour % 24)}:00${hour >= 24 ? " (+1)" : ""}`;
}

/** Real start moment of an operating date + hour (hour may be >= 24). */
function slotStart(date: string, hour: number): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d, hour); // Date rolls hour 25 over to 01:00 next day
}

/** True when the slot's start time has already passed (or is happening now). */
export function isPastSlot(date: string, hour: number): boolean {
  if (!date) return false;
  return slotStart(date, hour).getTime() <= Date.now();
}

/** Start-hour options 08:00 ... 01:00 (+1), each flagged disabled when already past. */
export function startHourOptions(date: string) {
  const options = [];
  for (let h = OPENING_HOUR; h <= LAST_START_HOUR; h++) {
    options.push({ value: h, label: hourLabel(h), disabled: isPastSlot(date, h) });
  }
  return options;
}

/** First selectable start hour for a date, or null if every slot has passed. */
export function firstAvailableHour(date: string): number | null {
  return startHourOptions(date).find((o) => !o.disabled)?.value ?? null;
}

/** Longest duration allowed from a start hour (must end by 02:00). */
export function maxDurationFrom(startHour: number): number {
  return Math.min(MAX_DURATION, CLOSING_HOUR - startHour);
}

/** Duration options 1..6 hours, disabled when the booking would run past 02:00. */
export function durationOptions(startHour: number) {
  return Array.from({ length: MAX_DURATION }, (_, i) => i + 1).map((d) => ({
    value: d,
    label: tn(d, "{n} Hour", "{n} Hours"),
    disabled: startHour + d > CLOSING_HOUR,
  }));
}

/** End time label for a start hour + duration, e.g. (23, 3) -> "02:00 (+1)". */
export function endTimeLabel(startHour: number, duration: number): string {
  return hourLabel(startHour + duration);
}

/** Money formatting, e.g. 40 -> "40.00". */
export const rm = (n: number) => n.toFixed(2);
