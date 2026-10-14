import { Router } from 'express';
import {
  assignmentCreateSchema,
  assignmentUpdateSchema,
  type AssignmentCreateInput,
  type AssignmentUpdateInput,
} from 'shared';
import { prisma } from '../db.js';
import { authenticate, currentUserId } from '../middleware/auth.js';
import { asyncHandler, conflict, notFound, validationError } from '../middleware/error.js';
import { validateBody } from '../middleware/validate.js';
import { requireOwnedAssignment, requireOwnedTask, toAssignmentDTO } from '../services/snapshot.js';

export const assignmentsRouter = Router();

assignmentsRouter.use('/tasks', authenticate);
assignmentsRouter.use('/assignments', authenticate);

/** POST /tasks/:id/assignments */
assignmentsRouter.post(
  '/tasks/:id/assignments',
  validateBody(assignmentCreateSchema),
  asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const task = await requireOwnedTask(req.params.id, userId);
    const { resourceId, allocationPercent } = req.body as AssignmentCreateInput;

    const children = await prisma.task.count({ where: { parentId: task.id } });
    if (children > 0) {
      throw validationError(
        'Hanya tugas daun yang boleh punya assignment. Tugas induk dihitung otomatis dari anaknya.',
      );
    }

    const resource = await prisma.resource.findFirst({
      where: { id: resourceId, projectId: task.projectId },
    });
    if (!resource) throw notFound('Anggota tim tidak ditemukan pada proyek ini.');

    const duplicate = await prisma.assignment.findUnique({
      where: { taskId_resourceId: { taskId: task.id, resourceId } },
    });
    if (duplicate) {
      throw conflict('DUPLICATE_ASSIGNMENT', 'Anggota tersebut sudah dialokasikan ke tugas ini.');
    }

    const created = await prisma.assignment.create({
      data: { taskId: task.id, resourceId, allocationPercent },
    });

    res.status(201).json({ assignment: toAssignmentDTO(created) });
  }),
);

/** PATCH /assignments/:id */
assignmentsRouter.patch(
  '/assignments/:id',
  validateBody(assignmentUpdateSchema),
  asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const assignment = await requireOwnedAssignment(req.params.id, userId);
    const { allocationPercent } = req.body as AssignmentUpdateInput;

    const updated = await prisma.assignment.update({
      where: { id: assignment.id },
      data: { allocationPercent },
    });

    res.json({ assignment: toAssignmentDTO(updated) });
  }),
);

/** DELETE /assignments/:id */
assignmentsRouter.delete(
  '/assignments/:id',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const assignment = await requireOwnedAssignment(req.params.id, userId);
    await prisma.assignment.delete({ where: { id: assignment.id } });
    res.status(204).send();
  }),
);
