import { Router } from 'express';
import {
  computeCpm,
  computePert,
  computeProjectCost,
  computeResourceLoad,
  findOverallocations,
  findLeafTasks,
} from 'shared';
import { authenticate, currentUserId } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/error.js';
import { buildSnapshot, requireOwnedProject } from '../services/snapshot.js';

export const analysisRouter = Router();

analysisRouter.use('/projects/:id/analysis', authenticate);

/** GET /projects/:id/analysis */
analysisRouter.get(
  '/projects/:id/analysis',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const project = await requireOwnedProject(req.params.id, userId);
    const snapshot = await buildSnapshot(project.id);

    const { tasks, dependencies, resources, assignments, holidays } = snapshot;
    const calendar = {
      weekendDays: snapshot.project.weekendDays,
      holidays: new Set(holidays.map((holiday) => holiday.date)),
    };

    const input = {
      tasks,
      dependencies,
      calendar,
      projectStartDate: snapshot.project.startDate,
    };

    const cpm = computeCpm(input);
    const { cpm: pertCpmInternal, ...pert } = computePert(input);
    void pertCpmInternal;

    const cost = computeProjectCost({ tasks, assignments, resources });
    const resourceLoad = computeResourceLoad({ tasks, assignments, resources }, calendar);
    const overallocations = findOverallocations({ tasks, assignments, resources }, calendar);

    const criticalTaskCount = cpm.tasks.filter((task) => task.isCritical).length;

    res.json({
      project: snapshot.project,
      summary: {
        startDate: cpm.projectStartDate,
        endDate: cpm.projectEndDate,
        totalWorkingDays: cpm.totalWorkingDays,
        totalCost: cost.totalCost,
        criticalTaskCount,
        criticalPathLength: cpm.criticalPath.length,
        leafTaskCount: findLeafTasks(tasks).length,
        taskCount: tasks.length,
        holidayCount: holidays.length,
      },
      cpm,
      pert,
      cost,
      resourceLoad,
      overallocations,
    });
  }),
);
