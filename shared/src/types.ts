import type { ISODate } from './dates.js';

export type Priority = 'LOW' | 'MEDIUM' | 'HIGH';
export type DependencyType = 'FS' | 'SS';

export const PRIORITIES: Priority[] = ['LOW', 'MEDIUM', 'HIGH'];
export const DEPENDENCY_TYPES: DependencyType[] = ['FS', 'SS'];

export const PRIORITY_LABEL: Record<Priority, string> = {
  LOW: 'Rendah',
  MEDIUM: 'Sedang',
  HIGH: 'Tinggi',
};

export const DEPENDENCY_TYPE_LABEL: Record<DependencyType, string> = {
  FS: 'Finish-to-Start (FS)',
  SS: 'Start-to-Start (SS)',
};

export const MAX_TASK_DEPTH = 3;

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface Project {
  id: string;
  ownerId: string;
  name: string;
  description: string | null;
  startDate: ISODate;
  /** Daftar angka hari (0 = Minggu ... 6 = Sabtu) yang dianggap akhir pekan. */
  weekendDays: number[];
  createdAt: string;
}

export interface Holiday {
  id: string;
  projectId: string;
  date: ISODate;
  name: string;
}

export interface Task {
  id: string;
  projectId: string;
  parentId: string | null;
  position: number;
  name: string;
  description: string | null;
  /** Hari kerja (>= 1). Untuk tugas induk nilainya hasil hitungan mesin. */
  durationDays: number;
  /** Batas 'mulai paling awal'. */
  startDate: ISODate;
  scheduledStart: ISODate | null;
  scheduledEnd: ISODate | null;
  priority: Priority;
  color: string;
  progress: number;
  optimisticDays: number | null;
  pessimisticDays: number | null;
}

export interface Dependency {
  id: string;
  predecessorId: string;
  successorId: string;
  type: DependencyType;
  lagDays: number;
}

export interface Resource {
  id: string;
  projectId: string;
  name: string;
  email: string;
  role: string;
  /** Gaji per bulan dalam rupiah. */
  salary: number;
}

export interface Assignment {
  id: string;
  taskId: string;
  resourceId: string;
  allocationPercent: number;
}

export interface ProjectSnapshot {
  project: Project;
  tasks: Task[];
  dependencies: Dependency[];
  resources: Resource[];
  assignments: Assignment[];
  holidays: Holiday[];
}

export interface ProjectSummary extends Project {
  taskCount: number;
  resourceCount: number;
}

export interface AuthUserPayload {
  id: string;
  email: string;
  name: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
