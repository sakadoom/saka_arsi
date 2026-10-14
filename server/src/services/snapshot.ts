/**
 * Pemetaan Prisma -> tipe `shared` dan bantuan akses data dengan cek kepemilikan.
 */
import type {
  Assignment as PrismaAssignment,
  Dependency as PrismaDependency,
  Holiday as PrismaHoliday,
  Project as PrismaProject,
  Resource as PrismaResource,
  Task as PrismaTask,
} from '@prisma/client';
import {
  createCalendar,
  flattenTasks,
  parseWeekendDays,
  type Assignment,
  type Calendar,
  type Dependency,
  type DependencyType,
  type Holiday,
  type ISODate,
  type Priority,
  type Project,
  type ProjectSnapshot,
  type Resource,
  type Task,
  type User,
} from 'shared';
import { prisma } from '../db.js';
import { notFound } from '../middleware/error.js';

export function toUserDTO(user: {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
}): User {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt.toISOString(),
  };
}

export function toProjectDTO(project: PrismaProject): Project {
  return {
    id: project.id,
    ownerId: project.ownerId,
    name: project.name,
    description: project.description,
    startDate: project.startDate,
    weekendDays: parseWeekendDays(project.weekendDays),
    createdAt: project.createdAt.toISOString(),
  };
}

export function toTaskDTO(task: PrismaTask): Task {
  return {
    id: task.id,
    projectId: task.projectId,
    parentId: task.parentId,
    position: task.position,
    name: task.name,
    description: task.description,
    durationDays: task.durationDays,
    startDate: task.startDate,
    scheduledStart: task.scheduledStart,
    scheduledEnd: task.scheduledEnd,
    priority: task.priority as Priority,
    color: task.color,
    progress: task.progress,
    optimisticDays: task.optimisticDays,
    pessimisticDays: task.pessimisticDays,
  };
}

export function toDependencyDTO(dependency: PrismaDependency): Dependency {
  return {
    id: dependency.id,
    predecessorId: dependency.predecessorId,
    successorId: dependency.successorId,
    type: dependency.type as DependencyType,
    lagDays: dependency.lagDays,
  };
}

export function toResourceDTO(resource: PrismaResource): Resource {
  return {
    id: resource.id,
    projectId: resource.projectId,
    name: resource.name,
    email: resource.email,
    role: resource.role,
    salary: resource.salary,
  };
}

export function toAssignmentDTO(assignment: PrismaAssignment): Assignment {
  return {
    id: assignment.id,
    taskId: assignment.taskId,
    resourceId: assignment.resourceId,
    allocationPercent: assignment.allocationPercent,
  };
}

export function toHolidayDTO(holiday: PrismaHoliday): Holiday {
  return {
    id: holiday.id,
    projectId: holiday.projectId,
    date: holiday.date,
    name: holiday.name,
  };
}

export function buildCalendar(
  project: Pick<PrismaProject, 'weekendDays'>,
  holidays: { date: string }[],
): Calendar {
  return createCalendar(parseWeekendDays(project.weekendDays), holidays.map((item) => item.date));
}

/** Mengambil proyek milik pengguna; selain pemilik dianggap 404. */
export async function requireOwnedProject(
  projectId: string,
  ownerId: string,
): Promise<PrismaProject> {
  const project = await prisma.project.findFirst({ where: { id: projectId, ownerId } });
  if (!project) throw notFound('Proyek tidak ditemukan.');
  return project;
}

export async function requireOwnedTask(taskId: string, ownerId: string) {
  const task = await prisma.task.findFirst({
    where: { id: taskId, project: { ownerId } },
    include: { project: true },
  });
  if (!task) throw notFound('Tugas tidak ditemukan.');
  return task;
}

export async function requireOwnedResource(resourceId: string, ownerId: string) {
  const resource = await prisma.resource.findFirst({
    where: { id: resourceId, project: { ownerId } },
    include: { project: true },
  });
  if (!resource) throw notFound('Anggota tim tidak ditemukan.');
  return resource;
}

export async function requireOwnedAssignment(assignmentId: string, ownerId: string) {
  const assignment = await prisma.assignment.findFirst({
    where: { id: assignmentId, task: { project: { ownerId } } },
    include: { task: { include: { project: true } } },
  });
  if (!assignment) throw notFound('Alokasi tidak ditemukan.');
  return assignment;
}

export async function requireOwnedDependency(dependencyId: string, ownerId: string) {
  const dependency = await prisma.dependency.findFirst({
    where: { id: dependencyId, predecessor: { project: { ownerId } } },
    include: { predecessor: { include: { project: true } } },
  });
  if (!dependency) throw notFound('Dependensi tidak ditemukan.');
  return dependency;
}

export async function requireOwnedHoliday(holidayId: string, ownerId: string) {
  const holiday = await prisma.holiday.findFirst({
    where: { id: holidayId, project: { ownerId } },
    include: { project: true },
  });
  if (!holiday) throw notFound('Hari libur tidak ditemukan.');
  return holiday;
}

/** Snapshot lengkap sebuah proyek: proyek, tugas, dependensi, resource, assignment, holiday. */
export async function buildSnapshot(projectId: string): Promise<ProjectSnapshot> {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) throw notFound('Proyek tidak ditemukan.');

  const [tasks, dependencies, resources, assignments, holidays] = await Promise.all([
    prisma.task.findMany({ where: { projectId } }),
    prisma.dependency.findMany({ where: { predecessor: { projectId } } }),
    prisma.resource.findMany({ where: { projectId } }),
    prisma.assignment.findMany({ where: { task: { projectId } } }),
    prisma.holiday.findMany({ where: { projectId } }),
  ]);

  return {
    project: toProjectDTO(project),
    tasks: flattenTasks(tasks.map(toTaskDTO)),
    dependencies: dependencies.map(toDependencyDTO),
    resources: resources.map(toResourceDTO).sort((a, b) => a.name.localeCompare(b.name)),
    assignments: assignments.map(toAssignmentDTO),
    holidays: holidays
      .map(toHolidayDTO)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)),
  };
}

/** Helper: nomor posisi berikutnya di antara saudara. */
export async function nextSiblingPosition(
  projectId: string,
  parentId: string | null,
): Promise<number> {
  const last = await prisma.task.findFirst({
    where: { projectId, parentId },
    orderBy: { position: 'desc' },
  });
  return last ? last.position + 1 : 0;
}

/** Helper: kedalaman tugas (0 untuk tugas akar). */
export async function taskDepthById(taskId: string): Promise<number> {
  let depth = 0;
  let current: string | null = taskId;
  const guard = new Set<string>();
  while (current) {
    if (guard.has(current)) break;
    guard.add(current);
    const row: { parentId: string | null } | null = await prisma.task.findUnique({
      where: { id: current },
      select: { parentId: true },
    });
    if (!row?.parentId) break;
    current = row.parentId;
    depth += 1;
  }
  return depth;
}

export type { ISODate };
