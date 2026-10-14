/**
 * Critical Path Method (CPM). Hanya dihitung untuk tugas daun.
 * Hari kerja diubah menjadi ordinal: ordinal 0 = hari kerja pertama proyek.
 */
import { nextWorkingDay, shiftWorkingDays, workingDaysBetween, type Calendar } from './calendar.js';
import { addCalendarDays, type ISODate } from './dates.js';
import { findLeafTasks, topologicalLeafOrder } from './scheduler.js';
import type { Dependency, Task } from './types.js';

export interface CpmTaskResult {
  id: string;
  name: string;
  durationDays: number;
  es: number;
  ef: number;
  ls: number;
  lf: number;
  totalFloat: number;
  isCritical: boolean;
}

export interface CpmResult {
  /** Hari kerja pertama proyek (ordinal 0). */
  projectStartDate: ISODate;
  projectEndDate: ISODate;
  /** Ordinal hari kerja terakhir proyek (PE). */
  projectEnd: number;
  totalWorkingDays: number;
  tasks: CpmTaskResult[];
  /** Rantai kritis terpanjang, diurutkan menurut ES. */
  criticalPath: string[];
  /** Semua rantai kritis yang terhubung. */
  criticalPaths: string[][];
}

export interface CpmInput {
  tasks: Task[];
  dependencies: Dependency[];
  calendar: Calendar;
  projectStartDate: ISODate;
}

export function computeCpm(input: CpmInput): CpmResult {
  const { calendar, projectStartDate } = input;
  const leaves = findLeafTasks(input.tasks);
  const leafIds = new Set(leaves.map((task) => task.id));
  const scheduled = leaves.filter((task) => task.scheduledStart && task.scheduledEnd);

  const projectStart = nextWorkingDay(calendar, projectStartDate);
  const ordinalOf = (date: ISODate): number => workingDaysBetween(calendar, projectStart, date) - 1;

  if (scheduled.length === 0) {
    return {
      projectStartDate: projectStart,
      projectEndDate: projectStart,
      projectEnd: 0,
      totalWorkingDays: 0,
      tasks: [],
      criticalPath: [],
      criticalPaths: [],
    };
  }

  const ordered = topologicalLeafOrder(input.tasks, input.dependencies);
  const byId = new Map(scheduled.map((task) => [task.id, task]));

  const forward = new Map<string, { es: number; ef: number; dur: number }>();
  for (const task of ordered) {
    if (!byId.has(task.id)) continue;
    const start = task.scheduledStart as ISODate;
    const end = task.scheduledEnd as ISODate;
    const es = ordinalOf(start);
    const ef = ordinalOf(end);
    forward.set(task.id, { es, ef, dur: ef - es + 1 });
  }

  const projectEnd = Math.max(...[...forward.values()].map((value) => value.ef));

  const successors = new Map<string, Dependency[]>();
  const predecessors = new Map<string, Dependency[]>();
  for (const dep of input.dependencies) {
    if (!leafIds.has(dep.predecessorId) || !leafIds.has(dep.successorId)) continue;
    const succ = successors.get(dep.predecessorId);
    if (succ) succ.push(dep);
    else successors.set(dep.predecessorId, [dep]);
    const pred = predecessors.get(dep.successorId);
    if (pred) pred.push(dep);
    else predecessors.set(dep.successorId, [dep]);
  }

  const backward = new Map<string, { ls: number; lf: number; totalFloat: number }>();
  for (const task of [...ordered].reverse()) {
    const ownForward = forward.get(task.id);
    if (!ownForward) continue;
    const outgoing = (successors.get(task.id) ?? []).filter((dep) => byId.has(dep.successorId));

    let lf: number;
    if (outgoing.length === 0) {
      lf = projectEnd;
    } else {
      lf = Number.POSITIVE_INFINITY;
      for (const dep of outgoing) {
        const succBackward = backward.get(dep.successorId);
        const succForward = forward.get(dep.successorId);
        if (!succBackward || !succForward) continue;
        const candidate =
          dep.type === 'FS'
            ? succBackward.ls - 1 - dep.lagDays
            : succBackward.ls - dep.lagDays + ownForward.dur - 1;
        lf = Math.min(lf, candidate);
      }
      if (!Number.isFinite(lf)) lf = projectEnd;
    }

    const ls = lf - ownForward.dur + 1;
    const totalFloat = Math.max(0, ls - ownForward.es);
    backward.set(task.id, { ls, lf, totalFloat });
  }

  const tasks: CpmTaskResult[] = ordered
    .filter((task) => forward.has(task.id) && backward.has(task.id))
    .map((task) => {
      const f = forward.get(task.id) as { es: number; ef: number; dur: number };
      const b = backward.get(task.id) as { ls: number; lf: number; totalFloat: number };
      return {
        id: task.id,
        name: task.name,
        durationDays: f.dur,
        es: f.es,
        ef: f.ef,
        ls: b.ls,
        lf: b.lf,
        totalFloat: b.totalFloat,
        isCritical: b.totalFloat === 0,
      };
    })
    .sort((a, b) => a.es - b.es || a.ef - b.ef);

  const criticalPaths = extractCriticalPaths(tasks, input.dependencies, leafIds);
  const criticalPath = criticalPaths[0] ?? [];

  const endTask = [...forward.entries()].reduce(
    (acc, [id, value]) => (value.ef > acc.ef ? { id, ...value } : acc),
    { id: '', es: 0, ef: Number.NEGATIVE_INFINITY, dur: 0 },
  );
  const projectEndDate = endTask.id
    ? (byId.get(endTask.id)?.scheduledEnd as ISODate)
    : shiftWorkingDays(calendar, projectStart, Math.max(0, projectEnd));

  return {
    projectStartDate: projectStart,
    projectEndDate,
    projectEnd,
    totalWorkingDays: projectEnd + 1,
    tasks,
    criticalPath,
    criticalPaths,
  };
}

