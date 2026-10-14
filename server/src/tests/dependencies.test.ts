import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Task } from 'shared';
import {
  app,
  auth,
  createProject,
  createTask,
  registerUser,
  resetDatabase,
  taskByName,
} from './helpers.js';

/** Proyek dengan jadwal sesuai vektor uji 6.11 (mulai Jumat 2026-10-23). */
async function buildVectorProject(token: string) {
  const project = await createProject(token, { startDate: '2026-10-23' });
  const a = await createTask(token, project.id, {
    name: 'A',
    startDate: '2026-10-23',
    durationDays: 3,
  });
  const b = await createTask(token, project.id, {
    name: 'B',
    startDate: '2026-09-01',
    durationDays: 2,
  });
  return { project, a, b };
}

describe('API dependensi', () => {
  let token: string;

  beforeEach(async () => {
    await resetDatabase();
    token = await registerUser('dep@example.com');
  });

  it('FS lag 0 membuat penerus mulai Rabu 2026-10-28', async () => {
    const { project, a, b } = await buildVectorProject(token);

    const response = await request(app)
      .post(`/api/tasks/${b.taskId}/dependencies`)
      .set(auth(token))
      .send({ predecessorId: a.taskId, type: 'FS', lagDays: 0 });

    expect(response.status).toBe(201);
    const tasks = response.body.tasks as Task[];
    expect(taskByName(tasks, 'A').scheduledStart).toBe('2026-10-23');
    expect(taskByName(tasks, 'A').scheduledEnd).toBe('2026-10-27');
    expect(taskByName(tasks, 'B').scheduledStart).toBe('2026-10-28');
    expect(response.body.dependency).toMatchObject({ type: 'FS', lagDays: 0 });
    expect(project.id).toBeTruthy();
  });

  it('SS lag 2 membuat penerus mulai Selasa 2026-10-27', async () => {
    const { a, b } = await buildVectorProject(token);

    const response = await request(app)
      .post(`/api/tasks/${b.taskId}/dependencies`)
      .set(auth(token))
      .send({ predecessorId: a.taskId, type: 'SS', lagDays: 2 });

    expect(response.status).toBe(201);
    expect(taskByName(response.body.tasks as Task[], 'B').scheduledStart).toBe('2026-10-27');
  });

  it('mengubah lag dependensi lewat PATCH dan menjadwalkan ulang', async () => {
    const { project, a, b } = await buildVectorProject(token);

    const created = await request(app)
      .post(`/api/tasks/${b.taskId}/dependencies`)
      .set(auth(token))
      .send({ predecessorId: a.taskId, type: 'FS', lagDays: 0 });

    const response = await request(app)
      .patch(`/api/dependencies/${created.body.dependency.id}`)
      .set(auth(token))
      .send({ lagDays: 3 });

    expect(response.status).toBe(200);
    // A berakhir Selasa 2026-10-27; lag 3 hari kerja -> Senin 2026-11-02.
    expect(taskByName(response.body.tasks as Task[], 'B').scheduledStart).toBe('2026-11-02');
    expect(project.id).toBeTruthy();
  });

  it('menghapus dependensi mengembalikan jadwal penerus', async () => {
    const { a, b } = await buildVectorProject(token);
    const created = await request(app)
      .post(`/api/tasks/${b.taskId}/dependencies`)
      .set(auth(token))
      .send({ predecessorId: a.taskId, type: 'FS', lagDays: 0 });

    const response = await request(app)
      .delete(`/api/dependencies/${created.body.dependency.id}`)
      .set(auth(token));

    expect(response.status).toBe(200);
    // Tanpa dependensi, B kembali ke batas startDate-nya (Selasa 2026-09-01).
    expect(taskByName(response.body.tasks as Task[], 'B').scheduledStart).toBe('2026-09-01');
  });

  it('menolak dependensi ke diri sendiri dengan 422', async () => {
    const { a } = await buildVectorProject(token);

    const response = await request(app)
      .post(`/api/tasks/${a.taskId}/dependencies`)
      .set(auth(token))
      .send({ predecessorId: a.taskId });

    expect(response.status).toBe(422);
    expect(response.body.error.message).toMatch(/dirinya sendiri/i);
  });

  it('menolak pasangan dependensi duplikat dengan 409', async () => {
    const { a, b } = await buildVectorProject(token);
    await request(app)
      .post(`/api/tasks/${b.taskId}/dependencies`)
      .set(auth(token))
      .send({ predecessorId: a.taskId });

    const response = await request(app)
      .post(`/api/tasks/${b.taskId}/dependencies`)
      .set(auth(token))
      .send({ predecessorId: a.taskId });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('DUPLICATE_DEPENDENCY');
  });

  it('menolak dependensi yang membentuk siklus dengan kode CYCLE_DETECTED', async () => {
    const project = await createProject(token);
    const a = await createTask(token, project.id, { name: 'A' });
    const b = await createTask(token, project.id, { name: 'B' });
    const c = await createTask(token, project.id, { name: 'C' });

    await request(app)
      .post(`/api/tasks/${b.taskId}/dependencies`)
      .set(auth(token))
      .send({ predecessorId: a.taskId });
    await request(app)
      .post(`/api/tasks/${c.taskId}/dependencies`)
      .set(auth(token))
      .send({ predecessorId: b.taskId });

    const response = await request(app)
      .post(`/api/tasks/${a.taskId}/dependencies`)
      .set(auth(token))
      .send({ predecessorId: c.taskId });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('CYCLE_DETECTED');
    expect(response.body.error.message).toMatch(/siklus/i);
  });

  it('menolak dependensi pada tugas yang punya anak dengan 422', async () => {
    const project = await createProject(token);
    const parent = await createTask(token, project.id, { name: 'Induk' });
    await createTask(token, project.id, { name: 'Anak', parentId: parent.taskId });
    const other = await createTask(token, project.id, { name: 'Lain' });

    const response = await request(app)
      .post(`/api/tasks/${other.taskId}/dependencies`)
      .set(auth(token))
      .send({ predecessorId: parent.taskId });

    expect(response.status).toBe(422);
    expect(response.body.error.message).toMatch(/tugas daun/i);
  });

  it('menolak lag di luar rentang -365 sampai 365', async () => {
    const { a, b } = await buildVectorProject(token);
    const response = await request(app)
      .post(`/api/tasks/${b.taskId}/dependencies`)
      .set(auth(token))
      .send({ predecessorId: a.taskId, lagDays: 500 });
    expect(response.status).toBe(422);
  });
});
