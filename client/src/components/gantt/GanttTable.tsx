import type { RefObject, UIEvent } from 'react';
import { PRIORITY_LABEL, formatISODateID, type Assignment, type Resource, type Task } from 'shared';
import { Badge } from '../ui';
import { HEADER_HEIGHT, ROW_HEIGHT, type TaskRow } from './timeline';

const COLUMNS: { key: string; label: string; width: number; align?: 'right' | 'center' }[] = [
  { key: 'wbs', label: 'WBS', width: 58 },
  { key: 'name', label: 'Nama Tugas', width: 206 },
  { key: 'duration', label: 'Durasi', width: 54, align: 'right' },
  { key: 'start', label: 'Mulai', width: 78 },
  { key: 'end', label: 'Selesai', width: 78 },
  { key: 'priority', label: 'Prioritas', width: 66 },
  { key: 'pic', label: 'Penanggung Jawab', width: 118 },
  { key: 'progress', label: 'Progres', width: 62, align: 'right' },
];

const TABLE_WIDTH = COLUMNS.reduce((sum, column) => sum + column.width, 0);

const PRIORITY_TONE: Record<string, 'slate' | 'blue' | 'red'> = {
  LOW: 'slate',
  MEDIUM: 'blue',
  HIGH: 'red',
};

interface GanttTableProps {
  rows: TaskRow[];
  assignments: Assignment[];
  resources: Resource[];
  criticalIds: Set<string>;
  highlightCritical: boolean;
  onToggleCollapse: (taskId: string) => void;
  onOpenTask: (task: Task) => void;
  scrollRef: RefObject<HTMLDivElement>;
  onScroll: (event: UIEvent<HTMLDivElement>) => void;
}

export function GanttTable({
  rows,
  assignments,
  resources,
  criticalIds,
  highlightCritical,
  onToggleCollapse,
  onOpenTask,
  scrollRef,
  onScroll,
}: GanttTableProps) {
  const resourceNames = new Map(resources.map((resource) => [resource.id, resource.name]));
  const picByTask = new Map<string, string[]>();
  for (const assignment of assignments) {
    const name = resourceNames.get(assignment.resourceId);
    if (!name) continue;
    const list = picByTask.get(assignment.taskId) ?? [];
    list.push(name);
    picByTask.set(assignment.taskId, list);
  }

  return (
    <div className="h-full shrink-0 border-r border-slate-200 bg-white" style={{ width: TABLE_WIDTH }}>
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="h-full overflow-y-auto"
        data-testid="gantt-table-scroll"
      >
        <div className="sticky top-0 z-10 flex border-b border-slate-200 bg-slate-50" style={{ height: HEADER_HEIGHT }}>
          <div className="flex w-full items-end">
            {COLUMNS.map((column) => (
              <div
                key={column.key}
                className={`truncate px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 ${
                  column.align === 'right' ? 'text-right' : 'text-left'
                }`}
                style={{ width: column.width }}
              >
                {column.label}
              </div>
            ))}
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="p-4 text-xs text-slate-400">Belum ada tugas.</div>
        ) : (
          rows.map((row) => {
            const task = row.task;
            const pics = picByTask.get(task.id) ?? [];
            const isCritical = highlightCritical && criticalIds.has(task.id);
            return (
              <div
                key={task.id}
                className={`flex cursor-pointer items-center border-b border-slate-100 text-xs hover:bg-slate-50 ${
                  isCritical ? 'bg-red-50/60' : ''
                }`}
                style={{ height: ROW_HEIGHT }}
                onClick={() => onOpenTask(task)}
                data-testid={`gantt-row-${task.id}`}
              >
                <div className="truncate px-2 text-[11px] text-slate-400" style={{ width: COLUMNS[0].width }}>
                  {row.wbs}
                </div>
                <div
                  className="flex items-center gap-1 truncate px-2"
                  style={{ width: COLUMNS[1].width, paddingLeft: 8 + row.depth * 14 }}
                >
                  {row.hasChildren ? (
                    <button
                      type="button"
                      aria-label={row.collapsed ? `Buka ${task.name}` : `Lipat ${task.name}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onToggleCollapse(task.id);
                      }}
                      className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-[10px] text-slate-500 hover:bg-slate-200"
                    >
                      {row.collapsed ? '▸' : '▾'}
                    </button>
                  ) : (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: task.color }} />
                  )}
                  <span
                    className={`truncate ${row.hasChildren ? 'font-semibold text-slate-800' : 'text-slate-700'}`}
                    title={task.name}
                  >
                    {task.name}
                  </span>
                </div>
                <div className="px-2 text-right tabular-nums text-slate-600" style={{ width: COLUMNS[2].width }}>
                  {task.durationDays}
                </div>
                <div className="px-2 text-slate-600" style={{ width: COLUMNS[3].width }}>
                  {formatISODateID(task.scheduledStart)}
                </div>
                <div className="px-2 text-slate-600" style={{ width: COLUMNS[4].width }}>
                  {formatISODateID(task.scheduledEnd)}
                </div>
                <div className="px-2" style={{ width: COLUMNS[5].width }}>
                  <Badge tone={PRIORITY_TONE[task.priority]}>{PRIORITY_LABEL[task.priority]}</Badge>
                </div>
                <div className="truncate px-2 text-slate-600" style={{ width: COLUMNS[6].width }} title={pics.join(', ')}>
                  {pics.length > 0 ? pics.join(', ') : '-'}
                </div>
                <div className="px-2 text-right tabular-nums text-slate-600" style={{ width: COLUMNS[7].width }}>
                  {task.progress}%
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
