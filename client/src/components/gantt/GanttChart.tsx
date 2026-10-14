import type { PointerEvent as ReactPointerEvent, RefObject, UIEvent } from 'react';
import { todayISODate, type Dependency, type DependencyType, type ISODate, type Task } from 'shared';
import {
  ROW_HEIGHT,
  ZOOM_DAY_WIDTH,
  buildMonthSegments,
  buildTicks,
  eachRangeDay,
  spanWidth,
  xOf,
  type TaskRow,
  type TimelineRange,
  type ZoomLevel,
} from './timeline';

export type DragMode = 'move' | 'resize';

interface GanttChartProps {
  range: TimelineRange;
  zoom: ZoomLevel;
  rows: TaskRow[];
  dependencies: Dependency[];
  holidays: Set<ISODate>;
  weekendDays: number[];
  criticalIds: Set<string>;
  highlightCritical: boolean;
  scrollRef: RefObject<HTMLDivElement>;
  onScroll: (event: UIEvent<HTMLDivElement>) => void;
  onOpenTask: (task: Task) => void;
  onBarPointerDown: (event: ReactPointerEvent<SVGGElement>, task: Task, mode: DragMode) => void;
  dragging: boolean;
}

const ARROW_COLOR = '#94a3b8';
const CRITICAL_COLOR = '#dc2626';

function dependencyPath(
  from: { x: number; y: number },
  to: { x: number; y: number },
  type: DependencyType,
): string {
  const gap = to.x - from.x;
  let elbow: number;
  if (gap >= 20) {
    elbow = from.x + gap / 2;
  } else {
    elbow = type === 'FS' ? from.x + 14 : from.x - 14;
  }
  return `M ${from.x} ${from.y} H ${elbow} V ${to.y} H ${to.x}`;
}

