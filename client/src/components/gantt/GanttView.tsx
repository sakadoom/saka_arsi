import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type UIEvent,
} from 'react';
import {
  addCalendarDays,
  createCalendar,
  findSummaryTasks,
  previewMoveStart,
  previewResizeEnd,
  type Assignment,
  type Dependency,
  type Holiday,
  type Project,
  type Resource,
  type Task,
} from 'shared';
import { GanttChart, type DragMode } from './GanttChart';
import { GanttTable } from './GanttTable';
import { ZOOM_DAY_WIDTH, buildTaskRows, computeRange, xOf, type ZoomLevel } from './timeline';

const VIEWPORT_HEIGHT = 568;

interface GanttViewProps {
  project: Project;
  tasks: Task[];
  dependencies: Dependency[];
  assignments: Assignment[];
  resources: Resource[];
  holidays: Holiday[];
  zoom: ZoomLevel;
  highlightCritical: boolean;
  criticalIds: Set<string>;
  collapsed: Set<string>;
  onToggleCollapse: (taskId: string) => void;
  onOpenTask: (task: Task) => void;
  onCommit: (
    taskId: string,
    body: { startDate?: string; durationDays?: number },
    clamped: boolean,
  ) => void;
  /** Permintaan menggeser viewport timeline ke tanggal tertentu. */
  scrollRequest: { date: string; token: number } | null;
}

interface DragState {
  taskId: string;
  mode: DragMode;
  previewTasks: Task[];
  clamped: boolean;
}

export function GanttView({
  project,
  tasks,
  dependencies,
  assignments,
  resources,
  holidays,
  zoom,
  highlightCritical,
  criticalIds,
  collapsed,
  onToggleCollapse,
  onOpenTask,
  onCommit,
  scrollRequest,
}: GanttViewProps) {
  const tableRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const syncing = useRef(false);
  const dragOrigin = useRef<{
    taskId: string;
    mode: DragMode;
    clientX: number;
    startDate: string;
    endDate: string;
  } | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);

  const dayWidth = ZOOM_DAY_WIDTH[zoom];

  const calendar = useMemo(
    () => createCalendar(project.weekendDays, holidays.map((holiday) => holiday.date)),
    [project.weekendDays, holidays],
  );

  const displayTasks = drag?.previewTasks ?? tasks;
  const rows = useMemo(() => buildTaskRows(displayTasks, collapsed), [displayTasks, collapsed]);
  const range = useMemo(() => computeRange(project, displayTasks, zoom), [project, displayTasks, zoom]);
  const holidaySet = useMemo(() => new Set(holidays.map((holiday) => holiday.date)), [holidays]);
  const summaryIds = useMemo(() => new Set(findSummaryTasks(tasks).map((task) => task.id)), [tasks]);

  useEffect(() => {
    const container = chartRef.current;
    if (!scrollRequest || !container) return;
    const x = xOf(range, scrollRequest.date, dayWidth);
    container.scrollLeft = Math.max(0, x - container.clientWidth / 2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollRequest?.token]);

  const syncFrom = useCallback(
    (source: 'table' | 'chart') => (event: UIEvent<HTMLDivElement>) => {
      if (syncing.current) return;
      syncing.current = true;
      const target = source === 'table' ? chartRef.current : tableRef.current;
      if (target) target.scrollTop = event.currentTarget.scrollTop;
      window.requestAnimationFrame(() => {
        syncing.current = false;
      });
    },
    [],
  );

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<SVGGElement>, task: Task, mode: DragMode) => {
      if (!task.scheduledStart || !task.scheduledEnd) return;
      // Bar tugas induk tidak bisa di-drag maupun di-resize.
      if (summaryIds.has(task.id)) return;

      event.preventDefault();
      event.stopPropagation();

      dragOrigin.current = {
        taskId: task.id,
        mode,
        clientX: event.clientX,
        startDate: task.scheduledStart,
        endDate: task.scheduledEnd,
      };
      setDrag({ taskId: task.id, mode, previewTasks: tasks, clamped: false });

      const handleMove = (moveEvent: PointerEvent) => {
        const origin = dragOrigin.current;
        if (!origin) return;
        const deltaDays = Math.round((moveEvent.clientX - origin.clientX) / Math.max(1, dayWidth));

        try {
          if (origin.mode === 'move') {
            const result = previewMoveStart(
              { tasks, dependencies, calendar, taskId: origin.taskId },
              addCalendarDays(origin.startDate, deltaDays),
            );
            setDrag({
              taskId: origin.taskId,
              mode: 'move',
              previewTasks: result.tasks,
              clamped: result.clamped,
            });
          } else {
            const result = previewResizeEnd(
              { tasks, dependencies, calendar, taskId: origin.taskId },
              addCalendarDays(origin.endDate, deltaDays),
            );
            setDrag({
              taskId: origin.taskId,
              mode: 'resize',
              previewTasks: result.tasks,
              clamped: false,
            });
          }
        } catch {
          /* pratinjau tidak valid, abaikan gerakan ini */
        }
      };

      const handleUp = () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
        const origin = dragOrigin.current;
        dragOrigin.current = null;

        setDrag((current) => {
          if (!origin || !current) return null;
          const updated = current.previewTasks.find((item) => item.id === origin.taskId);
          const original = tasks.find((item) => item.id === origin.taskId);
          if (!updated || !original) return null;

          if (origin.mode === 'move') {
            if (updated.startDate !== original.startDate) {
              onCommit(origin.taskId, { startDate: updated.startDate }, current.clamped);
            }
          } else if (updated.durationDays !== original.durationDays) {
            onCommit(origin.taskId, { durationDays: updated.durationDays }, false);
          }
          return null;
        });
      };

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
    },
    [calendar, dayWidth, dependencies, onCommit, summaryIds, tasks],
  );

  return (
    <div
      className="flex overflow-hidden rounded-lg border border-slate-200 bg-white"
      style={{ height: VIEWPORT_HEIGHT }}
    >
      <GanttTable
        rows={rows}
        assignments={assignments}
        resources={resources}
        criticalIds={criticalIds}
        highlightCritical={highlightCritical}
        onToggleCollapse={onToggleCollapse}
        onOpenTask={onOpenTask}
        scrollRef={tableRef}
        onScroll={syncFrom('table')}
      />
      <GanttChart
        range={range}
        zoom={zoom}
        rows={rows}
        dependencies={dependencies}
        holidays={holidaySet}
        weekendDays={project.weekendDays}
        criticalIds={criticalIds}
        highlightCritical={highlightCritical}
        scrollRef={chartRef}
        onScroll={syncFrom('chart')}
        onOpenTask={onOpenTask}
        onBarPointerDown={handlePointerDown}
        dragging={Boolean(drag)}
      />
    </div>
  );
}
