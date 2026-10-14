/**
 * Diagram PERT (activity-on-node). Tata letak: kolom = kedalaman jalur
 * terpanjang dari node awal. Estimasi tiga titik bersifat informasi tambahan
 * dan tidak mengubah jadwal.
 */
import { computeCpm, type CpmInput, type CpmResult } from './cpm.js';
import { findLeafTasks, topologicalLeafOrder } from './scheduler.js';
import type { DependencyType, Task } from './types.js';

export interface PertNode {
  id: string;
  name: string;
  durationDays: number;
  es: number;
  ef: number;
  ls: number;
  lf: number;
  slack: number;
  isCritical: boolean;
  /** Kolom tata letak (0 = paling kiri). */
  column: number;
  optimisticDays: number | null;
  pessimisticDays: number | null;
  /** te = (o + 4m + p) / 6 */
  expectedTime: number | null;
  /** ((p - o) / 6)^2 */
  variance: number | null;
  color: string;
  progress: number;
}

export interface PertEdge {
  id: string;
  from: string;
  to: string;
  type: DependencyType;
  lagDays: number;
  isCritical: boolean;
}

export interface PertResult {
  nodes: PertNode[];
  edges: PertEdge[];
  columnCount: number;
  cpm: CpmResult;
  totalVariance: number | null;
  standardDeviation: number | null;
  criticalExpectedTime: number | null;
}

export interface PertInput extends CpmInput {
  tasks: Task[];
  dependencies: CpmInput['dependencies'];
}

export function computeThreePointEstimate(
  optimisticDays: number | null,
  durationDays: number,
  pessimisticDays: number | null,
): { expectedTime: number; variance: number } | null {
  if (optimisticDays === null || pessimisticDays === null) return null;
  const o = optimisticDays;
  const m = durationDays;
  const p = pessimisticDays;
  const expectedTime = (o + 4 * m + p) / 6;
  const variance = ((p - o) / 6) ** 2;
  return { expectedTime, variance };
}

export function computePert(input: PertInput): PertResult {
  const cpm = computeCpm(input);
  const leafIds = new Set(findLeafTasks(input.tasks).map((task) => task.id));
  const byId = new Map(input.tasks.map((task) => [task.id, task]));
  const cpmById = new Map(cpm.tasks.map((task) => [task.id, task]));
  const ordered = topologicalLeafOrder(input.tasks, input.dependencies);

  // Kolom = kedalaman jalur terpanjang dari node awal.
  const columnOf = new Map<string, number>();
  for (const task of ordered) {
    const incoming = input.dependencies.filter(
      (dep) => dep.successorId === task.id && leafIds.has(dep.predecessorId),
    );
    const base = incoming.reduce(
      (acc, dep) => Math.max(acc, (columnOf.get(dep.predecessorId) ?? 0) + 1),
      0,
    );
    columnOf.set(task.id, base);
  }

  const nodes: PertNode[] = ordered
    .filter((task) => cpmById.has(task.id))
    .map((task) => {
      const cpmTask = cpmById.get(task.id) as NonNullable<ReturnType<typeof cpmById.get>>;
      const source = byId.get(task.id) as Task;
      const estimate = computeThreePointEstimate(
        source.optimisticDays,
        cpmTask.durationDays,
        source.pessimisticDays,
      );
      return {
        id: task.id,
        name: task.name,
        durationDays: cpmTask.durationDays,
        es: cpmTask.es,
        ef: cpmTask.ef,
        ls: cpmTask.ls,
        lf: cpmTask.lf,
        slack: cpmTask.totalFloat,
        isCritical: cpmTask.isCritical,
        column: columnOf.get(task.id) ?? 0,
        optimisticDays: source.optimisticDays,
        pessimisticDays: source.pessimisticDays,
        expectedTime: estimate ? Number(estimate.expectedTime.toFixed(2)) : null,
        variance: estimate ? Number(estimate.variance.toFixed(3)) : null,
        color: source.color,
        progress: source.progress,
      };
    });

  const nodeIds = new Set(nodes.map((node) => node.id));
  const edges: PertEdge[] = input.dependencies
    .filter((dep) => nodeIds.has(dep.predecessorId) && nodeIds.has(dep.successorId))
    .map((dep) => {
      const from = nodes.find((node) => node.id === dep.predecessorId);
      const to = nodes.find((node) => node.id === dep.successorId);
      return {
        id: dep.id,
        from: dep.predecessorId,
        to: dep.successorId,
        type: dep.type,
        lagDays: dep.lagDays,
        isCritical: Boolean(from?.isCritical && to?.isCritical),
      };
    });

  const criticalPathIds = new Set(cpm.criticalPath);
  const criticalWithVariance = nodes.filter(
    (node) => criticalPathIds.has(node.id) && node.variance !== null,
  );
  const totalVariance =
    criticalWithVariance.length > 0
      ? Number(criticalWithVariance.reduce((sum, node) => sum + (node.variance ?? 0), 0).toFixed(3))
      : null;
  const criticalExpectedTime =
    criticalWithVariance.length > 0
      ? Number(
          criticalWithVariance.reduce((sum, node) => sum + (node.expectedTime ?? 0), 0).toFixed(2),
        )
      : null;

  return {
    nodes,
    edges,
    columnCount: nodes.length > 0 ? Math.max(...nodes.map((node) => node.column)) + 1 : 0,
    cpm,
    totalVariance,
    standardDeviation: totalVariance === null ? null : Number(Math.sqrt(totalVariance).toFixed(3)),
    criticalExpectedTime,
  };
}
