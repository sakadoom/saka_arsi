/**
 * Mesin penjadwalan. Dipakai server (sumber kebenaran) dan client (pratinjau
 * saat drag) supaya hasilnya selalu identik.
 */
import {
  nextWorkingDay,
  shiftWorkingDays,
  workingDaysBetween,
  type Calendar,
} from './calendar.js';
import {
  maxISODate,
  minISODate,
  type ISODate,
} from './dates.js';
import type { Dependency, Task } from './types.js';

export class SchedulerError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'SchedulerError';
    this.code = code;
  }
}

/* ------------------------------------------------------------------ */
/* Struktur pohon                                                      */
/* ------------------------------------------------------------------ */

export function buildChildrenMap(tasks: Task[]): Map<string, Task[]> {
  const map = new Map<string, Task[]>();
  for (const task of tasks) {
    if (!task.parentId) continue;
    const list = map.get(task.parentId);
    if (list) list.push(task);
    else map.set(task.parentId, [task]);
  }
  for (const list of map.values()) {
    list.sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
  }
  return map;
}

export function findParentIds(tasks: Task[]): Set<string> {
  const parents = new Set<string>();
  for (const task of tasks) {
    if (task.parentId) parents.add(task.parentId);
  }
  return parents;
}

export function findLeafTasks(tasks: Task[]): Task[] {
  const parents = findParentIds(tasks);
  return tasks.filter((task) => !parents.has(task.id));
}

export function findSummaryTasks(tasks: Task[]): Task[] {
  const parents = findParentIds(tasks);
  return tasks.filter((task) => parents.has(task.id));
}

export function isLeafTask(tasks: Task[], taskId: string): boolean {
  return tasks.some((task) => task.id === taskId) && !findParentIds(tasks).has(taskId);
}

/** Kedalaman tugas (0 untuk tugas akar). */
export function taskDepth(tasks: Task[], taskId: string): number {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  let depth = 0;
  let cursor = byId.get(taskId);
  const seen = new Set<string>();
  while (cursor?.parentId) {
    if (seen.has(cursor.id)) break;
    seen.add(cursor.id);
    depth += 1;
    cursor = byId.get(cursor.parentId);
  }
  return depth;
}

/** Urutan tampilan (depth-first) mengikuti `position` antar saudara. */
export function flattenTasks(tasks: Task[]): Task[] {
  const childrenMap = buildChildrenMap(tasks);
  const roots = tasks
    .filter((task) => !task.parentId || !tasks.some((other) => other.id === task.parentId))
    .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));

  const out: Task[] = [];
  const visit = (task: Task) => {
    out.push(task);
    for (const child of childrenMap.get(task.id) ?? []) visit(child);
  };
  for (const root of roots) visit(root);
  return out;
}

/** Nomor WBS (1, 1.1, 1.1.1, ...) untuk setiap tugas. */
export function buildWbsNumbers(tasks: Task[]): Map<string, string> {
  const childrenMap = buildChildrenMap(tasks);
  const roots = tasks
    .filter((task) => !task.parentId || !tasks.some((other) => other.id === task.parentId))
    .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));

  const result = new Map<string, string>();
  const visit = (task: Task, prefix: string) => {
    result.set(task.id, prefix);
    const children = childrenMap.get(task.id) ?? [];
    children.forEach((child, index) => visit(child, `${prefix}.${index + 1}`));
  };
  roots.forEach((root, index) => visit(root, String(index + 1)));
  return result;
}

/* ------------------------------------------------------------------ */
/* Graf dependensi                                                     */
/* ------------------------------------------------------------------ */

export interface DependencyEdge {
  predecessorId: string;
  successorId: string;
}

/** Apakah ada jalur dari `from` ke `to` pada graf dependensi. */
export function hasPath(edges: DependencyEdge[], from: string, to: string): boolean {
  if (from === to) return true;
  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    const list = adjacency.get(edge.predecessorId);
    if (list) list.push(edge.successorId);
    else adjacency.set(edge.predecessorId, [edge.successorId]);
  }
  const visited = new Set<string>();
  const stack = [from];
  while (stack.length > 0) {
    const current = stack.pop() as string;
    if (current === to) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    for (const next of adjacency.get(current) ?? []) stack.push(next);
  }
  return false;
}

/** Menambah dependensi predecessor → successor akan membentuk siklus? */
export function wouldCreateCycle(
  edges: DependencyEdge[],
  predecessorId: string,
  successorId: string,
): boolean {
  if (predecessorId === successorId) return true;
  return hasPath(edges, successorId, predecessorId);
}

