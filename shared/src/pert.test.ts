import { describe, expect, it } from 'vitest';
import { createCalendar } from './calendar.js';
import { computePert, computeThreePointEstimate } from './pert.js';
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

function buildVectorNetwork() {
  const tasks = [
    makeTask({ id: 'A', durationDays: 3, optimisticDays: 2, pessimisticDays: 5 }),
    makeTask({ id: 'B', durationDays: 2, optimisticDays: 1, pessimisticDays: 5 }),
    makeTask({ id: 'C', durationDays: 5, optimisticDays: 4, pessimisticDays: 10 }),
    makeTask({ id: 'D', durationDays: 1, optimisticDays: 1, pessimisticDays: 2 }),
  ];
  const dependencies = [makeDep('A', 'B'), makeDep('A', 'C'), makeDep('B', 'D'), makeDep('C', 'D')];
  const scheduled = computeSchedule({ tasks, dependencies, calendar: cal });
  return { tasks: scheduled, dependencies };
}

describe('pert - estimasi tiga titik', () => {
  it('menghitung te dan variansi', () => {
    const estimate = computeThreePointEstimate(8, 10, 15);
    expect(estimate?.expectedTime).toBeCloseTo(10.5, 5);
    expect(estimate?.variance).toBeCloseTo((7 / 6) ** 2, 5);
  });

  it('mengembalikan null bila salah satu estimasi kosong', () => {
    expect(computeThreePointEstimate(null, 5, 10)).toBeNull();
    expect(computeThreePointEstimate(2, 5, null)).toBeNull();
  });
});

describe('pert - jaringan vektor 6.11', () => {
  const { tasks, dependencies } = buildVectorNetwork();
  const result = computePert({
    tasks,
    dependencies,
    calendar: cal,
    projectStartDate: '2026-10-19',
  });

  const node = (id: string) => {
    const found = result.nodes.find((item) => item.id === id);
    if (!found) throw new Error(`Node ${id} tidak ada.`);
    return found;
  };

  it('membuat satu node per tugas daun', () => {
    expect(result.nodes.map((item) => item.id).sort()).toEqual(['A', 'B', 'C', 'D']);
  });

  it('menandai node kritis sesuai hasil CPM', () => {
    expect(node('A').isCritical).toBe(true);
    expect(node('B').isCritical).toBe(false);
    expect(node('C').isCritical).toBe(true);
    expect(node('D').isCritical).toBe(true);
    expect(node('B').slack).toBe(3);
  });

  it('menata kolom menurut kedalaman jalur terpanjang', () => {
    expect(node('A').column).toBe(0);
    expect(node('B').column).toBe(1);
    expect(node('C').column).toBe(1);
    expect(node('D').column).toBe(2);
    expect(result.columnCount).toBe(3);
  });

  it('menandai panah kritis hanya antar node kritis', () => {
    const edge = (from: string, to: string) =>
      result.edges.find((item) => item.from === from && item.to === to);
    expect(edge('A', 'C')?.isCritical).toBe(true);
    expect(edge('C', 'D')?.isCritical).toBe(true);
    expect(edge('A', 'B')?.isCritical).toBe(false);
    expect(edge('B', 'D')?.isCritical).toBe(false);
  });

  it('menjumlahkan variansi dan simpangan baku sepanjang jalur kritis', () => {
    // Jalur kritis A -> C -> D. B tidak kritis sehingga tidak dihitung.
    const expectedVariance =
      ((5 - 2) / 6) ** 2 + ((10 - 4) / 6) ** 2 + ((2 - 1) / 6) ** 2;
    expect(result.totalVariance).toBeCloseTo(Number(expectedVariance.toFixed(3)), 3);
    expect(result.standardDeviation).toBeCloseTo(
      Number(Math.sqrt(Number(expectedVariance.toFixed(3))).toFixed(3)),
      3,
    );
    // te(A)=3.17, te(C)=5.67, te(D)=1.17
    expect(result.criticalExpectedTime).toBeCloseTo(10, 1);
  });

  it('menyertakan data estimasi pada node', () => {
    expect(node('B').expectedTime).toBeCloseTo((1 + 8 + 5) / 6, 2);
    expect(node('B').variance).toBeCloseTo(((5 - 1) / 6) ** 2, 2);
    expect(node('A').expectedTime).toBeCloseTo((2 + 12 + 5) / 6, 2);
  });
});

describe('pert - tanpa estimasi tiga titik', () => {
  it('mengembalikan variance null', () => {
    const tasks = [makeTask({ id: 'A', durationDays: 2 })];
    const scheduled = computeSchedule({ tasks, dependencies: [], calendar: cal });
    const result = computePert({ tasks: scheduled, dependencies: [], calendar: cal, projectStartDate: '2026-10-19' });
    expect(result.totalVariance).toBeNull();
    expect(result.standardDeviation).toBeNull();
    expect(result.criticalExpectedTime).toBeNull();
    expect(result.nodes[0]).toMatchObject({
      expectedTime: null,
      variance: null,
      isCritical: true,
    });
  });
});
