import { Router } from 'express';
import {
  DEFAULT_WEEKEND_DAYS,
  projectCreateSchema,
  projectUpdateSchema,
  serializeWeekendDays,
  type ProjectCreateInput,
  type ProjectUpdateInput,
} from 'shared';
import { prisma } from '../db.js';
import { authenticate, currentUserId } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/error.js';
import { validateBody } from '../middleware/validate.js';
import { recomputeProject } from '../services/recompute.js';
import { buildSnapshot, requireOwnedProject, toProjectDTO } from '../services/snapshot.js';

export const projectsRouter = Router();

projectsRouter.use(authenticate);

projectsRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const userId = currentUserId(res);
    const projects = await prisma.project.findMany({
      where: { ownerId: userId },
      orderBy: { createdAt: 'asc' },
      include: { _count: { select: { tasks: true, resources: true } } },
    });

    res.json({
      projects: projects.map((project) => ({
        ...toProjectDTO(project),
        taskCount: project._count.tasks,
        resourceCount: project._count.resources,
      })),
    });
  }),
);

projectsRouter.post(
  '/',
  validateBody(projectCreateSchema),
  asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const body = req.body as ProjectCreateInput;

    const project = await prisma.project.create({
      data: {
        ownerId: userId,
        name: body.name,
        description: body.description ?? null,
        startDate: body.startDate,
        weekendDays: serializeWeekendDays(body.weekendDays ?? DEFAULT_WEEKEND_DAYS),
      },
    });

    res.status(201).json({ project: toProjectDTO(project) });
  }),
);

projectsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const project = await requireOwnedProject(req.params.id, userId);
    res.json(await buildSnapshot(project.id));
  }),
);

projectsRouter.patch(
  '/:id',
  validateBody(projectUpdateSchema),
  asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const project = await requireOwnedProject(req.params.id, userId);
    const body = req.body as ProjectUpdateInput;

    await prisma.project.update({
      where: { id: project.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.description !== undefined ? { description: body.description ?? null } : {}),
        ...(body.startDate !== undefined ? { startDate: body.startDate } : {}),
        ...(body.weekendDays !== undefined
          ? { weekendDays: serializeWeekendDays(body.weekendDays) }
          : {}),
      },
    });

    // Perubahan tanggal mulai atau kalender menggeser jadwal.
    await recomputeProject(project.id);
    res.json(await buildSnapshot(project.id));
  }),
);

projectsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const project = await requireOwnedProject(req.params.id, userId);
    await prisma.project.delete({ where: { id: project.id } });
    res.status(204).send();
  }),
);
