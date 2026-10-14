import { describe, expect, it } from 'vitest';
import { createCalendar } from './calendar.js';
import {
  SchedulerError,
  buildChildrenMap,
  buildWbsNumbers,
  computeSchedule,
  findLeafTasks,
  flattenTasks,
  isLeafTask,
  previewMoveStart,
  previewResizeEnd,
  taskDepth,
  topologicalLeafOrder,
  wouldCreateCycle,
} from './scheduler.js';
import type { Dependency, DependencyType, Task } from './types.js';

const cal = createCalendar([0, 6]);

let seq = 0;

function makeTask(partial: Partial<Task> = {}): Task {
  seq += 1;
  return {
    id: partial.id ?? `task-${seq}`,
    projectId: 'project-1',
    parentId: null,
    position: partial.position ?? seq,
    name: partial.name ?? `Tugas ${seq}`,
    description: null,
    durationDays: 1,
    startDate: '2026-10-19',
    scheduledStart: null,
    scheduledEnd: null,
    priority: 'MEDIUM',
    color: '#6366f1',
    progress: 0,
    optimisticDays: null,
    pessimisticDays: null,
    ...partial,
  };
}

let depSeq = 0;

function makeDep(
  predecessorId: string,
  successorId: string,
  type: DependencyType = 'FS',
  lagDays = 0,
): Dependency {
  depSeq += 1;
  return { id: `dep-${depSeq}`, predecessorId, successorId, type, lagDays };
}

function schedule(tasks: Task[], dependencies: Dependency[] = []) {
  return computeSchedule({ tasks, dependencies, calendar: cal });
}

function byId(tasks: Task[], id: string): Task {
  const found = tasks.find((task) => task.id === id);
  if (!found) throw new Error(`Tugas ${id} tidak ditemukan dalam hasil.`);
  return found;
}

describe('scheduler - vektor uji 6.11', () => {
  it('mulai Jumat 2026-10-23 durasi 3 hari kerja berakhir Selasa 2026-10-27', () => {
    const task = makeTask({ id: 'a', startDate: '2026-10-23', durationDays: 3 });
    const result = schedule([task]);
    expect(byId(result, 'a').scheduledStart).toBe('2026-10-23');
    expect(byId(result, 'a').scheduledEnd).toBe('2026-10-27');
  });

  it('FS lag 0 membuat penerus mulai Rabu 2026-10-28', () => {
    const pred = makeTask({ id: 'a', startDate: '2026-10-23', durationDays: 3 });
    const succ = makeTask({ id: 'b', startDate: '2026-09-01', durationDays: 2 });
    const result = schedule([pred, succ], [makeDep('a', 'b', 'FS', 0)]);
    expect(byId(result, 'b').scheduledStart).toBe('2026-10-28');
    expect(byId(result, 'b').scheduledEnd).toBe('2026-10-29');
  });

  it('SS lag 2 membuat penerus mulai Selasa 2026-10-27', () => {
    const pred = makeTask({ id: 'a', startDate: '2026-10-23', durationDays: 3 });
    const succ = makeTask({ id: 'b', startDate: '2026-09-01', durationDays: 2 });
    const result = schedule([pred, succ], [makeDep('a', 'b', 'SS', 2)]);
    expect(byId(result, 'b').scheduledStart).toBe('2026-10-27');
  });

  it('dengan libur Senin 2026-10-26 durasi 3 hari berakhir Rabu 2026-10-28', () => {
    const calendar = createCalendar([0, 6], ['2026-10-26']);
    const result = computeSchedule({
      tasks: [makeTask({ id: 'a', startDate: '2026-10-23', durationDays: 3 })],
      dependencies: [],
      calendar,
    });
    expect(byId(result, 'a').scheduledStart).toBe('2026-10-23');
    expect(byId(result, 'a').scheduledEnd).toBe('2026-10-28');
  });
});