/**
 * Mengambil rantai tugas kritis yang saling terhubung, diurutkan menurut ES.
 * Bila graf kritis bercabang, setiap cabang dikembalikan sebagai satu jalur.
 */
export function extractCriticalPaths(
  tasks: CpmTaskResult[],
  dependencies: Dependency[],
  leafIds: Set<string>,
): string[][] {
  const criticalIds = new Set(tasks.filter((task) => task.isCritical).map((task) => task.id));
  if (criticalIds.size === 0) return [];

  const esById = new Map(tasks.map((task) => [task.id, task.es]));
  const nextById = new Map<string, string[]>();
  const hasCriticalPredecessor = new Set<string>();

  for (const dep of dependencies) {
    if (!criticalIds.has(dep.predecessorId) || !criticalIds.has(dep.successorId)) continue;
    if (!leafIds.has(dep.predecessorId) || !leafIds.has(dep.successorId)) continue;
    const list = nextById.get(dep.predecessorId);
    if (list) list.push(dep.successorId);
    else nextById.set(dep.predecessorId, [dep.successorId]);
    hasCriticalPredecessor.add(dep.successorId);
  }

  const compareEs = (a: string, b: string) => (esById.get(a) ?? 0) - (esById.get(b) ?? 0);
  for (const list of nextById.values()) list.sort(compareEs);

  const starts = [...criticalIds].filter((id) => !hasCriticalPredecessor.has(id)).sort(compareEs);
  const paths: string[][] = [];
  const visit = (id: string, trail: string[], seen: Set<string>) => {
    const nexts = (nextById.get(id) ?? []).filter((next) => !seen.has(next));
    if (nexts.length === 0) {
      paths.push(trail);
      return;
    }
    for (const next of nexts) {
      const nextSeen = new Set(seen);
      nextSeen.add(next);
      visit(next, [...trail, next], nextSeen);
    }
  };

  for (const start of starts) {
    visit(start, [start], new Set([start]));
  }

  paths.sort((a, b) => b.length - a.length || compareEs(a[0], b[0]));
  return paths;
}

/** Utilitas tampilan: tanggal berakhirnya ordinal tertentu. */
export function ordinalToDate(calendar: Calendar, projectStartDate: ISODate, ordinal: number): ISODate {
  const start = nextWorkingDay(calendar, projectStartDate);
  if (ordinal <= 0) return start;
  return shiftWorkingDays(calendar, start, ordinal);
}

/** Selisih hari kalender, dipakai analisis rentang proyek. */
export function calendarSpanDays(from: ISODate, to: ISODate): number {
  let count = 0;
  let cursor = from;
  while (cursor <= to) {
    count += 1;
    cursor = addCalendarDays(cursor, 1);
  }
  return count;
}
