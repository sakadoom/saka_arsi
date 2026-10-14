/**
 * Biaya dan beban kerja.
 * Tarif harian = gaji bulanan / 22. Biaya tugas = jumlah (tarif harian × durasi
 * × allocationPercent / 100) untuk setiap assignment tugas daun.
 */
import { eachDay, type ISODate } from './dates.js';
import { isWorkingDay, type Calendar } from './calendar.js';
import { findLeafTasks } from './scheduler.js';
import type { Assignment, Resource, Task } from './types.js';

export const WORKDAYS_PER_MONTH = 22;

export function dailyRate(salary: number): number {
  return salary / WORKDAYS_PER_MONTH;
}

export interface AssignmentCost {
  assignmentId: string;
  resourceId: string;
  resourceName: string;
  allocationPercent: number;
  cost: number;
}

export interface TaskCost {
  taskId: string;
  taskName: string;
  durationDays: number;
  cost: number;
  assignments: AssignmentCost[];
}

export interface ProjectCost {
  totalCost: number;
  tasks: TaskCost[];
}

export interface CostInput {
  tasks: Task[];
  assignments: Assignment[];
  resources: Resource[];
}

export function computeTaskCost(task: Task, assignments: Assignment[], resources: Resource[]): TaskCost {
  const resourceById = new Map(resources.map((resource) => [resource.id, resource]));
  const durationDays = Math.max(1, task.durationDays);
  const rows: AssignmentCost[] = [];
  let total = 0;

  for (const assignment of assignments) {
    if (assignment.taskId !== task.id) continue;
    const resource = resourceById.get(assignment.resourceId);
    if (!resource) continue;
    const cost = dailyRate(resource.salary) * durationDays * (assignment.allocationPercent / 100);
    rows.push({
      assignmentId: assignment.id,
      resourceId: resource.id,
      resourceName: resource.name,
      allocationPercent: assignment.allocationPercent,
      cost: Math.round(cost),
    });
    total += cost;
  }

  rows.sort((a, b) => b.cost - a.cost);
  return {
    taskId: task.id,
    taskName: task.name,
    durationDays,
    cost: Math.round(total),
    assignments: rows,
  };
}

/** Total biaya proyek dihitung dari seluruh tugas daun. */
export function computeProjectCost({ tasks, assignments, resources }: CostInput): ProjectCost {
  const leaves = findLeafTasks(tasks);
  const rows = leaves
    .map((task) => computeTaskCost(task, assignments, resources))
    .filter((row) => row.assignments.length > 0);
  const totalCost = rows.reduce((sum, row) => sum + row.cost, 0);
  return { totalCost, tasks: rows.sort((a, b) => b.cost - a.cost) };
}

/** Biaya per anggota tim. */
export function computeResourceCosts({ tasks, assignments, resources }: CostInput): Map<string, number> {
  const result = new Map<string, number>();
  for (const resource of resources) result.set(resource.id, 0);
  const leaves = new Set(findLeafTasks(tasks).map((task) => task.id));
  const resourceById = new Map(resources.map((resource) => [resource.id, resource]));

  for (const task of tasks) {
    if (!leaves.has(task.id)) continue;
    for (const assignment of assignments) {
      if (assignment.taskId !== task.id) continue;
      const resource = resourceById.get(assignment.resourceId);
      if (!resource) continue;
      const cost = dailyRate(resource.salary) * Math.max(1, task.durationDays) * (assignment.allocationPercent / 100);
      result.set(resource.id, (result.get(resource.id) ?? 0) + cost);
    }
  }

  for (const [key, value] of result) result.set(key, Math.round(value));
  return result;
}

export interface OverallocationWarning {
  resourceId: string;
  resourceName: string;
  date: ISODate;
  totalPercent: number;
  taskIds: string[];
}

interface DayUsage {
  total: number;
  tasks: Set<string>;
}