describe('scheduler - aturan dependensi 6.4', () => {
  it('startDate berfungsi sebagai batas mulai paling awal', () => {
    const task = makeTask({ id: 'a', startDate: '2026-10-23' });
    const result = schedule([task]);
    expect(byId(result, 'a').scheduledStart).toBe('2026-10-23');
  });

  it('menggeser startDate yang jatuh pada akhir pekan ke hari kerja berikutnya', () => {
    const task = makeTask({ id: 'a', startDate: '2026-10-24' });
    const result = schedule([task]);
    expect(byId(result, 'a').scheduledStart).toBe('2026-10-26');
  });

  it('mengambil batas paling akhir dari beberapa predecessor', () => {
    const a = makeTask({ id: 'a', startDate: '2026-10-19', durationDays: 3 });
    const b = makeTask({ id: 'b', startDate: '2026-10-19', durationDays: 5 });
    const c = makeTask({ id: 'c', startDate: '2026-10-19', durationDays: 1 });
    const result = schedule(
      [a, b, c],
      [makeDep('a', 'c'), makeDep('b', 'c')],
    );
    // a berakhir Rabu 2026-10-21 -> Kamis 22; b berakhir Jumat 2026-10-23 -> Senin 26.
    expect(byId(result, 'c').scheduledStart).toBe('2026-10-26');
  });

  it('lag negatif menarik penerus lebih awal', () => {
    const a = makeTask({ id: 'a', startDate: '2026-10-19', durationDays: 3 });
    const b = makeTask({ id: 'b', startDate: '2026-10-19', durationDays: 2 });
    // a berakhir Rabu 2026-10-21, lag -2 -> Senin+? => Selasa 2026-10-20
    const result = schedule([a, b], [makeDep('a', 'b', 'FS', -2)]);
    expect(byId(result, 'b').scheduledStart).toBe('2026-10-20');
  });

  it('lag negatif besar tetap dibatasi startDate tugas penerus', () => {
    const a = makeTask({ id: 'a', startDate: '2026-10-19', durationDays: 3 });
    const b = makeTask({ id: 'b', startDate: '2026-10-19', durationDays: 2 });
    // Batas dari predecessor jatuh pada Kamis 2026-10-15, tetapi startDate = Senin 2026-10-19.
    const result = schedule([a, b], [makeDep('a', 'b', 'FS', -5)]);
    expect(byId(result, 'b').scheduledStart).toBe('2026-10-19');
  });

  it('menjadwalkan dependensi SS lag 0 pada hari kerja yang sama', () => {
    const a = makeTask({ id: 'a', startDate: '2026-10-19', durationDays: 3 });
    const b = makeTask({ id: 'b', startDate: '2026-09-01', durationDays: 2 });
    const result = schedule([a, b], [makeDep('a', 'b', 'SS', 0)]);
    expect(byId(result, 'b').scheduledStart).toBe('2026-10-19');
  });
});

describe('scheduler - tugas induk 6.5', () => {
  it('menghitung rentang, durasi, dan progres berbobot anak', () => {
    const parent = makeTask({ id: 'p', name: 'Induk', durationDays: 1 });
    const a = makeTask({
      id: 'a',
      parentId: 'p',
      position: 1,
      startDate: '2026-10-23',
      durationDays: 3,
      progress: 100,
    });
    const b = makeTask({
      id: 'b',
      parentId: 'p',
      position: 2,
      startDate: '2026-10-27',
      durationDays: 2,
      progress: 50,
    });
    const result = schedule([parent, a, b]);
    const summary = byId(result, 'p');
    expect(summary.scheduledStart).toBe('2026-10-23');
    expect(summary.scheduledEnd).toBe('2026-10-28');
    expect(summary.durationDays).toBe(4);
    expect(summary.progress).toBe(80);
  });

  it('mendukung tiga tingkat (induk dari induk) dengan roll-up berurutan', () => {
    const root = makeTask({ id: 'root', name: 'Akar' });
    const mid = makeTask({ id: 'mid', parentId: 'root', position: 1, name: 'Tengah' });
    const a = makeTask({
      id: 'a',
      parentId: 'mid',
      position: 1,
      startDate: '2026-10-19',
      durationDays: 2,
      progress: 0,
    });
    const b = makeTask({
      id: 'b',
      parentId: 'mid',
      position: 2,
      startDate: '2026-10-21',
      durationDays: 4,
      progress: 100,
    });
    const result = schedule([root, mid, a, b]);
    expect(byId(result, 'mid').scheduledStart).toBe('2026-10-19');
    expect(byId(result, 'mid').scheduledEnd).toBe('2026-10-26');
    expect(byId(result, 'root').scheduledStart).toBe('2026-10-19');
    expect(byId(result, 'root').scheduledEnd).toBe('2026-10-26');
    expect(byId(result, 'root').durationDays).toBe(6);
    expect(byId(result, 'root').progress).toBe(67);
  });

  it('mengenali tugas daun dan tugas induk', () => {
    const parent = makeTask({ id: 'p' });
    const child = makeTask({ id: 'c', parentId: 'p' });
    expect(findLeafTasks([parent, child]).map((task) => task.id)).toEqual(['c']);
    expect(isLeafTask([parent, child], 'p')).toBe(false);
    expect(isLeafTask([parent, child], 'c')).toBe(true);
    expect(taskDepth([parent, child], 'c')).toBe(1);
    expect(taskDepth([parent, child], 'p')).toBe(0);
  });

  it('menghitung nomor WBS dan urutan tampilan', () => {
    const p1 = makeTask({ id: 'p1', name: 'A', position: 1 });
    const c1 = makeTask({ id: 'c1', parentId: 'p1', name: 'A.1', position: 1 });
    const c2 = makeTask({ id: 'c2', parentId: 'p1', name: 'A.2', position: 2 });
    const p2 = makeTask({ id: 'p2', name: 'B', position: 2 });
    const tasks = [p2, c2, p1, c1];
    expect(buildWbsNumbers(tasks).get('c2')).toBe('1.2');
    expect(buildWbsNumbers(tasks).get('p2')).toBe('2');
    expect(flattenTasks(tasks).map((task) => task.id)).toEqual(['p1', 'c1', 'c2', 'p2']);
    expect(buildChildrenMap(tasks).get('p1')?.map((task) => task.id)).toEqual(['c1', 'c2']);
  });
});

