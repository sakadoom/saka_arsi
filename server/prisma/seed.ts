/**
 * Seed data contoh. Bersifat idempoten: aman dijalankan berulang kali.
 *   npm run db:seed
 */
import '../src/env.js';
import bcrypt from 'bcryptjs';
import type { DependencyType, Priority } from 'shared';
import { computeCpm, computeSchedule, createCalendar, parseWeekendDays, toISODate } from 'shared';
import { prisma, disconnectDatabase } from '../src/db.js';
import { recomputeProject } from '../src/services/recompute.js';
import { toDependencyDTO, toResourceDTO, toTaskDTO } from '../src/services/snapshot.js';

const DEMO_EMAIL = 'demo@example.com';
const DEMO_PASSWORD = 'Demo12345';
const PROJECT_NAME = 'Pengembangan Aplikasi Mobile Toko Online';
const PROJECT_START = '2026-10-19';

interface SeedAssignment {
  resource: string;
  percent: number;
}

interface SeedPredecessor {
  key: string;
  type: DependencyType;
  lag: number;
}

interface SeedTask {
  key: string;
  name: string;
  durationDays: number;
  priority: Priority;
  progress: number;
  color: string;
  optimisticDays?: number;
  pessimisticDays?: number;
  assignments?: SeedAssignment[];
  predecessors?: SeedPredecessor[];
  children?: SeedTask[];
}

const RESOURCES = [
  { key: 'andi', name: 'Andi Pratama', email: 'andi.pratama@example.com', role: 'Project Manager', salary: 15_000_000 },
  { key: 'budi', name: 'Budi Santoso', email: 'budi.santoso@example.com', role: 'Backend Developer', salary: 12_000_000 },
  { key: 'citra', name: 'Citra Lestari', email: 'citra.lestari@example.com', role: 'UI/UX Designer', salary: 10_000_000 },
  { key: 'dewi', name: 'Dewi Anggraini', email: 'dewi.anggraini@example.com', role: 'QA Engineer', salary: 9_000_000 },
];

const HOLIDAYS = [
  { date: '2026-11-11', name: 'Libur internal (contoh)' },
  { date: '2026-12-25', name: 'Hari Raya Natal' },
];

const PLAN_COLOR = '#2563eb';
const DESIGN_COLOR = '#7c3aed';
const DEV_COLOR = '#059669';
const QA_COLOR = '#d97706';
const LAUNCH_COLOR = '#dc2626';

