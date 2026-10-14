import { Router } from 'express';
import {
  MAX_TASK_DEPTH,
  dependencyCreateSchema,
  taskCreateSchema,
  taskMoveSchema,
  taskUpdateSchema,
  wouldCreateCycle,
  type DependencyCreateInput,
  type TaskCreateInput,
  type TaskMoveInput,
  type TaskUpdateInput,
} from 'shared';
import { prisma } from '../db.js';
import { authenticate, currentUserId } from '../middleware/auth.js';
import {
  asyncHandler,
  conflict,
  HttpError,
  notFound,
  validationError,
} from '../middleware/error.js';
import { validateBody } from '../middleware/validate.js';
import { recomputeProject } from '../services/recompute.js';
import {
  nextSiblingPosition,
  requireOwnedProject,
  requireOwnedTask,
  taskDepthById,
  toDependencyDTO,
} from '../services/snapshot.js';

export const tasksRouter = Router();

// Middleware dibatasi pada prefiks rute router ini supaya rute tak dikenal
// tetap menghasilkan 404, bukan 401.
tasksRouter.use('/projects/:id/tasks', authenticate);
tasksRouter.use('/tasks', authenticate);

const SUMMARY_EDITABLE_FIELDS = ['name', 'description', 'color', 'priority'] as const;

interface HierarchyRow {
  id: string;
  parentId: string | null;
}

async function loadHierarchy(projectId: string): Promise<HierarchyRow[]> {
  return prisma.task.findMany({
    where: { projectId },
    select: { id: true, parentId: true },
  });
}

/** Apakah `ancestorId` berada di atas `nodeId` pada pohon tugas. */
function isAncestorOf(rows: HierarchyRow[], ancestorId: string, nodeId: string): boolean {
  const parentOf = new Map(rows.map((row) => [row.id, row.parentId]));
  let cursor = parentOf.get(nodeId) ?? null;
  const guard = new Set<string>();
  while (cursor) {
    if (cursor === ancestorId) return true;
    if (guard.has(cursor)) return false;
    guard.add(cursor);
    cursor = parentOf.get(cursor) ?? null;
  }
  return false;
}

/** Tinggi sub-pohon sebuah tugas (0 untuk tugas daun). */
function subtreeHeight(rows: HierarchyRow[], taskId: string): number {
  const childrenOf = new Map<string, string[]>();
  for (const row of rows) {
    if (!row.parentId) continue;
    const list = childrenOf.get(row.parentId);
    if (list) list.push(row.id);
    else childrenOf.set(row.parentId, [row.id]);
  }
  const height = (id: string, seen: Set<string>): number => {
    if (seen.has(id)) return 0;
    seen.add(id);
    const children = childrenOf.get(id) ?? [];
    if (children.length === 0) return 0;
    return 1 + Math.max(...children.map((child) => height(child, seen)));
  };
  return height(taskId, new Set());
}

async function assertNeitherRelation(taskId: string, label: string): Promise<void> {
  const [dependencies, assignments] = await Promise.all([
    prisma.dependency.count({ where: { OR: [{ predecessorId: taskId }, { successorId: taskId }] } }),
    prisma.assignment.count({ where: { taskId } }),
  ]);
  if (dependencies > 0 || assignments > 0) {
    throw conflict(
      'TASK_HAS_RELATIONS',
      `${label} sudah punya dependensi atau assignment. Tugas yang punya dependensi atau assignment tidak boleh diberi anak.`,
    );
  }
}

async function assertLeafTask(taskId: string, label: string): Promise<void> {
  const children = await prisma.task.count({ where: { parentId: taskId } });
  if (children > 0) {
    throw validationError(
      `${label} adalah tugas induk. Hanya tugas daun yang boleh punya dependensi atau assignment.`,
    );
  }
}

/** POST /projects/:id/tasks */
tasksRouter.post(
  '/projects/:id/tasks',
  validateBody(taskCreateSchema),
  asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const project = await requireOwnedProject(req.params.id, userId);
    const body = req.body as TaskCreateInput;
    const parentId = body.parentId ?? null;

    if (parentId) {
      const parent = await prisma.task.findFirst({ where: { id: parentId, projectId: project.id } });
      if (!parent) throw notFound('Tugas induk tidak ditemukan pada proyek ini.');

      const parentDepth = await taskDepthById(parentId);
      if (parentDepth + 1 > MAX_TASK_DEPTH - 1) {
        throw validationError(`Sub-tugas maksimal ${MAX_TASK_DEPTH} level.`);
      }
      await assertNeitherRelation(parentId, 'Tugas induk');
    }

    const position = body.position ?? (await nextSiblingPosition(project.id, parentId));

    const created = await prisma.task.create({
      data: {
        projectId: project.id,
        parentId,
        position,
        name: body.name,
        description: body.description ?? null,
        durationDays: body.durationDays,
        startDate: body.startDate,
        priority: body.priority,
        color: body.color,
        progress: body.progress,
        optimisticDays: body.optimisticDays ?? null,
        pessimisticDays: body.pessimisticDays ?? null,
      },
    });

    const tasks = await recomputeProject(project.id);
    res.status(201).json({ tasks, taskId: created.id });
  }),
);

