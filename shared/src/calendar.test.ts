import { describe, expect, it } from 'vitest';
import {
  CalendarError,
  createCalendar,
  isHoliday,
  isWeekend,
  isWorkingDay,
  nextWorkingDay,
  parseWeekendDays,
  previousWorkingDay,
  serializeWeekendDays,
  shiftWorkingDays,
  validateWeekendDays,
  workingDaysBetween,
  workingDaysIn,
} from './calendar.js';

const cal = createCalendar([0, 6]);

describe('calendar - akhir pekan dan hari libur', () => {
  it('menandai Sabtu dan Minggu sebagai non-hari kerja', () => {
    expect(isWeekend(cal, '2026-10-24')).toBe(true);
    expect(isWeekend(cal, '2026-10-25')).toBe(true);
    expect(isWorkingDay(cal, '2026-10-24')).toBe(false);
    expect(isWorkingDay(cal, '2026-10-26')).toBe(true);
  });

  it('menandai hari libur sebagai non-hari kerja', () => {
    const withHoliday = createCalendar([0, 6], ['2026-10-26']);
    expect(isHoliday(withHoliday, '2026-10-26')).toBe(true);
    expect(isWorkingDay(withHoliday, '2026-10-26')).toBe(false);
  });

  it('mendukung konfigurasi akhir pekan Jumat dan Sabtu', () => {
    const friSat = createCalendar([5, 6]);
    expect(isWorkingDay(friSat, '2026-10-23')).toBe(false);
    expect(isWorkingDay(friSat, '2026-10-25')).toBe(true);
  });
});

describe('calendar - nextWorkingDay', () => {
  it('mengembalikan tanggal itu sendiri bila hari kerja', () => {
    expect(nextWorkingDay(cal, '2026-10-23')).toBe('2026-10-23');
  });

  it('maju ke hari kerja berikutnya bila akhir pekan', () => {
    expect(nextWorkingDay(cal, '2026-10-24')).toBe('2026-10-26');
    expect(nextWorkingDay(cal, '2026-10-25')).toBe('2026-10-26');
  });

  it('maju melewati hari libur berturut-turut', () => {
    const withHoliday = createCalendar([0, 6], ['2026-10-26', '2026-10-27']);
    expect(nextWorkingDay(withHoliday, '2026-10-24')).toBe('2026-10-28');
  });

  it('mencari hari kerja terakhir ke belakang', () => {
    expect(previousWorkingDay(cal, '2026-10-25')).toBe('2026-10-23');
  });
});

describe('calendar - shiftWorkingDays', () => {
  it('vektor 6.11: Jumat 2026-10-23 + 2 hari kerja = Selasa 2026-10-27', () => {
    expect(shiftWorkingDays(cal, '2026-10-23', 2)).toBe('2026-10-27');
  });

  it('perpindahan 0 mengembalikan tanggal yang sama', () => {
    expect(shiftWorkingDays(cal, '2026-10-23', 0)).toBe('2026-10-23');
  });

  it('mendukung perpindahan negatif', () => {
    expect(shiftWorkingDays(cal, '2026-10-26', -1)).toBe('2026-10-23');
    expect(shiftWorkingDays(cal, '2026-10-27', -2)).toBe('2026-10-23');
  });

  it('melompati hari libur', () => {
    const withHoliday = createCalendar([0, 6], ['2026-10-26']);
    expect(shiftWorkingDays(withHoliday, '2026-10-23', 2)).toBe('2026-10-28');
  });

  it('melempar error bila titik awal bukan hari kerja', () => {
    expect(() => shiftWorkingDays(cal, '2026-10-24', 1)).toThrow(CalendarError);
  });
});

describe('calendar - workingDaysBetween', () => {
  it('inklusif tanpa libur', () => {
    expect(workingDaysBetween(cal, '2026-10-23', '2026-10-27')).toBe(3);
    expect(workingDaysBetween(cal, '2026-10-23', '2026-10-23')).toBe(1);
  });

  it('mengurangi hari libur di dalam rentang', () => {
    const withHoliday = createCalendar([0, 6], ['2026-10-26']);
    expect(workingDaysBetween(withHoliday, '2026-10-23', '2026-10-27')).toBe(2);
  });

  it('mengembalikan 0 bila rentang terbalik', () => {
    expect(workingDaysBetween(cal, '2026-10-27', '2026-10-23')).toBe(0);
  });

  it('mendaftar hari kerja dalam rentang', () => {
    expect(workingDaysIn(cal, '2026-10-23', '2026-10-27')).toEqual([
      '2026-10-23',
      '2026-10-26',
      '2026-10-27',
    ]);
  });
});

describe('calendar - validasi dan serde akhir pekan', () => {
  it('menolak daftar berisi ketujuh hari', () => {
    expect(() => validateWeekendDays([0, 1, 2, 3, 4, 5, 6])).toThrow(/ketujuh hari/i);
  });

  it('menolak angka hari di luar 0-6 atau duplikat', () => {
    expect(() => validateWeekendDays([7])).toThrow();
    expect(() => validateWeekendDays([1, 1])).toThrow(/dua kali/i);
  });

  it('menolak nilai non-bulat', () => {
    expect(() => validateWeekendDays([1.5])).toThrow();
  });

  it('mengurai dan menyerialkan daftar akhir pekan', () => {
    expect(parseWeekendDays('0,6')).toEqual([0, 6]);
    expect(parseWeekendDays(null)).toEqual([0, 6]);
    expect(parseWeekendDays('')).toEqual([0, 6]);
    expect(serializeWeekendDays([6, 0, 6])).toBe('0,6');
  });
});
