/**
 * Kalender proyek: akhir pekan dan hari libur khusus.
 * Durasi tugas dihitung dalam hari kerja.
 */
import {
  addCalendarDays,
  dayOfWeek,
  isAfter,
  parseISODate,
  type ISODate,
  eachDay,
} from './dates.js';

export interface Calendar {
  weekendDays: number[];
  holidays: Set<ISODate>;
}

export const DEFAULT_WEEKEND_DAYS = [0, 6];

export class CalendarError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CalendarError';
  }
}

/** Memeriksa daftar akhir pekan: angka 0-6, unik, tidak boleh ketujuh hari. */
export function validateWeekendDays(days: number[]): void {
  if (!Array.isArray(days)) {
    throw new CalendarError('Akhir pekan harus berupa daftar hari.');
  }
  for (const day of days) {
    if (!Number.isInteger(day) || day < 0 || day > 6) {
      throw new CalendarError('Angka hari harus bilangan bulat 0 (Minggu) sampai 6 (Sabtu).');
    }
  }
  if (new Set(days).size !== days.length) {
    throw new CalendarError('Daftar akhir pekan tidak boleh berisi hari yang sama dua kali.');
  }
  if (new Set(days).size === 7) {
    throw new CalendarError('Akhir pekan tidak boleh mencakup ketujuh hari.');
  }
}

export function parseWeekendDays(value: string | null | undefined): number[] {
  if (!value) return [...DEFAULT_WEEKEND_DAYS];
  const parsed = value
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .map((part) => Number(part));
  if (parsed.length === 0) return [...DEFAULT_WEEKEND_DAYS];
  validateWeekendDays(parsed);
  return parsed;
}

export function serializeWeekendDays(days: number[]): string {
  return [...new Set(days)].sort((a, b) => a - b).join(',');
}

export function createCalendar(
  weekendDays: number[] = DEFAULT_WEEKEND_DAYS,
  holidays: Iterable<ISODate> = [],
): Calendar {
  validateWeekendDays(weekendDays);
  return { weekendDays: [...weekendDays], holidays: new Set(holidays) };
}

export function isWeekend(calendar: Calendar, date: ISODate): boolean {
  return calendar.weekendDays.includes(dayOfWeek(date));
}

export function isHoliday(calendar: Calendar, date: ISODate): boolean {
  return calendar.holidays.has(date);
}

/** Hari kerja = bukan akhir pekan dan bukan hari libur. */
export function isWorkingDay(calendar: Calendar, date: ISODate): boolean {
  return !isWeekend(calendar, date) && !isHoliday(calendar, date);
}

/** `date` sendiri bila hari kerja, jika tidak maju ke hari kerja berikutnya. */
export function nextWorkingDay(calendar: Calendar, date: ISODate): ISODate {
  let cursor = date;
  let guard = 0;
  while (!isWorkingDay(calendar, cursor)) {
    cursor = addCalendarDays(cursor, 1);
    guard += 1;
    if (guard > 3650) {
      throw new CalendarError('Tidak menemukan hari kerja dalam 10 tahun. Periksa kalender.');
    }
  }
  return cursor;
}

/** Hari kerja terakhir pada atau sebelum `date`. */
export function previousWorkingDay(calendar: Calendar, date: ISODate): ISODate {
  let cursor = date;
  let guard = 0;
  while (!isWorkingDay(calendar, cursor)) {
    cursor = addCalendarDays(cursor, -1);
    guard += 1;
    if (guard > 3650) {
      throw new CalendarError('Tidak menemukan hari kerja dalam 10 tahun. Periksa kalender.');
    }
  }
  return cursor;
}

/**
 * Menggeser `date` sebanyak `count` hari kerja (count boleh negatif).
 * `date` wajib merupakan hari kerja.
 */
export function shiftWorkingDays(calendar: Calendar, date: ISODate, count: number): ISODate {
  if (!Number.isInteger(count)) {
    throw new CalendarError('Perpindahan hari kerja harus bilangan bulat.');
  }
  if (!isWorkingDay(calendar, date)) {
    throw new CalendarError(`Perpindahan hari kerja hanya berlaku dari hari kerja: ${date}`);
  }
  if (count === 0) return date;

  const step = count > 0 ? 1 : -1;
  let remaining = Math.abs(count);
  let cursor = date;
  let guard = 0;
  while (remaining > 0) {
    cursor = addCalendarDays(cursor, step);
    guard += 1;
    if (guard > 365_000) {
      throw new CalendarError('Perpindahan hari kerja terlalu jauh.');
    }
    if (isWorkingDay(calendar, cursor)) remaining -= 1;
  }
  return cursor;
}

/** Jumlah hari kerja dari `from` sampai `to` inklusif (0 bila `to` sebelum `from`). */
export function workingDaysBetween(calendar: Calendar, from: ISODate, to: ISODate): number {
  if (isAfter(from, to)) return 0;
  let count = 0;
  for (const day of eachDay(from, to)) {
    if (isWorkingDay(calendar, day)) count += 1;
  }
  return count;
}

/** Daftar hari kerja pada rentang inklusif. */
export function workingDaysIn(calendar: Calendar, from: ISODate, to: ISODate): ISODate[] {
  if (isAfter(from, to)) return [];
  return eachDay(from, to).filter((day) => isWorkingDay(calendar, day));
}

/** Validasi rentang tahun kalender supaya iterasi tanggal tetap wajar. */
export function assertReasonableRange(from: ISODate, to: ISODate): void {
  const days = Math.abs(
    (parseISODate(to).getTime() - parseISODate(from).getTime()) / 86_400_000,
  );
  if (days > 50_000) {
    throw new CalendarError('Rentang tanggal terlalu besar.');
  }
}