const GROUPS: SeedTask[] = [
  {
    key: 'g1',
    name: '1 Perencanaan',
    durationDays: 1,
    priority: 'HIGH',
    progress: 0,
    color: PLAN_COLOR,
    children: [
      {
        key: 't11',
        name: '1.1 Kickoff dan kebutuhan',
        durationDays: 3,
        priority: 'HIGH',
        progress: 100,
        color: PLAN_COLOR,
        assignments: [{ resource: 'andi', percent: 100 }],
      },
      {
        key: 't12',
        name: '1.2 Penyusunan spesifikasi',
        durationDays: 4,
        priority: 'HIGH',
        progress: 60,
        color: PLAN_COLOR,
        assignments: [{ resource: 'andi', percent: 100 }],
        predecessors: [{ key: 't11', type: 'FS', lag: 0 }],
      },
    ],
  },
  {
    key: 'g2',
    name: '2 Desain',
    durationDays: 1,
    priority: 'MEDIUM',
    progress: 0,
    color: DESIGN_COLOR,
    children: [
      {
        key: 't21',
        name: '2.1 Riset dan wireframe',
        durationDays: 5,
        priority: 'MEDIUM',
        progress: 0,
        color: DESIGN_COLOR,
        assignments: [{ resource: 'citra', percent: 100 }],
        predecessors: [{ key: 't12', type: 'SS', lag: 2 }],
      },
      {
        key: 't22',
        name: '2.2 Desain UI high-fidelity',
        durationDays: 6,
        priority: 'MEDIUM',
        progress: 0,
        color: DESIGN_COLOR,
        assignments: [{ resource: 'citra', percent: 100 }],
        predecessors: [{ key: 't21', type: 'FS', lag: 0 }],
      },
    ],
  },
  {
    key: 'g3',
    name: '3 Pengembangan',
    durationDays: 1,
    priority: 'HIGH',
    progress: 0,
    color: DEV_COLOR,
    children: [
      {
        key: 't31',
        name: '3.1 Rancang database dan API',
        durationDays: 5,
        priority: 'HIGH',
        progress: 0,
        color: DEV_COLOR,
        assignments: [{ resource: 'budi', percent: 100 }],
        predecessors: [{ key: 't12', type: 'FS', lag: 0 }],
      },
      {
        key: 't32',
        name: '3.2 Implementasi backend',
        durationDays: 10,
        priority: 'HIGH',
        progress: 0,
        color: DEV_COLOR,
        optimisticDays: 8,
        pessimisticDays: 15,
        assignments: [{ resource: 'budi', percent: 100 }],
        predecessors: [{ key: 't31', type: 'FS', lag: 0 }],
      },
      {
        key: 't33',
        name: '3.3 Implementasi frontend mobile',
        durationDays: 12,
        priority: 'HIGH',
        progress: 0,
        color: DEV_COLOR,
        assignments: [
          { resource: 'budi', percent: 50 },
          { resource: 'citra', percent: 50 },
        ],
        predecessors: [
          { key: 't22', type: 'FS', lag: 0 },
          { key: 't32', type: 'SS', lag: 3 },
        ],
      },
    ],
  },
  {
    key: 'g4',
    name: '4 Pengujian',
    durationDays: 1,
    priority: 'MEDIUM',
    progress: 0,
    color: QA_COLOR,
    children: [
      {
        key: 't41',
        name: '4.1 Skenario uji',
        durationDays: 3,
        priority: 'MEDIUM',
        progress: 0,
        color: QA_COLOR,
        assignments: [{ resource: 'dewi', percent: 100 }],
        predecessors: [{ key: 't32', type: 'SS', lag: 4 }],
      },
      {
        key: 't42',
        name: '4.2 Integrasi dan uji sistem',
        durationDays: 6,
        priority: 'HIGH',
        progress: 0,
        color: QA_COLOR,
        assignments: [{ resource: 'dewi', percent: 100 }],
        predecessors: [
          { key: 't32', type: 'FS', lag: 0 },
          { key: 't33', type: 'FS', lag: 0 },
        ],
      },
      {
        key: 't43',
        name: '4.3 Perbaikan bug',
        durationDays: 4,
        priority: 'MEDIUM',
        progress: 0,
        color: QA_COLOR,
        assignments: [{ resource: 'budi', percent: 100 }],
        predecessors: [{ key: 't42', type: 'FS', lag: 0 }],
      },
    ],
  },
  {
    key: 'g5',
    name: '5 Peluncuran',
    durationDays: 1,
    priority: 'MEDIUM',
    progress: 0,
    color: LAUNCH_COLOR,
    children: [
      {
        key: 't51',
        name: '5.1 Persiapan rilis',
        durationDays: 2,
        priority: 'MEDIUM',
        progress: 0,
        color: LAUNCH_COLOR,
        assignments: [{ resource: 'andi', percent: 100 }],
        predecessors: [{ key: 't43', type: 'FS', lag: 1 }],
      },
      {
        key: 't52',
        name: '5.2 Rilis dan serah terima',
        durationDays: 1,
        priority: 'HIGH',
        progress: 0,
        color: LAUNCH_COLOR,
        assignments: [{ resource: 'andi', percent: 100 }],
        predecessors: [{ key: 't51', type: 'FS', lag: 0 }],
      },
    ],
  },
];

function flattenSeed(nodes: SeedTask[]): SeedTask[] {
  const out: SeedTask[] = [];
  const visit = (node: SeedTask) => {
    out.push(node);
    for (const child of node.children ?? []) visit(child);
  };
  for (const node of nodes) visit(node);
  return out;
}

async function createTasksRecursively(
  projectId: string,
  nodes: SeedTask[],
  parentId: string | null,
  keyToId: Map<string, string>,
): Promise<void> {
  for (const [index, node] of nodes.entries()) {
    const created = await prisma.task.create({
      data: {
        projectId,
        parentId,
        position: index,
        name: node.name,
        description: null,
        durationDays: node.durationDays,
        startDate: PROJECT_START,
        priority: node.priority,
        color: node.color,
        progress: node.progress,
        optimisticDays: node.optimisticDays ?? null,
        pessimisticDays: node.pessimisticDays ?? null,
      },
    });
    keyToId.set(node.key, created.id);
    if (node.children?.length) {
      await createTasksRecursively(projectId, node.children, created.id, keyToId);
    }
  }
}

