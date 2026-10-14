import { Router } from 'express';
import {
  computeResourceLoad,
  resourceCreateSchema,
  resourceUpdateSchema,
  type ResourceCreateInput,
  type ResourceUpdateInput,
} from 'shared';
import { prisma } from '../db.js';
import { authenticate, currentUserId } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/error.js';
import { validateBody } from '../middleware/validate.js';
import {
  buildCalendar,
  requireOwnedProject,
  requireOwnedResource,
  toAssignmentDTO,
  toResourceDTO,
  toTaskDTO,
} from '../services/snapshot.js';

export const resourcesRouter = Router();

resourcesRouter.use('/projects/:id/resources', authenticate);
resourcesRouter.use('/resources', authenticate);

/** GET /projects/:id/resources - daftar anggota tim beserta beban dan biayanya. */
resourcesRouter.get(
  '/projects/:id/resources',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const project = await requireOwnedProject(req.params.id, userId);

    const [resources, tasks, assignments] = await Promise.all([
      prisma.resource.findMany({ where: { projectId: project.id } }),
      prisma.task.findMany({ where: { projectId: project.id } }),
      prisma.assignment.findMany({ where: { task: { projectId: project.id } } }),
    ]);

    const calendar = buildCalendar(project, await prisma.holiday.findMany({ where: { projectId: project.id } }));
    const load = computeResourceLoad(
      {
        tasks: tasks.map(toTaskDTO),
        resources: resources.map(toResourceDTO),
        assignments: assignments.map(toAssignmentDTO),
      },
      calendar,
    );

    res.json({ resources: load });
  }),
);

/** POST /projects/:id/resources */
resourcesRouter.post(
  '/projects/:id/resources',
  validateBody(resourceCreateSchema),
  asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const project = await requireOwnedProject(req.params.id, userId);
    const body = req.body as ResourceCreateInput;

    const resource = await prisma.resource.create({
      data: {
        projectId: project.id,
        name: body.name,
        email: body.email,
        role: body.role,
        salary: body.salary,
      },
    });

    res.status(201).json({ resource: toResourceDTO(resource) });
  }),
);

/** PATCH /resources/:id */
resourcesRouter.patch(
  '/resources/:id',
  validateBody(resourceUpdateSchema),
  asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const resource = await requireOwnedResource(req.params.id, userId);
    const body = req.body as ResourceUpdateInput;

    const updated = await prisma.resource.update({
      where: { id: resource.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.email !== undefined ? { email: body.email } : {}),
        ...(body.role !== undefined ? { role: body.role } : {}),
        ...(body.salary !== undefined ? { salary: body.salary } : {}),
      },
    });

    res.json({ resource: toResourceDTO(updated) });
  }),
);

/** DELETE /resources/:id */
resourcesRouter.delete(
  '/resources/:id',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const resource = await requireOwnedResource(req.params.id, userId);
    await prisma.resource.delete({ where: { id: resource.id } });
    res.status(204).send();
  }),
);
