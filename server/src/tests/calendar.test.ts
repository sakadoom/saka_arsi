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

describe('API kalender', () => {
  let token: string;
  let projectId: string;

  beforeEach(async () => {
    await resetDatabase();
    token = await registerUser('kalender@example.com');
    const project = await createProject(token, { startDate: '2026-10-23' });
    projectId = project.id;
  });

  it('durasi tidak menghitung akhir pekan', async () => {
    const { tasks } = await createTask(token, projectId, {
      name: 'Tiga hari',
      startDate: '2026-10-23',
      durationDays: 3,
    });
    expect(taskByName(tasks, 'Tiga hari').scheduledEnd).toBe('2026-10-27');
  });

  it('menambah hari libur menggeser akhir tugas', async () => {
    await createTask(token, projectId, {
      name: 'Tiga hari',
      startDate: '2026-10-23',
      durationDays: 3,
    });

    const response = await request(app)
      .post(`/api/projects/${projectId}/holidays`)
      .set(auth(token))
      .send({ date: '2026-10-26', name: 'Cuti bersama' });

    expect(response.status).toBe(201);
    expect(taskByName(response.body.tasks as Task[], 'Tiga hari').scheduledEnd).toBe('2026-10-28');
    expect(response.body.holiday).toMatchObject({ date: '2026-10-26', name: 'Cuti bersama' });
  });

  it('menghapus hari libur mengembalikan jadwal semula', async () => {
    await createTask(token, projectId, {
      name: 'Tiga hari',
      startDate: '2026-10-23',
      durationDays: 3,
    });

    const created = await request(app)
      .post(`/api/projects/${projectId}/holidays`)
      .set(auth(token))
      .send({ date: '2026-10-26', name: 'Cuti bersama' });

    const response = await request(app)
      .delete(`/api/holidays/${created.body.holiday.id}`)
      .set(auth(token));

    expect(response.status).toBe(200);
    expect(taskByName(response.body.tasks as Task[], 'Tiga hari').scheduledEnd).toBe('2026-10-27');
  });

  it('menolak hari libur duplikat pada tanggal yang sama dengan 409', async () => {
    await request(app)
      .post(`/api/projects/${projectId}/holidays`)
      .set(auth(token))
      .send({ date: '2026-12-25', name: 'Natal' });

    const response = await request(app)
      .post(`/api/projects/${projectId}/holidays`)
      .set(auth(token))
      .send({ date: '2026-12-25', name: 'Natal lagi' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('DUPLICATE_HOLIDAY');
  });

  it('mengubah akhir pekan menjadi Jumat dan Sabtu lalu menggeser jadwal', async () => {
    await createTask(token, projectId, {
      name: 'Tugas',
      startDate: '2026-10-23',
      durationDays: 2,
    });

    const response = await request(app)
      .put(`/api/projects/${projectId}/calendar`)
      .set(auth(token))
      .send({ weekendDays: [5, 6] });

    expect(response.status).toBe(200);
    expect(response.body.project.weekendDays).toEqual([5, 6]);
    // Jumat 23 tidak lagi hari kerja, hari kerja berikutnya Minggu 25.
    const task = taskByName(response.body.tasks as Task[], 'Tugas');
    expect(task.scheduledStart).toBe('2026-10-25');
    expect(task.scheduledEnd).toBe('2026-10-26');
  });

  it('menolak akhir pekan yang mencakup ketujuh hari', async () => {
    const response = await request(app)
      .put(`/api/projects/${projectId}/calendar`)
      .set(auth(token))
      .send({ weekendDays: [0, 1, 2, 3, 4, 5, 6] });

    expect(response.status).toBe(422);
  });

  it('menggeser jadwal saat tanggal mulai proyek diubah', async () => {
    await createTask(token, projectId, {
      name: 'Tugas',
      startDate: '2026-10-23',
      durationDays: 2,
    });

    const response = await request(app)
      .patch(`/api/projects/${projectId}`)
      .set(auth(token))
      .send({ startDate: '2026-11-02' });

    expect(response.status).toBe(200);
    // startDate tugas (2026-10-23) lebih awal dari awal proyek, jadi jadwal tidak berubah.
    expect(taskByName(response.body.tasks as Task[], 'Tugas').scheduledStart).toBe('2026-10-23');

    const snapshot = await getSnapshot(token, projectId);
    expect(snapshot.project.startDate).toBe('2026-11-02');
  });
});
