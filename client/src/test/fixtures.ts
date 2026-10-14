/**
 * Data contoh yang mencerminkan seed (Bagian 9) untuk pengujian komponen.
 * Jadwalnya dihitung memakai mesin `shared`, sama seperti server.
 */
import {
  computeSchedule,
  createCalendar,
  flattenTasks,
  type Dependency,
  type Holiday,
  type Project,
  type Resource,
  type Task,
} from 'shared';

export const PROJECT_START = '2026-10-19';

interface SeedNode {
  key: string;
  name: string;
  durationDays: number;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  progress: number;
  color: string;
  optimisticDays?: number;
  pessimisticDays?: number;
  children?: SeedNode[];
  predecessors?: { key: string; type: 'FS' | 'SS'; lag: number }[];
}

const SEED_TREE: SeedNode[] = [
  {
    key: 'g1',
    name: '1 Perencanaan',
    durationDays: 1,
    priority: 'HIGH',
    progress: 0,
    color: '#2563eb',
    children: [
      { key: 't11', name: '1.1 Kickoff dan kebutuhan', durationDays: 3, priority: 'HIGH', progress: 100, color: '#2563eb' },
      {
        key: 't12',
        name: '1.2 Penyusunan spesifikasi',
        durationDays: 4,
        priority: 'HIGH',
        progress: 60,
        color: '#2563eb',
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
    color: '#7c3aed',
    children: [
      {
        key: 't21',
        name: '2.1 Riset dan wireframe',
        durationDays: 5,
        priority: 'MEDIUM',
        progress: 0,
        color: '#7c3aed',
        predecessors: [{ key: 't12', type: 'SS', lag: 2 }],
      },
      {
        key: 't22',
        name: '2.2 Desain UI high-fidelity',
        durationDays: 6,
        priority: 'MEDIUM',
        progress: 0,
        color: '#7c3aed',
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
    color: '#059669',
    children: [
      {
        key: 't31',
        name: '3.1 Rancang database dan API',
        durationDays: 5,
        priority: 'HIGH',
        progress: 0,
        color: '#059669',
        predecessors: [{ key: 't12', type: 'FS', lag: 0 }],
      },
      {
        key: 't32',
        name: '3.2 Implementasi backend',
        durationDays: 10,
        priority: 'HIGH',
        progress: 0,
        color: '#059669',
        optimisticDays: 8,
        pessimisticDays: 15,
        predecessors: [{ key: 't31', type: 'FS', lag: 0 }],
      },
      {
        key: 't33',
        name: '3.3 Implementasi frontend mobile',
        durationDays: 12,
        priority: 'HIGH',
        progress: 0,
        color: '#059669',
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
    color: '#d97706',
    children: [
      {
        key: 't41',
        name: '4.1 Skenario uji',
        durationDays: 3,
        priority: 'MEDIUM',
        progress: 0,
        color: '#d97706',
        predecessors: [{ key: 't32', type: 'SS', lag: 4 }],
      },
      {
        key: 't42',
        name: '4.2 Integrasi dan uji sistem',
        durationDays: 6,
        priority: 'HIGH',
        progress: 0,
        color: '#d97706',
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
        color: '#d97706',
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
    color: '#dc2626',
    children: [
      {
        key: 't51',
        name: '5.1 Persiapan rilis',
        durationDays: 2,
        priority: 'MEDIUM',
        progress: 0,
        color: '#dc2626',
        predecessors: [{ key: 't43', type: 'FS', lag: 1 }],
      },
      {
        key: 't52',
        name: '5.2 Rilis dan serah terima',
        durationDays: 1,
        priority: 'HIGH',
        progress: 0,
        color: '#dc2626',
        predecessors: [{ key: 't51', type: 'FS', lag: 0 }],
      },
    ],
  },
];

export const SEED_HOLIDAY_DATES = ['2026-11-11', '2026-12-25'];

export interface SeedFixture {
  project: Project;
  tasks: Task[];
  dependencies: Dependency[];
  resources: Resource[];
  holidays: Holiday[];
  idByKey: Record<string, string>;
  dependencyIdByPair: Record<string, string>;
}

export function buildSeedFixture(): SeedFixture {
  const idByKey = new Map<string, string>();
  const project: Project = {
    id: 'project-seed',
    ownerId: 'user-demo',
    name: 'Pengembangan Aplikasi Mobile Toko Online',
    description: null,
    startDate: PROJECT_START,
    weekendDays: [0, 6],
    createdAt: new Date('2026-10-01T00:00:00.000Z').toISOString(),
  };

  const rawTasks: Task[] = [];
  let sequence = 0;

  const register = (node: SeedNode, parentId: string | null, position: number) => {
    sequence += 1;
    const id = `task-${node.key}`;
    idByKey.set(node.key, id);
    rawTasks.push({
      id,
      projectId: project.id,
      parentId,
      position,
      name: node.name,
      description: null,
      durationDays: node.durationDays,
      startDate: PROJECT_START,
      scheduledStart: null,
      scheduledEnd: null,
      priority: node.priority,
      color: node.color,
      progress: node.progress,
      optimisticDays: node.optimisticDays ?? null,
      pessimisticDays: node.pessimisticDays ?? null,
    });
    (node.children ?? []).forEach((child, index) => register(child, id, index));
  };

  SEED_TREE.forEach((node, index) => register(node, null, index));

  const dependencies: Dependency[] = [];
  const dependencyIdByPair = new Map<string, string>();
  const walk = (nodes: SeedNode[]) => {
    for (const node of nodes) {
      for (const predecessor of node.predecessors ?? []) {
        const id = `dep-${predecessor.key}-${node.key}`;
        dependencyIdByPair.set(`${predecessor.key}->${node.key}`, id);
        dependencies.push({
          id,
          predecessorId: idByKey.get(predecessor.key) as string,
          successorId: idByKey.get(node.key) as string,
          type: predecessor.type,
          lagDays: predecessor.lag,
        });
      }
      walk(node.children ?? []);
    }
  };
  walk(SEED_TREE);

  const holidays: Holiday[] = SEED_HOLIDAY_DATES.map((date, index) => ({
    id: `holiday-${index + 1}`,
    projectId: project.id,
    date,
    name: date === '2026-11-11' ? 'Libur internal (contoh)' : 'Hari Raya Natal',
  }));

  const resources: Resource[] = [
    { id: 'res-andi', projectId: project.id, name: 'Andi Pratama', email: 'andi@example.com', role: 'Project Manager', salary: 15_000_000 },
    { id: 'res-budi', projectId: project.id, name: 'Budi Santoso', email: 'budi@example.com', role: 'Backend Developer', salary: 12_000_000 },
    { id: 'res-citra', projectId: project.id, name: 'Citra Lestari', email: 'citra@example.com', role: 'UI/UX Designer', salary: 10_000_000 },
    { id: 'res-dewi', projectId: project.id, name: 'Dewi Anggraini', email: 'dewi@example.com', role: 'QA Engineer', salary: 9_000_000 },
  ];

  const calendar = createCalendar(project.weekendDays, SEED_HOLIDAY_DATES);
  const scheduled = computeSchedule({ tasks: rawTasks, dependencies, calendar });

  return {
    project,
    tasks: flattenTasks(scheduled),
    dependencies,
    resources,
    holidays,
    idByKey: Object.fromEntries(idByKey),
    dependencyIdByPair: Object.fromEntries(dependencyIdByPair),
  };
}
