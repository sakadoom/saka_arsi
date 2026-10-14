import {
  addCalendarDays,
  buildChildrenMap,
  buildWbsNumbers,
  dayOfWeek,
  diffCalendarDays,
  maxISODate,
  minISODate,
  type ISODate,
  type Project,
  type Task,
} from 'shared';

export type ZoomLevel = 'day' | 'week' | 'month';

export const ZOOM_LEVELS: ZoomLevel[] = ['day', 'week', 'month'];

export const ZOOM_LABEL: Record<ZoomLevel, string> = {
  day: 'Hari',
  week: 'Minggu',
  month: 'Bulan',
};

/** Lebar satu hari kalender dalam piksel untuk setiap tingkat zoom. */
export const ZOOM_DAY_WIDTH: Record<ZoomLevel, number> = {
  day: 34,
  week: 13,
  month: 5.4,
};

export const ROW_HEIGHT = 34;
export const HEADER_HEIGHT = 48;
export const TABLE_WIDTH = 620;

export interface TimelineRange {
  start: ISODate;
  end: ISODate;
  days: number;
}

function startOfMonth(iso: ISODate): ISODate {
  return `${iso.slice(0, 7)}-01`;
}

function endOfMonth(iso: ISODate): ISODate {
  const year: number = Number(iso.slice(0, 4));
  const month: number = Number(iso.slice(5, 7));
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${iso.slice(0, 7)}-${String(lastDay).padStart(2, '0')}`;
}

export function computeRange(
  project: Pick<Project, 'startDate'>,
  tasks: Task[],
  zoom: ZoomLevel,
): TimelineRange {
  const dates: ISODate[] = [project.startDate];
  for (const task of tasks) {
    if (task.scheduledStart) dates.push(task.scheduledStart);
    if (task.scheduledEnd) dates.push(task.scheduledEnd);
  }

  let min = (minISODate(dates) ?? project.startDate) as ISODate;
  let max = (maxISODate(dates) ?? project.startDate) as ISODate;

  if (zoom === 'month') {
    min = addCalendarDays(startOfMonth(min), -7);
    max = addCalendarDays(endOfMonth(max), 7);
  } else {
    const padding = zoom === 'day' ? 4 : 10;
    min = addCalendarDays(min, -padding);
    max = addCalendarDays(max, padding);
  }

  return { start: min, end: max, days: diffCalendarDays(min, max) + 1 };
}

export function xOf(range: TimelineRange, date: ISODate, dayWidth: number): number {
  return diffCalendarDays(range.start, date) * dayWidth;
}

export function spanWidth(start: ISODate, end: ISODate, dayWidth: number): number {
  return (diffCalendarDays(start, end) + 1) * dayWidth;
}

export function eachRangeDay(range: TimelineRange): ISODate[] {
  const days: ISODate[] = [];
  for (let index = 0; index < range.days; index += 1) {
    days.push(addCalendarDays(range.start, index));
  }
  return days;
}

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export interface MonthSegment {
  key: string;
  x: number;
  width: number;
  label: string;
}

export function buildMonthSegments(range: TimelineRange, dayWidth: number): MonthSegment[] {
  const segments: MonthSegment[] = [];
  let current: MonthSegment | null = null;

  for (const day of eachRangeDay(range)) {
    const key = day.slice(0, 7);
    if (!current || current.key !== key) {
      if (current) segments.push(current);
      const year: number = Number(key.slice(0, 4));
      const month: number = Number(key.slice(5, 7));
      current = {
        key,
        x: xOf(range, day, dayWidth),
        width: dayWidth,
        label: `${MONTH_NAMES[month - 1]} ${year}`,
      };
    } else {
      current.width += dayWidth;
    }
  }
  if (current) segments.push(current);
  return segments;
}

export interface Tick {
  key: string;
  x: number;
  width: number;
  label: string;
}

export function buildTicks(range: TimelineRange, zoom: ZoomLevel, dayWidth: number): Tick[] {
  const ticks: Tick[] = [];

  if (zoom === 'day') {
    for (const day of eachRangeDay(range)) {
      ticks.push({
        key: day,
        x: xOf(range, day, dayWidth),
        width: dayWidth,
        label: String(Number(day.slice(8, 10))),
      });
    }
    return ticks;
  }

  if (zoom === 'week') {
    let index = 0;
    const days = eachRangeDay(range);
    while (index < days.length) {
      const day = days[index];
      const isMonday = dayOfWeek(day) === 1;
      const isFirst = index === 0;
      if (isMonday || isFirst) {
        const width =
          Math.min(
            7 - (isFirst ? (dayOfWeek(day) === 0 ? 6 : dayOfWeek(day) - 1) : 0),
            days.length - index,
          ) * dayWidth;
        const year: number = Number(day.slice(0, 4));
        const month: number = Number(day.slice(5, 7));
        ticks.push({
          key: day,
          x: xOf(range, day, dayWidth),
          width: Math.max(width, dayWidth),
          label: `${Number(day.slice(8, 10))} ${MONTH_SHORT[month - 1]}${month === 1 ? ` ${String(year).slice(2)}` : ''}`,
        });
        index += 7;
      } else {
        index += 1;
      }
    }
    return ticks;
  }

  for (const segment of buildMonthSegments(range, dayWidth)) {
    const month: number = Number(segment.key.slice(5, 7));
    ticks.push({
      key: segment.key,
      x: segment.x,
      width: segment.width,
      label: MONTH_SHORT[month - 1],
    });
  }
  return ticks;
}

export interface TaskRow {
  task: Task;
  depth: number;
  hasChildren: boolean;
  collapsed: boolean;
  wbs: string;
}

/** Daftar baris yang terlihat (menghormati tugas induk yang dilipat). */
export function buildTaskRows(tasks: Task[], collapsed: Set<string>): TaskRow[] {
  const childrenMap = buildChildrenMap(tasks);
  const wbs = buildWbsNumbers(tasks);
  const byId = new Set(tasks.map((task) => task.id));
  const roots = tasks
    .filter((task) => !task.parentId || !byId.has(task.parentId))
    .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));

  const rows: TaskRow[] = [];
  const visit = (task: Task, depth: number) => {
    const children = childrenMap.get(task.id) ?? [];
    rows.push({
      task,
      depth,
      hasChildren: children.length > 0,
      collapsed: collapsed.has(task.id),
      wbs: wbs.get(task.id) ?? '',
    });
    if (collapsed.has(task.id)) return;
    for (const child of children) visit(child, depth + 1);
  };
  for (const root of roots) visit(root, 0);
  return rows;
}
