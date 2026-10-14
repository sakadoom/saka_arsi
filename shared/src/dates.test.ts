import { describe, expect, it } from 'vitest';
import {
  addCalendarDays,
  compareISODate,
  dayOfWeek,
  diffCalendarDays,
  eachDay,
  formatISODateID,
  isValidISODate,
  maxISODate,
  minISODate,
  parseISODate,
  toISODate,
} from './dates.js';

describe('dates', () => {
  it('memvalidasi format tanggal ISO', () => {
    expect(isValidISODate('2026-10-23')).toBe(true);
    expect(isValidISODate('2026-2-3')).toBe(false);
    expect(isValidISODate('2026-02-30')).toBe(false);
    expect(isValidISODate('bukan-tanggal')).toBe(false);
    expect(isValidISODate(20261023)).toBe(false);
  });

  it('mengurai tanggal sebagai UTC murni tanpa pergeseran hari', () => {
    const date = parseISODate('2026-10-23');
    expect(date.getUTCFullYear()).toBe(2026);
    expect(date.getUTCMonth()).toBe(9);
    expect(date.getUTCDate()).toBe(23);
    expect(date.getUTCHours()).toBe(0);
    expect(toISODate(date)).toBe('2026-10-23');
  });

  it('menolak tanggal tidak valid saat diurai', () => {
    expect(() => parseISODate('2026-13-01')).toThrow(/tidak valid/i);
  });

  it('menambah dan mengurangi hari kalender melewati batas bulan', () => {
    expect(addCalendarDays('2026-10-23', 3)).toBe('2026-10-26');
    expect(addCalendarDays('2026-10-01', -1)).toBe('2026-09-30');
    expect(addCalendarDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('menghitung hari dalam seminggu (0 = Minggu)', () => {
    expect(dayOfWeek('2026-10-25')).toBe(0);
    expect(dayOfWeek('2026-10-24')).toBe(6);
    expect(dayOfWeek('2026-10-23')).toBe(5);
  });

  it('membandingkan tanggal', () => {
    expect(compareISODate('2026-10-23', '2026-10-23')).toBe(0);
    expect(compareISODate('2026-10-22', '2026-10-23')).toBe(-1);
    expect(compareISODate('2026-11-01', '2026-10-23')).toBe(1);
  });

  it('mengambil nilai minimum dan maksimum', () => {
    expect(minISODate(['2026-10-23', '2026-10-19', '2026-11-02'])).toBe('2026-10-19');
    expect(maxISODate(['2026-10-23', '2026-10-19', '2026-11-02'])).toBe('2026-11-02');
    expect(minISODate([])).toBeNull();
    expect(maxISODate([])).toBeNull();
  });

  it('menghitung selisih hari kalender dan daftar rentang', () => {
    expect(diffCalendarDays('2026-10-19', '2026-10-23')).toBe(4);
    expect(diffCalendarDays('2026-10-23', '2026-10-19')).toBe(-4);
    expect(eachDay('2026-10-23', '2026-10-26')).toEqual([
      '2026-10-23',
      '2026-10-24',
      '2026-10-25',
      '2026-10-26',
    ]);
    expect(eachDay('2026-10-26', '2026-10-23')).toEqual([]);
  });

  it('memformat tanggal untuk antarmuka bahasa Indonesia', () => {
    expect(formatISODateID('2026-10-23')).toBe('23/10/2026');
    expect(formatISODateID(null)).toBe('-');
  });
});
