/**
 * Label hari untuk antarmuka bahasa Indonesia.
 * Indeks mengikuti konvensi kalender proyek: 0 = Minggu ... 6 = Sabtu.
 */
export const DAY_NAMES = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

export const DAY_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;

export function dayName(day: number): string {
  return DAY_NAMES[day] ?? '-';
}

export function dayShortName(day: number): string {
  return DAY_SHORT[day] ?? '-';
}

/** Daftar nama hari yang masih dianggap hari kerja. */
export function workingDayNames(weekendDays: number[]): string {
  const names = DAY_NAMES.filter((_, day) => !weekendDays.includes(day));
  return names.length > 0 ? names.join(', ') : 'tidak ada';
}