async function main(): Promise<void> {
  console.log('[seed] memulai seed data contoh...');

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const demoUser = await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    update: { name: 'Demo User', passwordHash },
    create: { name: 'Demo User', email: DEMO_EMAIL, passwordHash },
  });

  // Idempoten: hapus proyek contoh lama (beserta turunannya) lalu buat ulang.
  const existing = await prisma.project.findFirst({
    where: { ownerId: demoUser.id, name: PROJECT_NAME },
  });
  if (existing) {
    await prisma.project.delete({ where: { id: existing.id } });
    console.log('[seed] proyek contoh lama dihapus agar hasilnya konsisten.');
  }

  const project = await prisma.project.create({
    data: {
      ownerId: demoUser.id,
      name: PROJECT_NAME,
      description:
        'Proyek contoh untuk mendemonstrasikan Gantt Chart, dependensi, kalender, dan analisis CPM/PERT.',
      startDate: PROJECT_START,
      weekendDays: '0,6',
    },
  });

  const resourceIds = new Map<string, string>();
  for (const resource of RESOURCES) {
    const created = await prisma.resource.create({
      data: {
        projectId: project.id,
        name: resource.name,
        email: resource.email,
        role: resource.role,
        salary: resource.salary,
      },
    });
    resourceIds.set(resource.key, created.id);
  }

  for (const holiday of HOLIDAYS) {
    await prisma.holiday.create({
      data: { projectId: project.id, date: holiday.date, name: holiday.name },
    });
  }

  const taskIds = new Map<string, string>();
  await createTasksRecursively(project.id, GROUPS, null, taskIds);

  const flat = flattenSeed(GROUPS);
  for (const node of flat) {
    for (const predecessor of node.predecessors ?? []) {
      const predecessorId = taskIds.get(predecessor.key);
      const successorId = taskIds.get(node.key);
      if (!predecessorId || !successorId) continue;
      await prisma.dependency.create({
        data: {
          predecessorId,
          successorId,
          type: predecessor.type,
          lagDays: predecessor.lag,
        },
      });
    }
  }

  for (const node of flat) {
    for (const assignment of node.assignments ?? []) {
      const taskId = taskIds.get(node.key);
      const resourceId = resourceIds.get(assignment.resource);
      if (!taskId || !resourceId) continue;
      await prisma.assignment.create({
        data: { taskId, resourceId, allocationPercent: assignment.percent },
      });
    }
  }

  const tasks = await recomputeProject(project.id);

  // Verifikasi hasil: minimal satu tugas non-kritis dan satu hari libur di rentang proyek.
  const dependencies = await prisma.dependency.findMany({ where: { predecessor: { projectId: project.id } } });
  const calendar = createCalendar(parseWeekendDays(project.weekendDays), HOLIDAYS.map((h) => h.date));
  const cpm = computeCpm({
    tasks,
    dependencies: dependencies.map(toDependencyDTO),
    calendar,
    projectStartDate: project.startDate,
  });
  const nonCritical = cpm.tasks.filter((task) => !task.isCritical);
  const holidayInRange = HOLIDAYS.filter(
    (holiday) =>
      holiday.date >= cpm.projectStartDate &&
      holiday.date <= cpm.projectEndDate,
  );

  // Pemeriksaan mandiri: jadwal dari layanan recompute harus sama dengan mesin `shared`.
  const resources = await prisma.resource.findMany({ where: { projectId: project.id } });
  const assignments = await prisma.assignment.findMany({ where: { task: { projectId: project.id } } });
  const recomputed = computeSchedule({
    tasks: tasks.map(toTaskDTO),
    dependencies: dependencies.map(toDependencyDTO),
    calendar,
  });
  const consistent = recomputed.every((task) => {
    const persisted = tasks.find((item) => item.id === task.id);
    return persisted && persisted.scheduledStart === task.scheduledStart;
  });

  console.log(`[seed] proyek  : ${project.name} (${project.id})`);
  console.log(`[seed] tugas    : ${tasks.length} baris (${cpm.tasks.length} tugas daun)`);
  console.log(`[seed] resource : ${resources.map(toResourceDTO).length} anggota, ${assignments.length} assignment`);
  console.log(`[seed] jadwal   : ${cpm.projectStartDate} s/d ${cpm.projectEndDate} (${cpm.totalWorkingDays} hari kerja)`);
  console.log(`[seed] jalur kritis: ${cpm.criticalPath.length} tugas`);
  console.log(`[seed] tugas non-kritis: ${nonCritical.map((task) => task.name).join(', ') || '(tidak ada)'}`);
  console.log(`[seed] hari libur dalam rentang: ${holidayInRange.map((h) => `${h.date} ${h.name}`).join(', ') || '(tidak ada)'}`);
  console.log(`[seed] konsistensi jadwal tersimpan: ${consistent ? 'OK' : 'TIDAK KONSISTEN'}`);
  console.log(`[seed] akun demo: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
  console.log(`[seed] selesai pada ${toISODate(new Date())}`);
}

main()
  .catch((error) => {
    console.error('[seed] gagal:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });
