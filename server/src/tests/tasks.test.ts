import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Task } from 'shared';
import {
  app,
  auth,
  createProject,
  createTask,
  getSnapshot,
  registerUser,
  resetDatabase,
  taskByName,
} from './helpers.js';

describe('API tugas', () => {
  let token: string;
  let projectId: string;

  beforeEach(async () => {
    await resetDatabase();
    token = await registerUser('tugas@example.com');
    const project = await createProject(token);
    projectId = project.id;
  });

  it('menambah tugas dan menghitung jadwal dalam hari kerja', async () => {
    const { tasks, taskId } = await createTask(token, projectId, {
      name: 'Analisis kebutuhan',
      startDate: '2026-10-23',
      durationDays: 3,
    });

    expect(taskId).toBeTruthy();
    const task = taskByName(tasks, 'Analisis kebutuhan');
    expect(task.scheduledStart).toBe('2026-10-23');
    expect(task.scheduledEnd).toBe('2026-10-27');
  });

  it('menyimpan durasi, tanggal mulai, prioritas, dan warna', async () => {
    await createTask(token, projectId, {
      name: 'Desain',
      durationDays: 5,
      startDate: '2026-10-20',
      priority: 'HIGH',
      color: '#ff8800',
      progress: 25,
    });

    const snapshot = await getSnapshot(token, projectId);
    expect(taskByName(snapshot.tasks, 'Desain')).toMatchObject({
      durationDays: 5,
      startDate: '2026-10-20',
      priority: 'HIGH',
      color: '#ff8800',
      progress: 25,
    });
  });

  it('mengubah tugas dan menghitung ulang jadwal penerusnya', async () => {
    const a = await createTask(token, projectId, { name: 'A', durationDays: 3 });
    const b = await createTask(token, projectId, {
      name: 'B',
      durationDays: 1,
      startDate: '2026-09-01',
    });
    await request(app)
      .post(`/api/tasks/${b.taskId}/dependencies`)
      .set(auth(token))
      .send({ predecessorId: a.taskId });

    const response = await request(app)
      .patch(`/api/tasks/${a.taskId}`)
      .set(auth(token))
      .send({ durationDays: 5 });

    expect(response.status).toBe(200);
    const tasks = response.body.tasks as Task[];
    expect(taskByName(tasks, 'A').scheduledEnd).toBe('2026-10-23');
    expect(taskByName(tasks, 'B').scheduledStart).toBe('2026-10-26');
  });

  it('menolak pembaruan dengan warna tidak valid', async () => {
    const created = await createTask(token, projectId, { name: 'Warna' });
    const response = await request(app)
      .patch(`/api/tasks/${created.taskId}`)
      .set(auth(token))
      .send({ color: 'merah' });
    expect(response.status).toBe(422);
  });

  it('menghapus tugas', async () => {
    const created = await createTask(token, projectId, { name: 'Hapus saya' });
    const response = await request(app).delete(`/api/tasks/${created.taskId}`).set(auth(token));

    expect(response.status).toBe(200);
    expect((response.body.tasks as Task[]).some((task) => task.name === 'Hapus saya')).toBe(false);
  });

  it('menghapus tugas induk beserta anak, dependensi, dan assignment', async () => {
    const parent = await createTask(token, projectId, { name: 'Induk' });
    const child = await createTask(token, projectId, {
      name: 'Anak',
      parentId: parent.taskId,
      durationDays: 2,
    });
    const other = await createTask(token, projectId, { name: 'Lain', durationDays: 2 });
    await request(app)
      .post(`/api/tasks/${other.taskId}/dependencies`)
      .set(auth(token))
      .send({ predecessorId: child.taskId });

    const response = await request(app).delete(`/api/tasks/${parent.taskId}`).set(auth(token));
    expect(response.status).toBe(200);

    const snapshot = await getSnapshot(token, projectId);
    expect(snapshot.tasks.map((task: Task) => task.name)).toEqual(['Lain']);
    expect(snapshot.dependencies).toHaveLength(0);
  });

  describe('tugas induk dan anak', () => {
    it('menghitung rentang, durasi, dan progres induk secara otomatis', async () => {
      const parent = await createTask(token, projectId, { name: 'Induk' });
      await createTask(token, projectId, {
        name: 'Anak A',
        parentId: parent.taskId,
        startDate: '2026-10-23',
        durationDays: 3,
        progress: 100,
      });
      const snapshot = await getSnapshot(token, projectId);
      const parentTaskId = parent.taskId;
      await request(app)
        .post(`/api/projects/${projectId}/tasks`)
        .set(auth(token))
        .send({
          name: 'Anak B',
          parentId: parentTaskId,
          startDate: '2026-10-27',
          durationDays: 2,
          progress: 50,
        });

      const after = await getSnapshot(token, projectId);
      expect(taskByName(after.tasks, 'Induk')).toMatchObject({
        scheduledStart: '2026-10-23',
        scheduledEnd: '2026-10-28',
        durationDays: 4,
        progress: 80,
      });
      expect(snapshot.tasks).toBeDefined();
    });

    it('menolak mengubah kolom otomatis pada tugas induk', async () => {
      const parent = await createTask(token, projectId, { name: 'Induk' });
      await createTask(token, projectId, { name: 'Anak', parentId: parent.taskId, durationDays: 2 });

      const response = await request(app)
        .patch(`/api/tasks/${parent.taskId}`)
        .set(auth(token))
        .send({ durationDays: 9 });

      expect(response.status).toBe(422);
      expect(response.body.error.message).toMatch(/tugas induk hanya boleh diubah/i);
    });

    it('mengizinkan mengubah nama, deskripsi, warna, dan prioritas tugas induk', async () => {
      const parent = await createTask(token, projectId, { name: 'Induk' });
      await createTask(token, projectId, { name: 'Anak', parentId: parent.taskId, durationDays: 2 });

      const response = await request(app)
        .patch(`/api/tasks/${parent.taskId}`)
        .set(auth(token))
        .send({ name: 'Induk Baru', color: '#123456', priority: 'LOW' });

      expect(response.status).toBe(200);
      expect(taskByName(response.body.tasks as Task[], 'Induk Baru')).toMatchObject({
        color: '#123456',
        priority: 'LOW',
      });
    });

    it('menolak memberi anak pada tugas yang sudah punya dependensi dengan 409', async () => {
      const a = await createTask(token, projectId, { name: 'A' });
      const b = await createTask(token, projectId, { name: 'B' });
      await request(app)
        .post(`/api/tasks/${b.taskId}/dependencies`)
        .set(auth(token))
        .send({ predecessorId: a.taskId });

      const response = await request(app)
        .post(`/api/projects/${projectId}/tasks`)
        .set(auth(token))
        .send({ name: 'Anak', parentId: a.taskId, startDate: '2026-10-19' });

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('TASK_HAS_RELATIONS');
      expect(response.body.error.message).toMatch(/dependensi atau assignment/i);
    });

    it('membatasi kedalaman maksimal 3 level', async () => {
      const level1 = await createTask(token, projectId, { name: 'Level 1' });
      const level2 = await createTask(token, projectId, {
        name: 'Level 2',
        parentId: level1.taskId,
      });
      const level3 = await createTask(token, projectId, {
        name: 'Level 3',
        parentId: level2.taskId,
      });

      const response = await request(app)
        .post(`/api/projects/${projectId}/tasks`)
        .set(auth(token))
        .send({ name: 'Level 4', parentId: level3.taskId, startDate: '2026-10-19' });

      expect(response.status).toBe(422);
      expect(response.body.error.message).toMatch(/maksimal 3 level/i);
    });
  });

  describe('POST /tasks/:id/move', () => {
    it('memindahkan tugas ke bawah induk lain dan mengatur ulang posisi', async () => {
      const root1 = await createTask(token, projectId, { name: 'Root 1' });
      const root2 = await createTask(token, projectId, { name: 'Root 2' });
      await createTask(token, projectId, { name: 'Anak', parentId: root1.taskId });

      const response = await request(app)
        .post(`/api/tasks/${root2.taskId}/move`)
        .set(auth(token))
        .send({ parentId: root1.taskId, position: 0 });

      expect(response.status).toBe(200);
      expect((response.body.tasks as Task[]).map((task) => task.name)).toEqual([
        'Root 1',
        'Root 2',
        'Anak',
      ]);
    });

    it('menolak memindahkan tugas ke bawah keturunannya sendiri', async () => {
      const root = await createTask(token, projectId, { name: 'Root' });
      const child = await createTask(token, projectId, { name: 'Anak', parentId: root.taskId });

      const response = await request(app)
        .post(`/api/tasks/${root.taskId}/move`)
        .set(auth(token))
        .send({ parentId: child.taskId, position: 0 });

      expect(response.status).toBe(422);
      expect(response.body.error.message).toMatch(/keturunannya sendiri/i);
    });
  });

  it('mengembalikan 404 untuk proyek yang tidak ada', async () => {
    const response = await request(app)
      .post('/api/projects/tidak-ada/tasks')
      .set(auth(token))
      .send({ name: 'X', startDate: '2026-10-19' });
    expect(response.status).toBe(404);
  });
});
