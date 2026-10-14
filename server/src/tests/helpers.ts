import request from 'supertest';
import type { Express } from 'express';
import type { Project, Task } from 'shared';
import { createApp } from '../app.js';
import { prisma } from '../db.js';

export const app: Express = createApp();

export const DEFAULT_PASSWORD = 'Demo12345';
export const PROJECT_START = '2026-10-19';

export async function resetDatabase(): Promise<void> {
  await prisma.assignment.deleteMany();
  await prisma.dependency.deleteMany();
  await prisma.task.deleteMany();
  await prisma.holiday.deleteMany();
  await prisma.resource.deleteMany();
  await prisma.project.deleteMany();
  await prisma.user.deleteMany();
}

export function auth(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

export async function registerUser(
  email: string,
  name = 'Pengguna Uji',
  password = DEFAULT_PASSWORD,
): Promise<string> {
  const response = await request(app).post('/api/auth/register').send({ name, email, password });
  if (response.status !== 201) {
    throw new Error(`registrasi gagal (${response.status}): ${JSON.stringify(response.body)}`);
  }
  return response.body.token as string;
}

export async function createProject(
  token: string,
  overrides: Partial<{ name: string; startDate: string; weekendDays: number[] }> = {},
): Promise<Project> {
  const response = await request(app)
    .post('/api/projects')
    .set(auth(token))
    .send({ name: 'Proyek Uji', startDate: PROJECT_START, ...overrides });

  if (response.status !== 201) {
    throw new Error(`pembuatan proyek gagal (${response.status}): ${JSON.stringify(response.body)}`);
  }
  return response.body.project as Project;
}

export interface TaskOverrides {
  name?: string;
  parentId?: string | null;
  durationDays?: number;
  startDate?: string;
  priority?: string;
  color?: string;
  progress?: number;
  optimisticDays?: number | null;
  pessimisticDays?: number | null;
}

export async function createTask(
  token: string,
  projectId: string,
  overrides: TaskOverrides = {},
): Promise<{ tasks: Task[]; taskId: string }> {
  const response = await request(app)
    .post(`/api/projects/${projectId}/tasks`)
    .set(auth(token))
    .send({
      name: 'Tugas',
      startDate: PROJECT_START,
      durationDays: 1,
      ...overrides,
    });

  if (response.status !== 201) {
    throw new Error(`pembuatan tugas gagal (${response.status}): ${JSON.stringify(response.body)}`);
  }
  return { tasks: response.body.tasks as Task[], taskId: response.body.taskId as string };
}

export async function getSnapshot(token: string, projectId: string) {
  const response = await request(app).get(`/api/projects/${projectId}`).set(auth(token));
  if (response.status !== 200) {
    throw new Error(`pengambilan snapshot gagal (${response.status})`);
  }
  return response.body;
}

export function taskByName(tasks: Task[], name: string): Task {
  const found = tasks.find((task) => task.name === name);
  if (!found) {
    throw new Error(`Tugas bernama "${name}" tidak ditemukan. Ada: ${tasks.map((t) => t.name).join(', ')}`);
  }
  return found;
}

export function taskIdByName(tasks: Task[], name: string): string {
  return taskByName(tasks, name).id;
}

export async function createResource(
  token: string,
  projectId: string,
  overrides: Partial<{ name: string; email: string; role: string; salary: number }> = {},
) {
  const response = await request(app)
    .post(`/api/projects/${projectId}/resources`)
    .set(auth(token))
    .send({
      name: 'Anggota Uji',
      email: `anggota-${Math.random().toString(36).slice(2, 8)}@example.com`,
      role: 'Developer',
      salary: 12_000_000,
      ...overrides,
    });
  if (response.status !== 201) {
    throw new Error(`pembuatan resource gagal (${response.status}): ${JSON.stringify(response.body)}`);
  }
  return response.body.resource;
}
