import { Router } from 'express';
import {
  calendarUpdateSchema,
  holidayCreateSchema,
  serializeWeekendDays,
  type CalendarUpdateInput,
  type HolidayCreateInput,
} from 'shared';
import { prisma } from '../db.js';
import { authenticate, currentUserId } from '../middleware/auth.js';
import { asyncHandler, conflict } from '../middleware/error.js';
import { validateBody } from '../middleware/validate.js';
import { recomputeProject } from '../services/recompute.js';
import {
  requireOwnedHoliday,
  requireOwnedProject,
  toHolidayDTO,
  toProjectDTO,
} from '../services/snapshot.js';

export const calendarRouter = Router();

calendarRouter.use('/projects/:id/calendar', authenticate);
calendarRouter.use('/projects/:id/holidays', authenticate);
calendarRouter.use('/holidays', authenticate);

/** PUT /projects/:id/calendar - mengatur akhir pekan, jadwal dihitung ulang. */
calendarRouter.put(
  '/projects/:id/calendar',
  validateBody(calendarUpdateSchema),
  asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const project = await requireOwnedProject(req.params.id, userId);
    const { weekendDays } = req.body as CalendarUpdateInput;

    const updated = await prisma.project.update({
      where: { id: project.id },
      data: { weekendDays: serializeWeekendDays(weekendDays) },
    });

    const tasks = await recomputeProject(project.id);
    res.json({ tasks, project: toProjectDTO(updated) });
  }),
);

/** POST /projects/:id/holidays - menambah hari libur, jadwal dihitung ulang. */
calendarRouter.post(
  '/projects/:id/holidays',
  validateBody(holidayCreateSchema),
  asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const project = await requireOwnedProject(req.params.id, userId);
    const { date, name } = req.body as HolidayCreateInput;

    const existing = await prisma.holiday.findUnique({
      where: { projectId_date: { projectId: project.id, date } },
    });
    if (existing) {
      throw conflict('DUPLICATE_HOLIDAY', 'Tanggal tersebut sudah terdaftar sebagai hari libur.');
    }

    const holiday = await prisma.holiday.create({
      data: { projectId: project.id, date, name },
    });

    const tasks = await recomputeProject(project.id);
    res.status(201).json({ tasks, holiday: toHolidayDTO(holiday) });
  }),
);

/** DELETE /holidays/:id */
calendarRouter.delete(
  '/holidays/:id',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(res);
    const holiday = await requireOwnedHoliday(req.params.id, userId);

    await prisma.holiday.delete({ where: { id: holiday.id } });
    const tasks = await recomputeProject(holiday.projectId);
    res.json({ tasks });
  }),
);
