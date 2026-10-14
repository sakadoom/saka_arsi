import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Task } from 'shared';
import {
  app,
  auth,
  createProject,
  createResource,
  createTask,
  registerUser,
  resetDatabase,
} from './helpers.js';

describe('API resource dan assignment', () => {
  let token: string;
  let projectId: string;

  beforeEach(async () => {
    await resetDatabase();
    token = await registerUser('tim@example.com');
    const project = await createProject(token);
    projectId = project.id;
  });

  it('menambah anggota tim dengan nama, email, peran, dan gaji', async () => {
    const resource = await createResource(token, projectId, {
      name: 'Andi Pratama',
      email: 'andi@example.com',
      role: 'Project Manager',
      salary: 15_000_000,
    });

    expect(resource).toMatchObject({
      name: 'Andi Pratama',
      email: 'andi@example.com',
      role: 'Project Manager',
      salary: 15_000_000,
    });
  });

  it('menolak gaji negatif', async () => {
    const response = await request(app)
      .post(`/api/projects/${projectId}/resources`)
      .set(auth(token))
      .send({ name: 'X', email: 'x@example.com', role: 'Dev', salary: -5 });
    expect(response.status).toBe(422);
  });

  it('mengubah dan menghapus anggota tim', async () => {
    const resource = await createResource(token, projectId, { name: 'Budi' });

    const updated = await request(app)
      .patch(`/api/resources/${resource.id}`)
      .set(auth(token))
      .send({ role: 'Tech Lead', salary: 18_000_000 });
    expect(updated.status).toBe(200);
    expect(updated.body.resource).toMatchObject({ role: 'Tech Lead', salary: 18_000_000 });

    const removed = await request(app).delete(`/api/resources/${resource.id}`).set(auth(token));
    expect(removed.status).toBe(204);

    const list = await request(app).get(`/api/projects/${projectId}/resources`).set(auth(token));
    expect(list.body.resources).toHaveLength(0);
  });

  it('mengalokasikan anggota ke tugas daun', async () => {
    const resource = await createResource(token, projectId, { salary: 12_000_000 });
    const task = await createTask(token, projectId, { name: 'Backend', durationDays: 10 });

    const response = await request(app)
      .post(`/api/tasks/${task.taskId}/assignments`)
      .set(auth(token))
      .send({ resourceId: resource.id, allocationPercent: 50 });

    expect(response.status).toBe(201);
    expect(response.body.assignment).toMatchObject({
      taskId: task.taskId,
      resourceId: resource.id,
      allocationPercent: 50,
    });
  });

  it('menolak alokasi pada tugas induk dengan 422', async () => {
    const resource = await createResource(token, projectId);
    const parent = await createTask(token, projectId, { name: 'Induk' });
    await createTask(token, projectId, { name: 'Anak', parentId: parent.taskId });

    const response = await request(app)
      .post(`/api/tasks/${parent.taskId}/assignments`)
      .set(auth(token))
      .send({ resourceId: resource.id });

    expect(response.status).toBe(422);
    expect(response.body.error.message).toMatch(/tugas daun/i);
  });

  it('menolak alokasi duplikat untuk anggota yang sama dengan 409', async () => {
    const resource = await createResource(token, projectId);
    const task = await createTask(token, projectId, { name: 'Backend' });
    await request(app)
      .post(`/api/tasks/${task.taskId}/assignments`)
      .set(auth(token))
      .send({ resourceId: resource.id });

    const response = await request(app)
      .post(`/api/tasks/${task.taskId}/assignments`)
      .set(auth(token))
      .send({ resourceId: resource.id });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('DUPLICATE_ASSIGNMENT');
  });

  it('menghitung total biaya per anggota pada daftar tim', async () => {
    const resource = await createResource(token, projectId, { name: 'Budi', salary: 12_000_000 });
    const task = await createTask(token, projectId, { name: 'Backend', durationDays: 11 });
    await request(app)
      .post(`/api/tasks/${task.taskId}/assignments`)
      .set(auth(token))
      .send({ resourceId: resource.id, allocationPercent: 100 });

    const response = await request(app)
      .get(`/api/projects/${projectId}/resources`)
      .set(auth(token));

    expect(response.status).toBe(200);
    const row = response.body.resources[0];
    expect(row.name).toBe('Budi');
    expect(row.assignments).toHaveLength(1);
    expect(row.assignments[0].taskName).toBe('Backend');
    expect(row.totalCost).toBe(Math.round((12_000_000 / 22) * 11));
    expect(row.peakAllocationPercent).toBe(100);
    expect(row.overallocatedDays).toBe(0);
  });

  it('mendeteksi over-alokasi pada tugas yang tumpang tindih', async () => {
    const resource = await createResource(token, projectId, { name: 'Andi' });
    const taskA = await createTask(token, projectId, {
      name: 'Tugas A',
      startDate: '2026-10-19',
      durationDays: 5,
    });
    const taskB = await createTask(token, projectId, {
      name: 'Tugas B',
      startDate: '2026-10-21',
      durationDays: 3,
    });

    for (const taskId of [taskA.taskId, taskB.taskId]) {
      await request(app)
        .post(`/api/tasks/${taskId}/assignments`)
        .set(auth(token))
        .send({ resourceId: resource.id, allocationPercent: 60 });
    }

    const list = await request(app).get(`/api/projects/${projectId}/resources`).set(auth(token));
    const row = list.body.resources[0];
    expect(row.peakAllocationPercent).toBe(120);
    expect(row.overallocatedDays).toBe(3);

    const analysis = await request(app)
      .get(`/api/projects/${projectId}/analysis`)
      .set(auth(token));

    expect(analysis.status).toBe(200);
    expect(analysis.body.overallocations).toHaveLength(3);
    expect(analysis.body.overallocations[0]).toMatchObject({
      resourceName: 'Andi',
      date: '2026-10-21',
      totalPercent: 120,
    });
  });

  it('mengubah persen alokasi dan menghapus assignment', async () => {
    const resource = await createResource(token, projectId);
    const task = await createTask(token, projectId, { name: 'Tugas' });
    const created = await request(app)
      .post(`/api/tasks/${task.taskId}/assignments`)
      .set(auth(token))
      .send({ resourceId: resource.id, allocationPercent: 100 });

    const updated = await request(app)
      .patch(`/api/assignments/${created.body.assignment.id}`)
      .set(auth(token))
      .send({ allocationPercent: 40 });
    expect(updated.status).toBe(200);
    expect(updated.body.assignment.allocationPercent).toBe(40);

    const removed = await request(app)
      .delete(`/api/assignments/${created.body.assignment.id}`)
      .set(auth(token));
    expect(removed.status).toBe(204);
  });

  it('menghapus anggota menghapus alokasinya', async () => {
    const resource = await createResource(token, projectId);
    const task = await createTask(token, projectId, { name: 'Tugas' });
    await request(app)
      .post(`/api/tasks/${task.taskId}/assignments`)
      .set(auth(token))
      .send({ resourceId: resource.id });

    await request(app).delete(`/api/resources/${resource.id}`).set(auth(token));

    const snapshot = await request(app).get(`/api/projects/${projectId}`).set(auth(token));
    expect(snapshot.body.assignments).toHaveLength(0);
    expect((snapshot.body.tasks as Task[]).map((item) => item.name)).toEqual(['Tugas']);
  });
});
