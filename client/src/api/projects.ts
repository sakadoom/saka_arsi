import type {
  Assignment,
  AuthResponse,
  DependencyCreateInput,
  DependencyUpdateInput,
  Holiday,
  Project,
  ProjectSnapshot,
  ProjectSummary,
  Resource,
  Task,
  User,
} from 'shared';
import { apiRequest } from './client';

export interface AnalysisResponse {
  project: Project;
  summary: {
    startDate: string;
    endDate: string;
    totalWorkingDays: number;
    totalCost: number;
    criticalTaskCount: number;
    criticalPathLength: number;
    leafTaskCount: number;
    taskCount: number;
    holidayCount: number;
  };
  cpm: {
    projectStartDate: string;
    projectEndDate: string;
    projectEnd: number;
    totalWorkingDays: number;
    tasks: {
      id: string;
      name: string;
      durationDays: number;
      es: number;
      ef: number;
      ls: number;
      lf: number;
      totalFloat: number;
      isCritical: boolean;
    }[];
    criticalPath: string[];
    criticalPaths: string[][];
  };
  pert: {
    nodes: {
      id: string;
      name: string;
      durationDays: number;
      es: number;
      ef: number;
      ls: number;
      lf: number;
      slack: number;
      isCritical: boolean;
      column: number;
      optimisticDays: number | null;
      pessimisticDays: number | null;
      expectedTime: number | null;
      variance: number | null;
      color: string;
      progress: number;
    }[];
    edges: {
      id: string;
      from: string;
      to: string;
      type: 'FS' | 'SS';
      lagDays: number;
      isCritical: boolean;
    }[];
    columnCount: number;
    totalVariance: number | null;
    standardDeviation: number | null;
    criticalExpectedTime: number | null;
  };
  cost: {
    totalCost: number;
    tasks: {
      taskId: string;
      taskName: string;
      durationDays: number;
      cost: number;
      assignments: { assignmentId: string; resourceId: string; resourceName: string; allocationPercent: number; cost: number }[];
    }[];
  };
  resourceLoad: ResourceLoadRow[];
  overallocations: {
    resourceId: string;
    resourceName: string;
    date: string;
    totalPercent: number;
    taskIds: string[];
  }[];
}

export interface ResourceLoadRow {
  resourceId: string;
  name: string;
  role: string;
  email: string;
  salary: number;
  dailyRate: number;
  assignments: { taskId: string; taskName: string; allocationPercent: number; cost: number }[];
  totalCost: number;
  peakAllocationPercent: number;
  overallocatedDays: number;
}

export interface TasksResponse {
  tasks: Task[];
  taskId?: string;
}

/* ----------------------------- Auth ----------------------------- */

export const authApi = {
  register: (body: { name: string; email: string; password: string }) =>
    apiRequest<AuthResponse>('/auth/register', { method: 'POST', body }),
  login: (body: { email: string; password: string }) =>
    apiRequest<AuthResponse>('/auth/login', { method: 'POST', body }),
  me: () => apiRequest<{ user: User }>('/auth/me'),
};

/* --------------------------- Projects --------------------------- */

export const projectsApi = {
  list: () => apiRequest<{ projects: ProjectSummary[] }>('/projects'),
  create: (body: { name: string; description?: string | null; startDate: string; weekendDays?: number[] }) =>
    apiRequest<{ project: Project }>('/projects', { method: 'POST', body }),
  snapshot: (projectId: string) => apiRequest<ProjectSnapshot>(`/projects/${projectId}`),
  update: (projectId: string, body: Partial<{ name: string; description: string | null; startDate: string; weekendDays: number[] }>) =>
    apiRequest<ProjectSnapshot>(`/projects/${projectId}`, { method: 'PATCH', body }),
  remove: (projectId: string) => apiRequest<void>(`/projects/${projectId}`, { method: 'DELETE' }),
  analysis: (projectId: string) => apiRequest<AnalysisResponse>(`/projects/${projectId}/analysis`),
};

/* ---------------------------- Tasks ----------------------------- */

export const tasksApi = {
  create: (projectId: string, body: Record<string, unknown>) =>
    apiRequest<TasksResponse>(`/projects/${projectId}/tasks`, { method: 'POST', body }),
  update: (taskId: string, body: Record<string, unknown>) =>
    apiRequest<TasksResponse>(`/tasks/${taskId}`, { method: 'PATCH', body }),
  remove: (taskId: string) => apiRequest<TasksResponse>(`/tasks/${taskId}`, { method: 'DELETE' }),
  move: (taskId: string, body: { parentId: string | null; position: number }) =>
    apiRequest<TasksResponse>(`/tasks/${taskId}/move`, { method: 'POST', body }),
};

/* ------------------------- Dependencies ------------------------- */

export const dependenciesApi = {
  create: (taskId: string, body: DependencyCreateInput) =>
    apiRequest<TasksResponse & { dependency: unknown }>(`/tasks/${taskId}/dependencies`, {
      method: 'POST',
      body,
    }),
  update: (dependencyId: string, body: DependencyUpdateInput) =>
    apiRequest<TasksResponse & { dependency: unknown }>(`/dependencies/${dependencyId}`, {
      method: 'PATCH',
      body,
    }),
  remove: (dependencyId: string) =>
    apiRequest<TasksResponse>(`/dependencies/${dependencyId}`, { method: 'DELETE' }),
};

/* --------------------------- Resources -------------------------- */

export const resourcesApi = {
  list: (projectId: string) =>
    apiRequest<{ resources: ResourceLoadRow[] }>(`/projects/${projectId}/resources`),
  create: (projectId: string, body: { name: string; email: string; role: string; salary: number }) =>
    apiRequest<{ resource: Resource }>(`/projects/${projectId}/resources`, { method: 'POST', body }),
  update: (resourceId: string, body: Partial<{ name: string; email: string; role: string; salary: number }>) =>
    apiRequest<{ resource: Resource }>(`/resources/${resourceId}`, { method: 'PATCH', body }),
  remove: (resourceId: string) => apiRequest<void>(`/resources/${resourceId}`, { method: 'DELETE' }),
};

/* -------------------------- Assignments ------------------------- */

export const assignmentsApi = {
  create: (taskId: string, body: { resourceId: string; allocationPercent: number }) =>
    apiRequest<{ assignment: Assignment }>(`/tasks/${taskId}/assignments`, { method: 'POST', body }),
  update: (assignmentId: string, body: { allocationPercent: number }) =>
    apiRequest<{ assignment: Assignment }>(`/assignments/${assignmentId}`, {
      method: 'PATCH',
      body,
    }),
  remove: (assignmentId: string) => apiRequest<void>(`/assignments/${assignmentId}`, { method: 'DELETE' }),
};

/* --------------------------- Calendar --------------------------- */

export const calendarApi = {
  updateWeekend: (projectId: string, weekendDays: number[]) =>
    apiRequest<TasksResponse & { project: Project }>(`/projects/${projectId}/calendar`, {
      method: 'PUT',
      body: { weekendDays },
    }),
  addHoliday: (projectId: string, body: { date: string; name: string }) =>
    apiRequest<TasksResponse & { holiday: Holiday }>(`/projects/${projectId}/holidays`, {
      method: 'POST',
      body,
    }),
  removeHoliday: (holidayId: string) =>
    apiRequest<TasksResponse>(`/holidays/${holidayId}`, { method: 'DELETE' }),
};
