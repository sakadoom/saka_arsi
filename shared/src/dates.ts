/**
 * Utilitas tanggal. Semua tanggal diperlakukan sebagai tanggal UTC murni
 * (tanpa zona waktu lokal) agar tidak ada pergeseran satu hari.
 * Format penyimpanan: string ISO `YYYY-MM-DD`.
 */

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export type ISODate = string;

function pad(value: number): string {
  return value.toString().padStart(2, '0');
}

/** Format sebuah Date (dibaca sebagai UTC) menjadi `YYYY-MM-DD`. */
export function toISODate(date: Date): ISODate {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** Memeriksa apakah string berbentuk tanggal ISO `YYYY-MM-DD` yang valid. */
export function isValidISODate(value: unknown): value is ISODate {
  if (typeof value !== 'string' || !ISO_DATE_RE.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return false;
  return toISODate(date) === value;
}

/** Mengubah `YYYY-MM-DD` menjadi Date pada tengah malam UTC. */
export function parseISODate(value: ISODate): Date {
  if (!isValidISODate(value)) {
    throw new Error(`Tanggal tidak valid: ${String(value)}`);
  }
  return new Date(`${value}T00:00:00.000Z`);
}

/** Menambah/mengurangi sejumlah hari kalender. */
export function addCalendarDays(value: ISODate, days: number): ISODate {
  const date = parseISODate(value);
  date.setUTCDate(date.getUTCDate() + days);
  return toISODate(date);
}

/** Hari dalam seminggu (0 = Minggu, 6 = Sabtu) menurut UTC. */
export function dayOfWeek(value: ISODate): number {
  return parseISODate(value).getUTCDay();
}

/** Perbandingan leksikografis aman karena format ISO selalu sama panjang. */
export function compareISODate(a: ISODate, b: ISODate): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function isBefore(a: ISODate, b: ISODate): boolean {
  return compareISODate(a, b) < 0;
}

export function isAfter(a: ISODate, b: ISODate): boolean {
  return compareISODate(a, b) > 0;
}

export function minISODate(values: ISODate[]): ISODate | null {
  if (values.length === 0) return null;
  return values.reduce((acc, value) => (compareISODate(value, acc) < 0 ? value : acc));
}

export function maxISODate(values: ISODate[]): ISODate | null {
  if (values.length === 0) return null;
  return values.reduce((acc, value) => (compareISODate(value, acc) > 0 ? value : acc));
}

/** Selisih hari kalender `b - a` (dapat negatif). */
export function diffCalendarDays(a: ISODate, b: ISODate): number {
  const start = parseISODate(a).getTime();
  const end = parseISODate(b).getTime();
  return Math.round((end - start) / 86_400_000);
}

/** Daftar tanggal dari `a` sampai `b` inklusif. */
export function eachDay(a: ISODate, b: ISODate): ISODate[] {
  const result: ISODate[] = [];
  if (isAfter(a, b)) return result;
  let cursor = a;
  while (!isAfter(cursor, b)) {
    result.push(cursor);
    cursor = addCalendarDays(cursor, 1);
  }
  return result;
}

/** Tanggal hari ini (UTC) dalam format `YYYY-MM-DD`. */
export function todayISODate(): ISODate {
  return toISODate(new Date());
}

/** Menampilkan tanggal ISO sebagai `DD/MM/YYYY` untuk antarmuka. */
export function formatISODateID(value: ISODate | null | undefined): string {
  if (!value || !isValidISODate(value)) return '-';
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}
