import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, auth, createProject, createResource, createTask, registerUser, resetDatabase } from './helpers.js';

async function addDependency(
  token: string,
  successorId: string,
  predecessorId: string,
  type: 'FS' | 'SS' = 'FS',
  lagDays = 0,
): Promise<void> {
  const response = await request(app)
    .post(`/api/tasks/${successorId}/dependencies`)
    .set(auth(token))
    .send({ predecessorId, type, lagDays });
  if (response.status !== 201) {
    throw new Error(`penambahan dependensi gagal (${response.status})`);
  }
}

/** Jaringan vektor uji 6.11: A(3) -> B(2), A -> C(5), B & C -> D(1). */
async function buildVectorNetwork(token: string) {
  const project = await createProject(token, { startDate: '2026-10-19' });
  const a = await createTask(token, project.id, { name: 'A', durationDays: 3 });
  const b = await createTask(token, project.id, {
    name: 'B',
    durationDays: 2,
    optimisticDays: 1,
    pessimisticDays: 5,
  });
  const c = await createTask(token, project.id, { name: 'C', durationDays: 5 });
  const d = await createTask(token, project.id, { name: 'D', durationDays: 1 });

  await addDependency(token, b.taskId, a.taskId);
  await addDependency(token, c.taskId, a.taskId);
  await addDependency(token, d.taskId, b.taskId);
  await addDependency(token, d.taskId, c.taskId);

  return { project, a, b, c, d };
}

describe('API analisis', () => {
  let token: string;

  beforeEach(async () => {
    await resetDatabase();
    token = await registerUser('analisis@example.com');
  });

  it('menghitung CPM sesuai vektor uji 6.11', async () => {
    const { project, a, b, c, d } = await buildVectorNetwork(token);

    const response = await request(app)
      .get(`/api/projects/${project.id}/analysis`)
      .set(auth(token));

    expect(response.status).toBe(200);
    const { cpm, summary } = response.body;

    interface CpmRow {
      id: string;
      es: number;
      ef: number;
      ls: number;
      lf: number;
      totalFloat: number;
      isCritical: boolean;
    }

    const cpmRows = cpm.tasks as CpmRow[];
    const byId = new Map(cpmRows.map((task) => [task.id, task] as const));

    expect(byId.get(a.taskId)).toMatchObject({ es: 0, ef: 2, ls: 0, lf: 2, totalFloat: 0, isCritical: true });
    expect(byId.get(b.taskId)).toMatchObject({ es: 3, ef: 4, totalFloat: 3, isCritical: false });
    expect(byId.get(c.taskId)).toMatchObject({ es: 3, ef: 7, totalFloat: 0, isCritical: true });
    expect(byId.get(d.taskId)).toMatchObject({ es: 8, ef: 8, totalFloat: 0, isCritical: true });

    expect(cpm.projectEnd).toBe(8);
    expect(cpm.projectStartDate).toBe('2026-10-19');
    expect(cpm.projectEndDate).toBe('2026-10-29');

    const nameOf = new Map([
      [a.taskId, 'A'],
      [b.taskId, 'B'],
      [c.taskId, 'C'],
      [d.taskId, 'D'],
    ]);
    expect((cpm.criticalPath as string[]).map((id: string) => nameOf.get(id))).toEqual(['A', 'C', 'D']);

    expect(summary).toMatchObject({
      startDate: '2026-10-19',
      endDate: '2026-10-29',
      totalWorkingDays: 9,
      criticalTaskCount: 3,
      leafTaskCount: 4,
      taskCount: 4,
    });
  });

  it('menyusun data PERT dengan kolom dan node kritis', async () => {
    const { project, a, b, c, d } = await buildVectorNetwork(token);
    const response = await request(app).get(`/api/projects/${project.id}/analysis`).set(auth(token));
    const { pert } = response.body;

    expect(pert.nodes).toHaveLength(4);
    expect(pert.columnCount).toBe(3);
    expect(pert.edges).toHaveLength(4);

    const node = (id: string) => pert.nodes.find((item: { id: string }) => item.id === id);
    expect(node(a.taskId)).toMatchObject({ column: 0, isCritical: true, es: 0, ef: 2 });
    expect(node(b.taskId)).toMatchObject({ column: 1, isCritical: false, slack: 3 });
    expect(node(c.taskId)).toMatchObject({ column: 1, isCritical: true });
    expect(node(d.taskId)).toMatchObject({ column: 2, isCritical: true });

    // B punya estimasi tiga titik (optimistis 1, pesimistis 5, m = 2).
    expect(node(b.taskId).expectedTime).toBeCloseTo(14 / 6, 2);
    expect(node(b.taskId).variance).toBeCloseTo(((5 - 1) / 6) ** 2, 2);

    const criticalEdges = pert.edges.filter((edge: { isCritical: boolean }) => edge.isCritical);
    expect(criticalEdges).toHaveLength(2);
  });

  it('menghitung total biaya proyek dari tugas daun', async () => {
    const { project, a, c } = await buildVectorNetwork(token);
    const resource = await createResource(token, project.id, { name: 'Budi', salary: 12_000_000 });

    await request(app)
      .post(`/api/tasks/${a.taskId}/assignments`)
      .set(auth(token))
      .send({ resourceId: resource.id, allocationPercent: 100 });
    await request(app)
      .post(`/api/tasks/${c.taskId}/assignments`)
      .set(auth(token))
      .send({ resourceId: resource.id, allocationPercent: 50 });

    const response = await request(app).get(`/api/projects/${project.id}/analysis`).set(auth(token));
    const expected = Math.round((12_000_000 / 22) * 3) + Math.round((12_000_000 / 22) * 5 * 0.5);

    expect(response.body.cost.totalCost).toBe(expected);
    expect(response.body.summary.totalCost).toBe(expected);
    expect(response.body.cost.tasks).toHaveLength(2);
    expect(response.body.resourceLoad[0]).toMatchObject({ name: 'Budi', totalCost: expected });
  });

  it('mengembalikan hasil kosong yang aman untuk proyek tanpa tugas', async () => {
    const project = await createProject(token);
    const response = await request(app).get(`/api/projects/${project.id}/analysis`).set(auth(token));

    expect(response.status).toBe(200);
    expect(response.body.cpm.tasks).toEqual([]);
    expect(response.body.cpm.criticalPath).toEqual([]);
    expect(response.body.summary.totalCost).toBe(0);
    expect(response.body.pert.nodes).toEqual([]);
  });

  it('memperhitungkan hari libur pada ordinal CPM', async () => {
    const project = await createProject(token, { startDate: '2026-10-19' });
    const task = await createTask(token, project.id, {
      name: 'Tugas',
      startDate: '2026-10-19',
      durationDays: 3,
    });

    await request(app)
      .post(`/api/projects/${project.id}/holidays`)
      .set(auth(token))
      .send({ date: '2026-10-21', name: 'Libur tengah minggu' });

    const response = await request(app).get(`/api/projects/${project.id}/analysis`).set(auth(token));
    const row = response.body.cpm.tasks.find((item: { id: string }) => item.id === task.taskId);
    // Senin 19 dan Selasa 20 kerja, Rabu 21 libur, Kamis 22 kerja -> es 0, ef 2.
    expect(row).toMatchObject({ es: 0, ef: 2, durationDays: 3 });
    expect(response.body.summary.totalWorkingDays).toBe(3);
  });
});
