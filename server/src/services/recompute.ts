/**
 * Menjalankan mesin penjadwalan `shared` untuk sebuah proyek, menyimpan
 * hasilnya, lalu mengembalikan seluruh daftar tugas terbaru (urut sesuai
 * tampilan WBS). Semua mutasi yang mengubah jadwal memakai layanan ini.
 */
import { computeSchedule, flattenTasks, type Task } from 'shared';
import { prisma } from '../db.js';
import { notFound } from '../middleware/error.js';
import { buildCalendar, toDependencyDTO, toTaskDTO } from './snapshot.js';

export async function recomputeProject(projectId: string): Promise<Task[]> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: { holidays: true },
  });
  if (!project) throw notFound('Proyek tidak ditemukan.');

  const [tasks, dependencies] = await Promise.all([
    prisma.task.findMany({ where: { projectId } }),
    prisma.dependency.findMany({ where: { predecessor: { projectId } } }),
  ]);

  const calendar = buildCalendar(project, project.holidays);
  const computed = computeSchedule({
    tasks: tasks.map(toTaskDTO),
    dependencies: dependencies.map(toDependencyDTO),
    calendar,
  });

  const originalById = new Map(tasks.map((task) => [task.id, task]));
  const changed = computed.filter((task) => {
    const original = originalById.get(task.id);
    if (!original) return true;
    return (
      original.scheduledStart !== task.scheduledStart ||
      original.scheduledEnd !== task.scheduledEnd ||
      original.durationDays !== task.durationDays ||
      original.progress !== task.progress
    );
  });

  if (changed.length > 0) {
    await prisma.$transaction(
      changed.map((task) =>
        prisma.task.update({
          where: { id: task.id },
          data: {
            scheduledStart: task.scheduledStart,
            scheduledEnd: task.scheduledEnd,
            durationDays: task.durationDays,
            progress: task.progress,
          },
        }),
      ),
    );
  }

  return flattenTasks(computed);
}