/** Urutan topologis (Kahn) untuk tugas-tugas daun. */
export function topologicalLeafOrder(tasks: Task[], dependencies: Dependency[]): Task[] {
  const leaves = findLeafTasks(tasks);
  const leafIds = new Set(leaves.map((task) => task.id));
  const edges = dependencies.filter(
    (dep) => leafIds.has(dep.predecessorId) && leafIds.has(dep.successorId),
  );

  const indegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();
  for (const leaf of leaves) {
    indegree.set(leaf.id, 0);
    adjacency.set(leaf.id, []);
  }
  for (const edge of edges) {
    adjacency.get(edge.predecessorId)?.push(edge.successorId);
    indegree.set(edge.successorId, (indegree.get(edge.successorId) ?? 0) + 1);
  }

  const byId = new Map(leaves.map((task) => [task.id, task]));
  const compare = (a: string, b: string) => {
    const ta = byId.get(a);
    const tb = byId.get(b);
    if (!ta || !tb) return 0;
    return ta.position - tb.position || ta.name.localeCompare(tb.name);
  };
  // Antrian diurutkan agar hasil deterministik dan cocok dengan urutan tampilan.
  const queue = leaves
    .filter((leaf) => (indegree.get(leaf.id) ?? 0) === 0)
    .map((leaf) => leaf.id)
    .sort(compare);

  const ordered: Task[] = [];
  while (queue.length > 0) {
    const id = queue.shift() as string;
    const task = byId.get(id);
    if (task) ordered.push(task);
    const nextIds: string[] = [];
    for (const next of adjacency.get(id) ?? []) {
      const remaining = (indegree.get(next) ?? 0) - 1;
      indegree.set(next, remaining);
      if (remaining === 0) nextIds.push(next);
    }
    queue.push(...nextIds.sort(compare));
  }

  if (ordered.length !== leaves.length) {
    throw new SchedulerError('CYCLE_DETECTED', 'Dependensi membentuk siklus dan tidak bisa dijadwalkan.');
  }
  return ordered;
}

/* ------------------------------------------------------------------ */
/* Penjadwalan                                                         */
/* ------------------------------------------------------------------ */

export interface ScheduleInput {
  tasks: Task[];
  dependencies: Dependency[];
  calendar: Calendar;
}

/** Batas mulai paling awal untuk penerus berdasarkan satu dependensi. */
export function dependencyConstraint(calendar: Calendar, dep: Dependency, predecessor: Task): ISODate {
  if (dep.type === 'FS') {
    if (!predecessor.scheduledEnd) {
      throw new SchedulerError('PREDECESSOR_UNSCHEDULED', 'Tugas pendahulu belum terjadwal.');
    }
    return shiftWorkingDays(calendar, predecessor.scheduledEnd, 1 + dep.lagDays);
  }
  if (!predecessor.scheduledStart) {
    throw new SchedulerError('PREDECESSOR_UNSCHEDULED', 'Tugas pendahulu belum terjadwal.');
  }
  return shiftWorkingDays(calendar, predecessor.scheduledStart, dep.lagDays);
}

/**
 * Menghitung ulang seluruh jadwal:
 * 1. urutan topologis tugas daun, lalu `scheduledStart`/`scheduledEnd`;
 * 2. roll-up tugas induk dari bawah ke atas.
 */
export function computeSchedule({ tasks, dependencies, calendar }: ScheduleInput): Task[] {
  const working = tasks.map((task) => ({ ...task }));
  const byId = new Map(working.map((task) => [task.id, task]));
  const ordered = topologicalLeafOrder(working, dependencies);

  const incoming = new Map<string, Dependency[]>();
  for (const dep of dependencies) {
    if (!byId.has(dep.predecessorId) || !byId.has(dep.successorId)) continue;
    const list = incoming.get(dep.successorId);
    if (list) list.push(dep);
    else incoming.set(dep.successorId, [dep]);
  }

  for (const task of ordered) {
    const constraints: ISODate[] = [task.startDate];
    for (const dep of incoming.get(task.id) ?? []) {
      const predecessor = byId.get(dep.predecessorId);
      if (!predecessor) continue;
      constraints.push(dependencyConstraint(calendar, dep, predecessor));
    }
    const earliest = maxISODate(constraints) ?? task.startDate;
    const scheduledStart = nextWorkingDay(calendar, earliest);
    const duration = Math.max(1, Math.trunc(task.durationDays));
    const scheduledEnd = shiftWorkingDays(calendar, scheduledStart, duration - 1);
    task.scheduledStart = scheduledStart;
    task.scheduledEnd = scheduledEnd;
    task.durationDays = duration;
  }

  rollUpSummaryTasks(working, byId, calendar);
  return working;
}