describe('scheduler - urutan topologis dan siklus', () => {
  it('mengurutkan tugas daun mengikuti dependensi', () => {
    const a = makeTask({ id: 'a', position: 1 });
    const b = makeTask({ id: 'b', position: 2 });
    const c = makeTask({ id: 'c', position: 3 });
    const ordered = topologicalLeafOrder([a, b, c], [makeDep('a', 'b'), makeDep('b', 'c')]);
    expect(ordered.map((task) => task.id)).toEqual(['a', 'b', 'c']);
  });

  it('melempar CYCLE_DETECTED bila dependensi membentuk siklus', () => {
    const a = makeTask({ id: 'a', position: 1 });
    const b = makeTask({ id: 'b', position: 2 });
    let error: unknown;
    try {
      schedule([a, b], [makeDep('a', 'b'), makeDep('b', 'a')]);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(SchedulerError);
    expect((error as SchedulerError).code).toBe('CYCLE_DETECTED');
  });

  it('mendeteksi apakah dependensi baru akan membentuk siklus', () => {
    const edges = [
      { predecessorId: 'a', successorId: 'b' },
      { predecessorId: 'b', successorId: 'c' },
    ];
    expect(wouldCreateCycle(edges, 'c', 'a')).toBe(true);
    expect(wouldCreateCycle(edges, 'a', 'a')).toBe(true);
    // Menambahkan a -> c saat a -> b -> c sudah ada hanyalah jalur ganda, bukan siklus.
    expect(wouldCreateCycle(edges, 'a', 'c')).toBe(false);
    expect(wouldCreateCycle(edges, 'c', 'd')).toBe(false);
  });
});

describe('scheduler - snapshot tidak memodifikasi input', () => {
  it('mengembalikan objek baru', () => {
    const task = makeTask({ id: 'a', startDate: '2026-10-23', durationDays: 3 });
    const result = schedule([task]);
    expect(task.scheduledStart).toBeNull();
    expect(task.scheduledEnd).toBeNull();
    expect(result[0]).not.toBe(task);
  });
});

describe('scheduler - aturan drag 6.7', () => {
  it('menggeser startDate tugas daun', () => {
    const a = makeTask({ id: 'a', startDate: '2026-10-19', durationDays: 2 });
    const result = previewMoveStart(
      { tasks: [a], dependencies: [], calendar: cal, taskId: 'a' },
      '2026-10-23',
    );
    expect(result.scheduledStart).toBe('2026-10-23');
    expect(result.scheduledEnd).toBe('2026-10-26');
    expect(result.clamped).toBe(false);
  });

  it('mengembalikan clamp=true bila batas predecessor lebih akhir', () => {
    const pred = makeTask({ id: 'p', startDate: '2026-10-19', durationDays: 5 });
    const succ = makeTask({ id: 's', startDate: '2026-10-19', durationDays: 2 });
    const deps = [makeDep('p', 's', 'FS', 0)];
    const scheduled = schedule([pred, succ], deps);
    const result = previewMoveStart(
      { tasks: scheduled, dependencies: deps, calendar: cal, taskId: 's' },
      '2026-10-20',
    );
    expect(result.clamped).toBe(true);
    expect(result.scheduledStart).toBe('2026-10-26');
  });

  it('menolak menggeser bar tugas induk', () => {
    const parent = makeTask({ id: 'p' });
    const child = makeTask({ id: 'c', parentId: 'p' });
    expect(() =>
      previewMoveStart({ tasks: [parent, child], dependencies: [], calendar: cal, taskId: 'p' }, '2026-10-20'),
    ).toThrow(/induk/i);
  });

  it('mengubah durasi saat tepi kanan ditarik', () => {
    const a = makeTask({ id: 'a', startDate: '2026-10-19', durationDays: 2 });
    const scheduled = schedule([a]);
    const result = previewResizeEnd(
      { tasks: scheduled, dependencies: [], calendar: cal, taskId: 'a' },
      '2026-10-23',
    );
    expect(result.scheduledEnd).toBe('2026-10-23');
    expect(result.tasks.find((task) => task.id === 'a')?.durationDays).toBe(5);
  });

  it('menjaga durasi minimal 1 hari kerja saat bar ditarik ke kiri', () => {
    const a = makeTask({ id: 'a', startDate: '2026-10-19', durationDays: 4 });
    const scheduled = schedule([a]);
    const result = previewResizeEnd(
      { tasks: scheduled, dependencies: [], calendar: cal, taskId: 'a' },
      '2026-10-15',
    );
    expect(result.tasks.find((task) => task.id === 'a')?.durationDays).toBe(1);
  });
});