export function GanttChart({
  range,
  zoom,
  rows,
  dependencies,
  holidays,
  weekendDays,
  criticalIds,
  highlightCritical,
  scrollRef,
  onScroll,
  onOpenTask,
  onBarPointerDown,
  dragging,
}: GanttChartProps) {
  const dayWidth = ZOOM_DAY_WIDTH[zoom];
  const totalWidth = Math.max(range.days * dayWidth, 320);
  const bodyHeight = Math.max(rows.length * ROW_HEIGHT, ROW_HEIGHT);
  const months = buildMonthSegments(range, dayWidth);
  const ticks = buildTicks(range, zoom, dayWidth);
  const today = todayISODate();

  const rowIndexById = new Map(rows.map((row, index) => [row.task.id, index]));

  const shadeRects = eachRangeDay(range)
    .map((day) => {
      const x = xOf(range, day, dayWidth);
      if (holidays.has(day)) return { day, x, fill: '#fee2e2', title: 'Hari libur' };
      if (weekendDays.includes(new Date(`${day}T00:00:00Z`).getUTCDay())) {
        return { day, x, fill: '#f1f5f9', title: 'Akhir pekan' };
      }
      return null;
    })
    .filter((item): item is { day: string; x: number; fill: string; title: string } => item !== null);

  const todayX = today >= range.start && today <= range.end ? xOf(range, today, dayWidth) : null;

  return (
    <div className="h-full flex-1 overflow-hidden">
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="h-full overflow-auto"
        data-testid="gantt-scroll"
      >
        <div style={{ width: totalWidth }} className="sticky top-0 z-10 bg-white">
          <div className="relative h-6 border-b border-slate-200 bg-slate-50">
            {months.map((month) => (
              <div
                key={month.key}
                className="absolute top-0 h-6 truncate border-r border-slate-200 px-1 text-[11px] font-medium leading-6 text-slate-500"
                style={{ left: month.x, width: month.width }}
                title={month.label}
              >
                {month.label}
              </div>
            ))}
          </div>
          <div className="relative h-6 border-b border-slate-200">
            {ticks.map((tick) => (
              <div
                key={tick.key}
                className="absolute top-0 h-6 truncate border-r border-slate-100 text-center text-[10px] leading-6 text-slate-400"
                style={{ left: tick.x, width: tick.width }}
              >
                {tick.label}
              </div>
            ))}
          </div>
        </div>

        <svg
          width={totalWidth}
          height={bodyHeight}
          className={dragging ? 'select-none' : undefined}
          role="img"
          aria-label="Timeline Gantt"
        >
          <defs>
            <marker id="gantt-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={ARROW_COLOR} />
            </marker>
            <marker id="gantt-arrow-critical" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={CRITICAL_COLOR} />
            </marker>
          </defs>

          {shadeRects.map((rect) => (
            <rect
              key={rect.day}
              x={rect.x}
              y={0}
              width={dayWidth}
              height={bodyHeight}
              fill={rect.fill}
            >
              <title>{`${rect.title}: ${rect.day}`}</title>
            </rect>
          ))}

          {rows.map((row, index) => (
            <line
              key={`grid-${row.task.id}`}
              x1={0}
              x2={totalWidth}
              y1={index * ROW_HEIGHT + ROW_HEIGHT}
              y2={index * ROW_HEIGHT + ROW_HEIGHT}
              stroke="#e2e8f0"
              strokeWidth={1}
            />
          ))}

          {todayX !== null ? (
            <line x1={todayX} x2={todayX} y1={0} y2={bodyHeight} stroke="#dc2626" strokeWidth={1.5} strokeDasharray="4 3">
              <title>Hari ini</title>
            </line>
          ) : null}

          {rows.map((row, index) => {
            const task = row.task;
            if (!task.scheduledStart || !task.scheduledEnd) return null;
            const x = xOf(range, task.scheduledStart, dayWidth);
            const width = Math.max(dayWidth, spanWidth(task.scheduledStart, task.scheduledEnd, dayWidth));
            const y = index * ROW_HEIGHT;
            const isCritical = highlightCritical && criticalIds.has(task.id);

            if (row.hasChildren) {
              const barY = y + ROW_HEIGHT / 2 - 4;
              return (
                <g
                  key={task.id}
                  className="cursor-pointer"
                  onClick={() => onOpenTask(task)}
                  data-testid={`gantt-summary-${task.id}`}
                >
                  <title>{`${task.name} (induk)`}</title>
                  <rect x={x} y={barY} width={width} height={8} rx={2} fill={task.color} />
                  <path d={`M ${x} ${barY} l 0 10 l 5 -5 z`} fill={task.color} />
                  <path d={`M ${x + width} ${barY} l 0 10 l -5 -5 z`} fill={task.color} />
                  {isCritical ? (
                    <rect x={x - 1} y={barY - 2} width={width + 2} height={12} rx={2} fill="none" stroke={CRITICAL_COLOR} strokeWidth={1.5} />
                  ) : null}
                </g>
              );
            }

            const barY = y + 8;
            const progressWidth = (width * Math.min(100, Math.max(0, task.progress))) / 100;
            return (
              <g
                key={task.id}
                className="cursor-grab"
                onPointerDown={(event) => onBarPointerDown(event, task, 'move')}
                data-testid={`gantt-bar-${task.id}`}
              >
                <title>{`${task.name}: ${task.scheduledStart} s/d ${task.scheduledEnd} (${task.durationDays} hari kerja, progres ${task.progress}%)`}</title>
                <rect x={x} y={barY} width={width} height={18} rx={3} fill={task.color} />
                {progressWidth > 0 ? (
                  <rect x={x} y={barY} width={progressWidth} height={18} rx={3} fill="#0f172a" opacity={0.32} />
                ) : null}
                {isCritical ? (
                  <rect x={x - 1.5} y={barY - 1.5} width={width + 3} height={21} rx={4} fill="none" stroke={CRITICAL_COLOR} strokeWidth={1.6} />
                ) : null}
                <text x={x + 5} y={barY + 13} fontSize={10} fill="#ffffff" className="pointer-events-none">
                  {width > 54 ? task.name.slice(0, Math.max(4, Math.floor(width / 6))) : ''}
                </text>
                <rect
                  x={x + width - 6}
                  y={barY}
                  width={6}
                  height={18}
                  fill="transparent"
                  className="cursor-ew-resize"
                  onPointerDown={(event) => onBarPointerDown(event, task, 'resize')}
                  data-testid={`gantt-resize-${task.id}`}
                />
              </g>
            );
          })}

          {dependencies.map((dependency) => {
            const fromIndex = rowIndexById.get(dependency.predecessorId);
            const toIndex = rowIndexById.get(dependency.successorId);
            if (fromIndex === undefined || toIndex === undefined) return null;
            const fromRow = rows[fromIndex];
            const toRow = rows[toIndex];
            const fromTask = fromRow.task;
            const toTask = toRow.task;
            if (!fromTask.scheduledStart || !fromTask.scheduledEnd) return null;
            if (!toTask.scheduledStart || !toTask.scheduledEnd) return null;

            const fromY = fromIndex * ROW_HEIGHT + ROW_HEIGHT / 2;
            const toY = toIndex * ROW_HEIGHT + ROW_HEIGHT / 2;
            const fromX =
              dependency.type === 'FS'
                ? xOf(range, fromTask.scheduledEnd, dayWidth) +
                  Math.max(dayWidth, spanWidth(fromTask.scheduledStart, fromTask.scheduledEnd, dayWidth))
                : xOf(range, fromTask.scheduledStart, dayWidth);
            const toX = xOf(range, toTask.scheduledStart, dayWidth);

            const isCritical = highlightCritical && criticalIds.has(dependency.predecessorId) && criticalIds.has(dependency.successorId);
            const path = dependencyPath({ x: fromX, y: fromY }, { x: toX, y: toY }, dependency.type);

            return (
              <path
                key={dependency.id}
                d={path}
                fill="none"
                stroke={isCritical ? CRITICAL_COLOR : ARROW_COLOR}
                strokeWidth={1.4}
                markerEnd={isCritical ? 'url(#gantt-arrow-critical)' : 'url(#gantt-arrow)'}
                data-testid={`gantt-dependency-${dependency.id}`}
              >
                <title>{`${dependency.type}${dependency.lagDays !== 0 ? ` lag ${dependency.lagDays}` : ''}`}</title>
              </path>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