/** Roll-up tugas induk: rentang = min/max anak, progres = rata-rata berbobot durasi. */
export function rollUpSummaryTasks(
  tasks: Task[],
  byId: Map<string, Task>,
  calendar: Calendar,
): void {
  const childrenMap = buildChildrenMap(tasks);
  const summaries = tasks.filter((task) => childrenMap.has(task.id));
  if (summaries.length === 0) return;

  const ordered = [...summaries].sort(
    (a, b) => taskDepth(tasks, b.id) - taskDepth(tasks, a.id),
  );

  for (const summary of ordered) {
    const children = childrenMap.get(summary.id) ?? [];
    const target = byId.get(summary.id) ?? summary;
    const starts = children
      .map((child) => byId.get(child.id)?.scheduledStart)
      .filter((value): value is ISODate => Boolean(value));
    const ends = children
      .map((child) => byId.get(child.id)?.scheduledEnd)
      .filter((value): value is ISODate => Boolean(value));

    const start = minISODate(starts);
    const end = maxISODate(ends);
    if (!start || !end) {
      target.scheduledStart = null;
      target.scheduledEnd = null;
      continue;
    }

    target.scheduledStart = start;
    target.scheduledEnd = end;
    target.durationDays = Math.max(1, workingDaysBetween(calendar, start, end));

    let weighted = 0;
    let weight = 0;
    for (const child of children) {
      const actual = byId.get(child.id) ?? child;
      const duration = Math.max(1, actual.durationDays);
      weighted += clampProgress(actual.progress) * duration;
      weight += duration;
    }
    target.progress = weight > 0 ? Math.round(weighted / weight) : 0;
  }
}

export function clampProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

/* ------------------------------------------------------------------ */
/* Aturan drag (6.7)                                                   */
/* ------------------------------------------------------------------ */

export interface DragResult {
  tasks: Task[];
  /** True bila batas predecessor membuat bar tidak bisa digeser ke tanggal diminta. */
  clamped: boolean;
  scheduledStart: ISODate;
  scheduledEnd: ISODate;
}

export interface DragInput {
  tasks: Task[];
  dependencies: Dependency[];
  calendar: Calendar;
  taskId: string;
}

/** Geser bar tugas daun: ubah `startDate` (snap ke hari kerja). */
export function previewMoveStart(input: DragInput, newStartDate: ISODate): DragResult {
  const { taskId, calendar } = input;
  if (!isLeafTask(input.tasks, taskId)) {
    throw new SchedulerError('SUMMARY_NOT_DRAGGABLE', 'Bar tugas induk tidak bisa digeser.');
  }
  const snapped = nextWorkingDay(calendar, newStartDate);
  const tasks = input.tasks.map((task) =>
    task.id === taskId ? { ...task, startDate: snapped } : { ...task },
  );
  const result = computeSchedule({ tasks, dependencies: input.dependencies, calendar });
  const updated = result.find((task) => task.id === taskId);
  if (!updated?.scheduledStart || !updated.scheduledEnd) {
    throw new SchedulerError('SCHEDULE_FAILED', 'Gagal menghitung jadwal tugas.');
  }
  return {
    tasks: result,
    clamped: updated.scheduledStart !== snapped,
    scheduledStart: updated.scheduledStart,
    scheduledEnd: updated.scheduledEnd,
  };
}

/** Tarik tepi kanan bar: ubah `durationDays`. */
export function previewResizeEnd(input: DragInput, newEndDate: ISODate): DragResult {
  const { taskId, calendar } = input;
  const task = input.tasks.find((item) => item.id === taskId);
  if (!task) throw new SchedulerError('TASK_NOT_FOUND', 'Tugas tidak ditemukan.');
  if (!isLeafTask(input.tasks, taskId)) {
    throw new SchedulerError('SUMMARY_NOT_DRAGGABLE', 'Bar tugas induk tidak bisa diubah ukurannya.');
  }
  if (!task.scheduledStart) {
    throw new SchedulerError('SCHEDULE_FAILED', 'Tugas belum terjadwal.');
  }
  const end = nextWorkingDay(calendar, newEndDate);

  const duration = Math.max(1, workingDaysBetween(calendar, task.scheduledStart, end));
  const tasks = input.tasks.map((item) =>
    item.id === taskId ? { ...item, durationDays: duration } : { ...item },
  );
  const result = computeSchedule({ tasks, dependencies: input.dependencies, calendar });
  const updated = result.find((item) => item.id === taskId);
  if (!updated?.scheduledStart || !updated.scheduledEnd) {
    throw new SchedulerError('SCHEDULE_FAILED', 'Gagal menghitung jadwal tugas.');
  }
  return {
    tasks: result,
    clamped: false,
    scheduledStart: updated.scheduledStart,
    scheduledEnd: updated.scheduledEnd,
  };
}
