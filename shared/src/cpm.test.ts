import { describe, expect, it } from 'vitest';
import { createCalendar } from './calendar.js';
import { computeCpm } from './cpm.js';
import { computeSchedule } from './scheduler.js';
import type { Dependency, DependencyType, Task } from './types.js';

const cal = createCalendar([0, 6]);

function makeTask(partial: Partial<Task> & { id: string }): Task {
  return {
    projectId: 'p1',
    parentId: null,
    position: 0,
    name: partial.id,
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

function makeDep(predecessorId: string, successorId: string, type: DependencyType = 'FS', lagDays = 0): Dependency {
  return { id: `${predecessorId}->${successorId}`, predecessorId, successorId, type, lagDays };
}

/** Vektor 6.11: A(3) -> B(2), A -> C(5), B & C -> D(1), semua FS lag 0. */
function buildVectorNetwork() {
  const tasks = [
    makeTask({ id: 'A', durationDays: 3 }),
    makeTask({ id: 'B', durationDays: 2 }),
    makeTask({ id: 'C', durationDays: 5 }),
    makeTask({ id: 'D', durationDays: 1 }),
  ];
  const dependencies = [makeDep('A', 'B'), makeDep('A', 'C'), makeDep('B', 'D'), makeDep('C', 'D')];
  const scheduled = computeSchedule({ tasks, dependencies, calendar: cal });
  return { tasks: scheduled, dependencies };
}

describe('cpm - vektor uji 6.11', () => {
  const { tasks, dependencies } = buildVectorNetwork();
  const result = computeCpm({
    tasks,
    dependencies,
    calendar: cal,
    projectStartDate: '2026-10-19',
  });

  const find = (id: string) => {
    const row = result.tasks.find((task) => task.id === id);
    if (!row) throw new Error(`Tugas ${id} tidak ada pada hasil CPM.`);
    return row;
  };

  it('menghitung ES, EF, LS, LF yang benar', () => {
    expect(find('A')).toMatchObject({ es: 0, ef: 2, ls: 0, lf: 2, totalFloat: 0, isCritical: true });
    expect(find('B')).toMatchObject({ es: 3, ef: 4, ls: 6, lf: 7, totalFloat: 3, isCritical: false });
    expect(find('C')).toMatchObject({ es: 3, ef: 7, ls: 3, lf: 7, totalFloat: 0, isCritical: true });
    expect(find('D')).toMatchObject({ es: 8, ef: 8, ls: 8, lf: 8, totalFloat: 0, isCritical: true });
  });

  it('menetapkan akhir proyek PE = 8 dan jadwal yang benar', () => {
    expect(result.projectEnd).toBe(8);
    expect(result.projectStartDate).toBe('2026-10-19');
    expect(result.projectEndDate).toBe('2026-10-29');
    expect(result.totalWorkingDays).toBe(9);
  });

  it('mengidentifikasi jalur kritis A -> C -> D', () => {
    expect(result.criticalPath).toEqual(['A', 'C', 'D']);
    expect(result.criticalPaths[0]).toEqual(['A', 'C', 'D']);
  });

  it('menghitung durasi tiap tugas dari jadwalnya', () => {
    expect(find('A').durationDays).toBe(3);
    expect(find('B').durationDays).toBe(2);
    expect(find('C').durationDays).toBe(5);
    expect(find('D').durationDays).toBe(1);
  });
});

describe('cpm - kasus lain', () => {
  it('mengembalikan jalur kritis tunggal untuk proyek berurutan', () => {
    const tasks = [
      makeTask({ id: 'A', durationDays: 2 }),
      makeTask({ id: 'B', durationDays: 2 }),
    ];
    const dependencies = [makeDep('A', 'B')];
    const scheduled = computeSchedule({ tasks, dependencies, calendar: cal });
    const result = computeCpm({ tasks: scheduled, dependencies, calendar: cal, projectStartDate: '2026-10-19' });
    expect(result.criticalPath).toEqual(['A', 'B']);
    expect(result.tasks.every((task) => task.isCritical)).toBe(true);
    expect(result.projectEnd).toBe(3);
  });

  it('memperhitungkan lag SS pada backward pass', () => {
    const tasks = [
      makeTask({ id: 'A', durationDays: 3 }),
      makeTask({ id: 'B', durationDays: 3 }),
    ];
    // A mulai Senin 19 (EF=2); B SS lag 1 -> mulai Selasa 20 (EF=3) => PE = 3.
    const dependencies = [makeDep('A', 'B', 'SS', 1)];
    const scheduled = computeSchedule({ tasks, dependencies, calendar: cal });
    const result = computeCpm({ tasks: scheduled, dependencies, calendar: cal, projectStartDate: '2026-10-19' });
    const a = result.tasks.find((task) => task.id === 'A');
    const b = result.tasks.find((task) => task.id === 'B');
    expect(a).toMatchObject({ es: 0, ef: 2, ls: 0, lf: 2, totalFloat: 0, isCritical: true });
    expect(b).toMatchObject({ es: 1, ef: 3, ls: 1, lf: 3, totalFloat: 0, isCritical: true });
    expect(result.projectEnd).toBe(3);
    expect(result.criticalPath).toEqual(['A', 'B']);
  });

  it('mengabaikan tugas induk dan hanya memakai tugas daun', () => {
    const parent = makeTask({ id: 'P' });
    const child = makeTask({ id: 'C', parentId: 'P', durationDays: 3 });
    const scheduled = computeSchedule({ tasks: [parent, child], dependencies: [], calendar: cal });
    const result = computeCpm({ tasks: scheduled, dependencies: [], calendar: cal, projectStartDate: '2026-10-19' });
    expect(result.tasks.map((task) => task.id)).toEqual(['C']);
    expect(result.criticalPath).toEqual(['C']);
  });

  it('menangani proyek tanpa tugas daun', () => {
    const result = computeCpm({ tasks: [], dependencies: [], calendar: cal, projectStartDate: '2026-10-19' });
    expect(result.tasks).toEqual([]);
    expect(result.projectEnd).toBe(0);
    expect(result.criticalPath).toEqual([]);
  });
});
