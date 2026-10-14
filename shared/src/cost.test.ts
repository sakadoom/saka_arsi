import { describe, expect, it } from 'vitest';
import { createCalendar } from './calendar.js';
import {
  WORKDAYS_PER_MONTH,
  computeProjectCost,
  computeResourceCosts,
  computeTaskCost,
  dailyRate,
  findOverallocations,
  formatIDR,
} from './cost.js';
import { computeSchedule } from './scheduler.js';
import type { Assignment, Resource, Task } from './types.js';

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

const andi: Resource = {
  id: 'r1',
  projectId: 'p1',
  name: 'Andi Pratama',
  email: 'andi@example.com',
  role: 'Project Manager',
  salary: 15_000_000,
};

const budi: Resource = {
  id: 'r2',
  projectId: 'p1',
  name: 'Budi Santoso',
  email: 'budi@example.com',
  role: 'Backend Developer',
  salary: 12_000_000,
};

describe('cost - tarif harian', () => {
  it('membagi gaji bulanan dengan 22 hari kerja', () => {
    expect(WORKDAYS_PER_MONTH).toBe(22);
    expect(dailyRate(12_000_000)).toBeCloseTo(545_454.5454, 3);
  });
});

describe('cost - biaya tugas dan proyek', () => {
  it('menghitung biaya dari durasi dan persen alokasi', () => {
    const task = makeTask({ id: 't1', durationDays: 10 });
    const assignments: Assignment[] = [
      { id: 'a1', taskId: 't1', resourceId: 'r2', allocationPercent: 50 },
    ];
    const row = computeTaskCost(task, assignments, [budi]);
    // 12.000.000 / 22 * 10 * 0.5 = 2.727.272,73
    expect(row.cost).toBe(2_727_273);
    expect(row.assignments).toHaveLength(1);
    expect(row.assignments[0].resourceName).toBe('Budi Santoso');
  });

  it('menjumlahkan beberapa assignment pada satu tugas', () => {
    const task = makeTask({ id: 't1', durationDays: 12 });
    const assignments: Assignment[] = [
      { id: 'a1', taskId: 't1', resourceId: 'r2', allocationPercent: 50 },
      { id: 'a2', taskId: 't1', resourceId: 'r1', allocationPercent: 100 },
    ];
    const row = computeTaskCost(task, assignments, [andi, budi]);
    const expected = (12_000_000 / 22) * 12 * 0.5 + (15_000_000 / 22) * 12;
    expect(row.cost).toBe(Math.round(expected));
  });

  it('menghitung total proyek hanya dari tugas daun', () => {
    const parent = makeTask({ id: 'p', name: 'Induk' });
    const child = makeTask({ id: 'c', parentId: 'p', durationDays: 5 });
    const scheduled = computeSchedule({ tasks: [parent, child], dependencies: [], calendar: cal });
    const assignments: Assignment[] = [
      { id: 'a1', taskId: 'c', resourceId: 'r1', allocationPercent: 100 },
      { id: 'a2', taskId: 'p', resourceId: 'r2', allocationPercent: 100 },
    ];
    const result = computeProjectCost({ tasks: scheduled, assignments, resources: [andi, budi] });
    expect(result.tasks.map((row) => row.taskId)).toEqual(['c']);
    expect(result.totalCost).toBe(Math.round((15_000_000 / 22) * 5));
  });

  it('menghitung biaya per anggota tim', () => {
    const task = makeTask({ id: 't1', durationDays: 11 });
    const assignments: Assignment[] = [
      { id: 'a1', taskId: 't1', resourceId: 'r1', allocationPercent: 100 },
    ];
    const costs = computeResourceCosts({ tasks: [task], assignments, resources: [andi, budi] });
    expect(costs.get('r1')).toBe(Math.round((15_000_000 / 22) * 11));
    expect(costs.get('r2')).toBe(0);
  });

  it('memformat rupiah', () => {
    const formatted = formatIDR(15_000_000);
    expect(formatted).toContain('15.000.000');
    expect(formatted).toContain('Rp');
  });
});

describe('cost - peringatan over-alokasi', () => {
  it('tidak memberi peringatan saat total alokasi tepat 100', () => {
    const t1 = makeTask({ id: 't1', startDate: '2026-10-19', durationDays: 5 });
    const assigned: Assignment[] = [
      { id: 'a1', taskId: 't1', resourceId: 'r1', allocationPercent: 100 },
    ];
    const scheduled = computeSchedule({ tasks: [t1], dependencies: [], calendar: cal });
    expect(findOverallocations({ tasks: scheduled, assignments: assigned, resources: [andi] }, cal)).toEqual([]);
  });

  it('memberi peringatan saat tugas tumpang tindih melebihi 100 persen', () => {
    const t1 = makeTask({ id: 't1', startDate: '2026-10-19', durationDays: 5 });
    const t2 = makeTask({ id: 't2', startDate: '2026-10-21', durationDays: 3 });
    const assignments: Assignment[] = [
      { id: 'a1', taskId: 't1', resourceId: 'r1', allocationPercent: 60 },
      { id: 'a2', taskId: 't2', resourceId: 'r1', allocationPercent: 60 },
    ];
    const scheduled = computeSchedule({ tasks: [t1, t2], dependencies: [], calendar: cal });
    const warnings = findOverallocations({ tasks: scheduled, assignments, resources: [andi] }, cal);
    // Tumpang tindih Rabu 21, Kamis 22, Jumat 23 (Senin 19 dan Selasa 20 hanya t1).
    expect(warnings).toHaveLength(3);
    expect(warnings.map((warning) => warning.date)).toEqual([
      '2026-10-21',
      '2026-10-22',
      '2026-10-23',
    ]);
    expect(warnings[0].totalPercent).toBe(120);
    expect(warnings[0].resourceName).toBe('Andi Pratama');
    expect(warnings[0].taskIds.sort()).toEqual(['t1', 't2']);
  });

  it('mengabaikan akhir pekan dan hari libur', () => {
    const t1 = makeTask({ id: 't1', startDate: '2026-10-19', durationDays: 5 });
    const t2 = makeTask({ id: 't2', startDate: '2026-10-19', durationDays: 5 });
    const assignments: Assignment[] = [
      { id: 'a1', taskId: 't1', resourceId: 'r1', allocationPercent: 50 },
      { id: 'a2', taskId: 't2', resourceId: 'r1', allocationPercent: 50 },
    ];
    const scheduled = computeSchedule({ tasks: [t1, t2], dependencies: [], calendar: cal });
    expect(findOverallocations({ tasks: scheduled, assignments, resources: [andi] }, cal)).toEqual([]);
  });
});