/** PATCH /tasks/:id */
tasksRouter.patch(
  '/tasks/:id',
  validateBody(taskUpdateSchema),
  asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const task = await requireOwnedTask(req.params.id, userId);
    const body = req.body as TaskUpdateInput;

    const children = await prisma.task.count({ where: { parentId: task.id } });
    if (children > 0) {
      const illegal = Object.keys(body).filter(
        (key) => !(SUMMARY_EDITABLE_FIELDS as readonly string[]).includes(key),
      );
      if (illegal.length > 0) {
        throw validationError(
          'Tugas induk hanya boleh diubah nama, deskripsi, warna, dan prioritasnya. Kolom lain dihitung otomatis.',
          { fields: illegal },
        );
      }
    }

    await prisma.task.update({
      where: { id: task.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.description !== undefined ? { description: body.description ?? null } : {}),
        ...(body.durationDays !== undefined ? { durationDays: body.durationDays } : {}),
        ...(body.startDate !== undefined ? { startDate: body.startDate } : {}),
        ...(body.priority !== undefined ? { priority: body.priority } : {}),
        ...(body.color !== undefined ? { color: body.color } : {}),
        ...(body.progress !== undefined ? { progress: body.progress } : {}),
        ...(body.optimisticDays !== undefined ? { optimisticDays: body.optimisticDays ?? null } : {}),
        ...(body.pessimisticDays !== undefined
          ? { pessimisticDays: body.pessimisticDays ?? null }
          : {}),
      },
    });

    const tasks = await recomputeProject(task.projectId);
    res.json({ tasks });
  }),
);

/** DELETE /tasks/:id - menghapus tugas beserta anak, dependensi, dan assignment. */
tasksRouter.delete(
  '/tasks/:id',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const task = await requireOwnedTask(req.params.id, userId);
    await prisma.task.delete({ where: { id: task.id } });
    const tasks = await recomputeProject(task.projectId);
    res.json({ tasks });
  }),
);

/** POST /tasks/:id/move - mengubah induk dan posisi. */
tasksRouter.post(
  '/tasks/:id/move',
  validateBody(taskMoveSchema),
  asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const task = await requireOwnedTask(req.params.id, userId);
    const { parentId, position } = req.body as TaskMoveInput;

    if (parentId === task.id) {
      throw validationError('Tugas tidak bisa menjadi induk dirinya sendiri.');
    }

    if (parentId) {
      const parent = await prisma.task.findFirst({ where: { id: parentId, projectId: task.projectId } });
      if (!parent) throw notFound('Tugas induk tidak ditemukan pada proyek ini.');

      const rows = await loadHierarchy(task.projectId);
      if (isAncestorOf(rows, task.id, parentId)) {
        throw validationError('Tugas tidak bisa dipindahkan ke bawah keturunannya sendiri.');
      }
      const parentDepth = await taskDepthById(parentId);
      if (parentDepth + 1 + subtreeHeight(rows, task.id) > MAX_TASK_DEPTH - 1) {
        throw validationError(`Sub-tugas maksimal ${MAX_TASK_DEPTH} level.`);
      }
      await assertNeitherRelation(parentId, 'Tugas induk');
    }

    const siblings = await prisma.task.findMany({
      where: { projectId: task.projectId, parentId },
      orderBy: { position: 'asc' },
      select: { id: true },
    });

    const order = siblings.map((sibling) => sibling.id).filter((id) => id !== task.id);
    const index = Math.min(Math.max(position, 0), order.length);
    order.splice(index, 0, task.id);

    await prisma.$transaction(
      order.map((id, orderIndex) =>
        prisma.task.update({ where: { id }, data: { position: orderIndex, parentId } }),
      ),
    );

    const tasks = await recomputeProject(task.projectId);
    res.json({ tasks });
  }),
);

/** POST /tasks/:id/dependencies - menambah predecessor untuk tugas :id. */
tasksRouter.post(
  '/tasks/:id/dependencies',
  validateBody(dependencyCreateSchema),
  asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const successor = await requireOwnedTask(req.params.id, userId);
    const { predecessorId, type, lagDays } = req.body as DependencyCreateInput;

    if (predecessorId === successor.id) {
      throw validationError('Sebuah tugas tidak boleh bergantung pada dirinya sendiri.');
    }

    const predecessor = await prisma.task.findFirst({
      where: { id: predecessorId, projectId: successor.projectId },
    });
    if (!predecessor) throw notFound('Tugas pendahulu tidak ditemukan pada proyek ini.');

    await assertLeafTask(predecessor.id, 'Tugas pendahulu');
    await assertLeafTask(successor.id, 'Tugas penerus');

    const duplicate = await prisma.dependency.findUnique({
      where: { predecessorId_successorId: { predecessorId, successorId: successor.id } },
    });
    if (duplicate) {
      throw conflict('DUPLICATE_DEPENDENCY', 'Dependensi antara kedua tugas tersebut sudah ada.');
    }

    const edges = await prisma.dependency.findMany({
      where: { predecessor: { projectId: successor.projectId } },
      select: { predecessorId: true, successorId: true },
    });
    if (wouldCreateCycle(edges, predecessorId, successor.id)) {
      throw new HttpError(
        422,
        'CYCLE_DETECTED',
        'Dependensi ini akan membentuk siklus. Periksa kembali urutan tugas.',
      );
    }

    const created = await prisma.dependency.create({
      data: { predecessorId, successorId: successor.id, type, lagDays },
    });

    const tasks = await recomputeProject(successor.projectId);
    res.status(201).json({ tasks, dependency: toDependencyDTO(created) });
  }),
);
