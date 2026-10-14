import { Router } from 'express';
import { dependencyUpdateSchema, type DependencyUpdateInput } from 'shared';
import { prisma } from '../db.js';
import { authenticate, currentUserId } from '../middleware/auth.js';
import { asyncHandler, validationError } from '../middleware/error.js';
import { validateBody } from '../middleware/validate.js';
import { recomputeProject } from '../services/recompute.js';
import { requireOwnedDependency, toDependencyDTO } from '../services/snapshot.js';

export const dependenciesRouter = Router();

dependenciesRouter.use('/dependencies', authenticate);

async function assertBothLeaves(predecessorId: string, successorId: string): Promise<void> {
  const children = await prisma.task.count({
    where: { OR: [{ parentId: predecessorId }, { parentId: successorId }] },
  });
  if (children > 0) {
    throw validationError(
      'Hanya tugas daun yang boleh punya dependensi. Tugas induk dihitung otomatis dari anaknya.',
    );
  }
}

/** PATCH /dependencies/:id */
dependenciesRouter.patch(
  '/dependencies/:id',
  validateBody(dependencyUpdateSchema),
  asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const dependency = await requireOwnedDependency(req.params.id, userId);
    const body = req.body as DependencyUpdateInput;

    await assertBothLeaves(dependency.predecessorId, dependency.successorId);

    const updated = await prisma.dependency.update({
      where: { id: dependency.id },
      data: {
        ...(body.type !== undefined ? { type: body.type } : {}),
        ...(body.lagDays !== undefined ? { lagDays: body.lagDays } : {}),
      },
    });

    const tasks = await recomputeProject(dependency.predecessor.projectId);
    res.json({ tasks, dependency: toDependencyDTO(updated) });
  }),
);

/** DELETE /dependencies/:id */
dependenciesRouter.delete(
  '/dependencies/:id',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const dependency = await requireOwnedDependency(req.params.id, userId);
    const projectId = dependency.predecessor.projectId;

    await prisma.dependency.delete({ where: { id: dependency.id } });
    const tasks = await recomputeProject(projectId);
    res.json({ tasks });
  }),
);