/** Peta pemakaian alokasi per resource per hari kerja (tugas daun saja). */
function buildUsageMap(
  { tasks, assignments, resources }: CostInput,
  calendar: Calendar,
): Map<string, Map<ISODate, DayUsage>> {
  const leaves = findLeafTasks(tasks).filter((task) => task.scheduledStart && task.scheduledEnd);
  const resourceIds = new Set(resources.map((resource) => resource.id));
  const usages = new Map<string, Map<ISODate, DayUsage>>();

  for (const task of leaves) {
    const assignmentsForTask = assignments.filter((assignment) => assignment.taskId === task.id);
    if (assignmentsForTask.length === 0) continue;
    const days = eachDay(task.scheduledStart as ISODate, task.scheduledEnd as ISODate).filter((day) =>
      isWorkingDay(calendar, day),
    );
    for (const assignment of assignmentsForTask) {
      if (!resourceIds.has(assignment.resourceId)) continue;
      let perDate = usages.get(assignment.resourceId);
      if (!perDate) {
        perDate = new Map();
        usages.set(assignment.resourceId, perDate);
      }
      for (const day of days) {
        const entry = perDate.get(day) ?? { total: 0, tasks: new Set<string>() };
        entry.total += assignment.allocationPercent;
        entry.tasks.add(task.id);
        perDate.set(day, entry);
      }
    }
  }

  return usages;
}

/**
 * Peringatan over-alokasi: total allocationPercent seorang resource pada tugas
 * daun yang tumpang tindih melebihi 100 pada suatu hari kerja.
 */
export function findOverallocations(
  input: CostInput,
  calendar: Calendar,
): OverallocationWarning[] {
  const resourceById = new Map(input.resources.map((resource) => [resource.id, resource]));
  const warnings: OverallocationWarning[] = [];

  for (const [resourceId, perDate] of buildUsageMap(input, calendar)) {
    const resource = resourceById.get(resourceId);
    if (!resource) continue;
    for (const [date, entry] of perDate) {
      if (entry.total > 100) {
        warnings.push({
          resourceId,
          resourceName: resource.name,
          date,
          totalPercent: entry.total,
          taskIds: [...entry.tasks],
        });
      }
    }
  }

  warnings.sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : a.resourceName.localeCompare(b.resourceName),
  );
  return warnings;
}

export interface ResourceLoadAssignment {
  taskId: string;
  taskName: string;
  allocationPercent: number;
  cost: number;
}

export interface ResourceLoadRow {
  resourceId: string;
  name: string;
  role: string;
  email: string;
  salary: number;
  dailyRate: number;
  assignments: ResourceLoadAssignment[];
  totalCost: number;
  /** Alokasi tertinggi pada satu hari kerja. */
  peakAllocationPercent: number;
  overallocatedDays: number;
}

/** Beban kerja setiap anggota tim beserta biayanya. */
export function computeResourceLoad(input: CostInput, calendar: Calendar): ResourceLoadRow[] {
  const leaves = new Map(findLeafTasks(input.tasks).map((task) => [task.id, task]));
  const usages = buildUsageMap(input, calendar);
  const costs = computeResourceCosts(input);

  const rows: ResourceLoadRow[] = input.resources.map((resource) => {
    const assignments: ResourceLoadAssignment[] = [];
    for (const assignment of input.assignments) {
      if (assignment.resourceId !== resource.id) continue;
      const task = leaves.get(assignment.taskId);
      if (!task) continue;
      assignments.push({
        taskId: task.id,
        taskName: task.name,
        allocationPercent: assignment.allocationPercent,
        cost: Math.round(
          dailyRate(resource.salary) * Math.max(1, task.durationDays) * (assignment.allocationPercent / 100),
        ),
      });
    }
    assignments.sort((a, b) => b.cost - a.cost);

    const perDate = usages.get(resource.id);
    let peak = 0;
    let overallocatedDays = 0;
    for (const entry of perDate?.values() ?? []) {
      peak = Math.max(peak, entry.total);
      if (entry.total > 100) overallocatedDays += 1;
    }

    return {
      resourceId: resource.id,
      name: resource.name,
      role: resource.role,
      email: resource.email,
      salary: resource.salary,
      dailyRate: dailyRate(resource.salary),
      assignments,
      totalCost: costs.get(resource.id) ?? 0,
      peakAllocationPercent: peak,
      overallocatedDays,
    };
  });

  return rows.sort((a, b) => b.totalCost - a.totalCost || a.name.localeCompare(b.name));
}

/** Format rupiah Indonesia, misalnya `Rp15.000.000`. */
export function formatIDR(value: number): string {
  const rounded = Math.round(value);
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(rounded);
}

/** Format angka biasa dengan pemisah ribuan gaya Indonesia. */
export function formatNumberID(value: number): string {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(value);
}
