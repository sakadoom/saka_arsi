import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, auth, createProject, createResource, createTask, registerUser, resetDatabase } from './helpers.js';

describe('Kepemilikan data antar pengguna', () => {
  let tokenA: string;
  let tokenB: string;
  let projectId: string;
  let taskId: string;
  let resourceId: string;

  beforeEach(async () => {
    await resetDatabase();
    tokenA = await registerUser('pemilik@example.com', 'Pemilik');
    tokenB = await registerUser('penyusup@example.com', 'Penyusup');

    const project = await createProject(tokenA, { name: 'Proyek Rahasia' });
    projectId = project.id;
    const task = await createTask(tokenA, projectId, { name: 'Tugas Rahasia' });
    taskId = task.taskId;
    const resource = await createResource(tokenA, projectId, { name: 'Anggota Rahasia' });
    resourceId = resource.id;
  });

  it('pengguna B tidak melihat proyek pengguna A pada daftarnya', async () => {
    const response = await request(app).get('/api/projects').set(auth(tokenB));
    expect(response.status).toBe(200);
    expect(response.body.projects).toHaveLength(0);

    const own = await request(app).get('/api/projects').set(auth(tokenA));
    expect(own.body.projects).toHaveLength(1);
  });

  it('pengguna B mendapat 404 saat membuka detail proyek pengguna A', async () => {
    const response = await request(app).get(`/api/projects/${projectId}`).set(auth(tokenB));
    expect(response.status).toBe(404);
  });

  it('pengguna B tidak bisa mengubah atau menghapus proyek pengguna A', async () => {
    const patched = await request(app)
      .patch(`/api/projects/${projectId}`)
      .set(auth(tokenB))
      .send({ name: 'Dibajak' });
    expect(patched.status).toBe(404);

    const removed = await request(app).delete(`/api/projects/${projectId}`).set(auth(tokenB));
    expect(removed.status).toBe(404);

    const stillThere = await request(app).get(`/api/projects/${projectId}`).set(auth(tokenA));
    expect(stillThere.status).toBe(200);
    expect(stillThere.body.project.name).toBe('Proyek Rahasia');
  });

  it('pengguna B tidak bisa membuat atau mengubah tugas di proyek pengguna A', async () => {
    const created = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set(auth(tokenB))
      .send({ name: 'Penyusup', startDate: '2026-10-19' });
    expect(created.status).toBe(404);

    const patched = await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set(auth(tokenB))
      .send({ name: 'Diubah' });
    expect(patched.status).toBe(404);

    const removed = await request(app).delete(`/api/tasks/${taskId}`).set(auth(tokenB));
    expect(removed.status).toBe(404);
  });

  it('pengguna B tidak bisa mengubah kalender proyek pengguna A', async () => {
    const response = await request(app)
      .put(`/api/projects/${projectId}/calendar`)
      .set(auth(tokenB))
      .send({ weekendDays: [5, 6] });
    expect(response.status).toBe(404);
  });

  it('pengguna B tidak bisa mengakses resource dan analisis proyek pengguna A', async () => {
    const resources = await request(app)
      .get(`/api/projects/${projectId}/resources`)
      .set(auth(tokenB));
    expect(resources.status).toBe(404);

    const patchResource = await request(app)
      .patch(`/api/resources/${resourceId}`)
      .set(auth(tokenB))
      .send({ salary: 1 });
    expect(patchResource.status).toBe(404);

    const analysis = await request(app).get(`/api/projects/${projectId}/analysis`).set(auth(tokenB));
    expect(analysis.status).toBe(404);
  });

  it('menolak permintaan tanpa token pada rute terlindungi', async () => {
    const response = await request(app).get('/api/projects');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');

    const tasks = await request(app).patch(`/api/tasks/${taskId}`).send({ name: 'X' });
    expect(tasks.status).toBe(401);
  });
});
