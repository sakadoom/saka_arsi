import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { todayISODate, type ProjectSnapshot, type Task } from 'shared';
import { errorMessage } from '../api/client';
import { tasksApi } from '../api/projects';
import { GanttView } from '../components/gantt/GanttView';
import { TaskDialog } from '../components/tasks/TaskDialog';
import { ZOOM_LABEL, ZOOM_LEVELS, type ZoomLevel } from '../components/gantt/timeline';
import { Button, Card, EmptyState, ErrorState, Spinner } from '../components/ui';
import { useToast } from '../components/ui/Toast';
import { projectKeys, useAnalysis, useProject } from '../hooks/useProject';

export function GanttPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const { data, isPending, isError, error, refetch } = useProject(projectId);
  const [zoom, setZoom] = useState<ZoomLevel>('week');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [highlightCritical, setHighlightCritical] = useState(false);
  const [scrollRequest, setScrollRequest] = useState<{ date: string; token: number } | null>(null);
  const [dialog, setDialog] = useState<{ open: boolean; task: Task | null; parentId: string | null }>({
    open: false,
    task: null,
    parentId: null,
  });

  const analysis = useAnalysis(projectId, highlightCritical);

  const criticalIds = useMemo(
    () => new Set((analysis.data?.cpm.tasks ?? []).filter((item) => item.isCritical).map((item) => item.id)),
    [analysis.data],
  );

  const invalidate = useCallback(() => {
    if (!projectId) return;
    void queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) });
    void queryClient.invalidateQueries({ queryKey: projectKeys.analysis(projectId) });
  }, [projectId, queryClient]);

  const handleCommit = useCallback(
    async (taskId: string, body: { startDate?: string; durationDays?: number }, clamped: boolean) => {
      if (!projectId) return;
      try {
        const response = await tasksApi.update(taskId, body);
        queryClient.setQueryData<ProjectSnapshot>(projectKeys.detail(projectId), (previous) =>
          previous ? { ...previous, tasks: response.tasks } : previous,
        );
        void queryClient.invalidateQueries({ queryKey: projectKeys.analysis(projectId) });
        if (clamped) {
          notify(
            'Bar dikembalikan ke batas predecessor agar dependensi tetap terpenuhi.',
            'info',
          );
        } else {
          notify('Jadwal diperbarui.');
        }
      } catch (commitError) {
        notify(errorMessage(commitError), 'error');
        invalidate();
      }
    },
    [projectId, queryClient, notify, invalidate],
  );

  const toggleCollapse = useCallback((taskId: string) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  }, []);

  const goToToday = useCallback(() => {
    if (!data) return;
    const today = todayISODate();
    if (today < data.project.startDate) {
      notify('Hari ini berada sebelum tanggal mulai proyek.', 'info');
    }
    setScrollRequest({ date: today, token: Date.now() });
  }, [data, notify]);

  if (isPending) return <Spinner label="Memuat Gantt..." />;
  if (isError) return <ErrorState message={(error as Error).message} onRetry={() => void refetch()} />;

  const { project, tasks, dependencies, assignments, resources, holidays } = data;

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex overflow-hidden rounded-md border border-slate-300">
              {ZOOM_LEVELS.map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setZoom(level)}
                  className={`px-2.5 py-1.5 text-xs font-medium transition ${
                    zoom === level ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {ZOOM_LABEL[level]}
                </button>
              ))}
            </div>

            <Button variant="secondary" size="sm" onClick={goToToday}>
              Hari ini
            </Button>

            <label className="flex items-center gap-1.5 text-xs text-slate-600">
              <input
                type="checkbox"
                className="h-3.5 w-3.5 accent-brand-600"
                checked={highlightCritical}
                onChange={(event) => setHighlightCritical(event.target.checked)}
              />
              Sorot jalur kritis
            </label>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                setCollapsed((current) =>
                  current.size > 0
                    ? new Set()
                    : new Set(tasks.filter((task) => tasks.some((item) => item.parentId === task.id)).map((task) => task.id)),
                )
              }
            >
              {collapsed.size > 0 ? 'Buka semua' : 'Lipat semua'}
            </Button>
            <Button onClick={() => setDialog({ open: true, task: null, parentId: null })}>
              + Tugas Baru
            </Button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
          <span className="flex items-center gap-1.5">
            <svg width="34" height="10" aria-hidden="true">
              <path d="M0 5 H34" stroke="#94a3b8" strokeWidth="1.4" markerEnd="url(#legend-arrow)" />
              <defs>
                <marker id="legend-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#94a3b8" />
                </marker>
              </defs>
            </svg>
            FS: ujung kanan pred ke ujung kiri penerus
          </span>
          <span className="flex items-center gap-1.5">
            <svg width="34" height="10" aria-hidden="true">
              <path d="M0 5 H34" stroke="#94a3b8" strokeWidth="1.4" markerEnd="url(#legend-arrow2)" />
              <defs>
                <marker id="legend-arrow2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#94a3b8" />
                </marker>
              </defs>
            </svg>
            SS: ujung kiri pred ke ujung kiri penerus
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-slate-200" /> Akhir pekan
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-red-200" /> Hari libur
          </span>
          {highlightCritical ? (
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-4 rounded-sm border border-red-600" /> Tugas kritis
            </span>
          ) : null}
        </div>
      </Card>

      {tasks.length === 0 ? (
        <EmptyState
          title="Belum ada tugas"
          description="Tambahkan tugas pertama, lalu atur durasi, dependensi, dan penanggung jawabnya."
        />
      ) : (
        <GanttView
          project={project}
          tasks={tasks}
          dependencies={dependencies}
          assignments={assignments}
          resources={resources}
          holidays={holidays}
          zoom={zoom}
          highlightCritical={highlightCritical}
          criticalIds={criticalIds}
          collapsed={collapsed}
          onToggleCollapse={toggleCollapse}
          onOpenTask={(task) => setDialog({ open: true, task, parentId: null })}
          onCommit={handleCommit}
          scrollRequest={scrollRequest}
        />
      )}

      <TaskDialog
        open={dialog.open}
        onClose={() => setDialog({ open: false, task: null, parentId: null })}
        projectId={project.id}
        task={dialog.task}
        tasks={tasks}
        dependencies={dependencies}
        resources={resources}
        assignments={assignments}
        defaultParentId={dialog.parentId}
        onSaved={invalidate}
      />
    </div>
  );
}
