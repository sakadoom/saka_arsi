import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo, useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { z } from 'zod';
import {
  DEPENDENCY_TYPES,
  DEPENDENCY_TYPE_LABEL,
  PRIORITIES,
  PRIORITY_LABEL,
  buildChildrenMap,
  findLeafTasks,
  taskCreateSchema,
  taskDepth,
  todayISODate,
  type Assignment,
  type Dependency,
  type DependencyType,
  type Resource,
  type Task,
} from 'shared';
import {
  assignmentsApi,
  dependenciesApi,
  tasksApi,
} from '../../api/projects';
import { errorMessage } from '../../api/client';
import { Badge, Button, Field, Input, Modal, Select, Textarea } from '../ui';

type FormValues = z.input<typeof taskCreateSchema>;
type FormOutput = z.output<typeof taskCreateSchema>;

interface PredecessorRow {
  dependencyId?: string;
  predecessorId: string;
  type: DependencyType;
  lagDays: number;
}

interface AllocationRow {
  assignmentId?: string;
  resourceId: string;
  allocationPercent: number;
}

interface TaskDialogProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  task: Task | null;
  tasks: Task[];
  dependencies: Dependency[];
  resources: Resource[];
  assignments: Assignment[];
  defaultParentId?: string | null;
  onSaved: () => void;
}

function descendantIds(tasks: Task[], rootId: string): Set<string> {
  const childrenMap = buildChildrenMap(tasks);
  const result = new Set<string>();
  const stack = [...(childrenMap.get(rootId) ?? [])];
  while (stack.length > 0) {
    const current = stack.pop() as Task;
    if (result.has(current.id)) continue;
    result.add(current.id);
    stack.push(...(childrenMap.get(current.id) ?? []));
  }
  return result;
}

function subtreeHeight(tasks: Task[], rootId: string): number {
  const childrenMap = buildChildrenMap(tasks);
  const height = (id: string, seen: Set<string>): number => {
    if (seen.has(id)) return 0;
    seen.add(id);
    const children = childrenMap.get(id) ?? [];
    if (children.length === 0) return 0;
    return 1 + Math.max(...children.map((child) => height(child.id, seen)));
  };
  return height(rootId, new Set());
}

export function TaskDialog({
  open,
  onClose,
  projectId,
  task,
  tasks,
  dependencies,
  resources,
  assignments,
  defaultParentId = null,
  onSaved,
}: TaskDialogProps) {
  const isSummary = useMemo(
    () => (task ? tasks.some((item) => item.parentId === task.id) : false),
    [task, tasks],
  );

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<FormValues, unknown, FormOutput>({
    // Cast hanya untuk tipe: @hookform/resolvers dan react-hook-form membawa
    // identitas tipe ResolverResult yang berbeda pada resolusi modul ini.
    resolver: zodResolver(taskCreateSchema) as unknown as Resolver<FormValues, unknown, FormOutput>,
    defaultValues: {
      name: '',
      description: '',
      parentId: defaultParentId,
      durationDays: 1,
      startDate: todayISODate(),
      priority: 'MEDIUM',
      color: '#6366f1',
      progress: 0,
      optimisticDays: null,
      pessimisticDays: null,
    },
  });

  const [predecessorRows, setPredecessorRows] = useState<PredecessorRow[]>([]);
  const [allocationRows, setAllocationRows] = useState<AllocationRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorText(null);

    if (task) {
      reset({
        name: task.name,
        description: task.description ?? '',
        parentId: task.parentId,
        durationDays: task.durationDays,
        startDate: task.startDate,
        priority: task.priority,
        color: task.color,
        progress: task.progress,
        optimisticDays: task.optimisticDays,
        pessimisticDays: task.pessimisticDays,
      });
      setPredecessorRows(
        dependencies
          .filter((dependency) => dependency.successorId === task.id)
          .map((dependency) => ({
            dependencyId: dependency.id,
            predecessorId: dependency.predecessorId,
            type: dependency.type,
            lagDays: dependency.lagDays,
          })),
      );
      setAllocationRows(
        assignments
          .filter((assignment) => assignment.taskId === task.id)
          .map((assignment) => ({
            assignmentId: assignment.id,
            resourceId: assignment.resourceId,
            allocationPercent: assignment.allocationPercent,
          })),
      );
    } else {
      reset({
        name: '',
        description: '',
        parentId: defaultParentId,
        durationDays: 1,
        startDate: todayISODate(),
        priority: 'MEDIUM',
        color: '#6366f1',
        progress: 0,
        optimisticDays: null,
        pessimisticDays: null,
      });
      setPredecessorRows([]);
      setAllocationRows([]);
    }
  }, [open, task, dependencies, assignments, reset, defaultParentId]);

  const excluded = useMemo(() => (task ? descendantIds(tasks, task.id) : new Set<string>()), [task, tasks]);
  const currentHeight = useMemo(() => (task ? subtreeHeight(tasks, task.id) : 0), [task, tasks]);

  const parentOptions = useMemo(
    () =>
      tasks.filter(
        (candidate) =>
          candidate.id !== task?.id &&
          !excluded.has(candidate.id) &&
          taskDepth(tasks, candidate.id) + 1 + currentHeight <= 2,
      ),
    [tasks, task?.id, excluded, currentHeight],
  );

  const predecessorOptions = useMemo(
    () => findLeafTasks(tasks).filter((candidate) => candidate.id !== task?.id),
    [tasks, task?.id],
  );

  const taskNameById = useMemo(() => new Map(tasks.map((item) => [item.id, item.name])), [tasks]);
  const color = watch('color');

  const onSubmit = handleSubmit(async (values) => {
    setSaving(true);
    setErrorText(null);
    try {
      let taskId = task?.id ?? null;

      if (task) {
        const body = isSummary
          ? {
              name: values.name,
              description: values.description ?? null,
              color: values.color,
              priority: values.priority,
            }
          : {
              name: values.name,
              description: values.description ?? null,
              durationDays: values.durationDays,
              startDate: values.startDate,
              priority: values.priority,
              color: values.color,
              progress: values.progress,
              optimisticDays: values.optimisticDays ?? null,
              pessimisticDays: values.pessimisticDays ?? null,
            };
        await tasksApi.update(task.id, body);
      } else {
        const created = await tasksApi.create(projectId, {
          name: values.name,
          description: values.description ?? null,
          parentId: values.parentId ?? null,
          durationDays: values.durationDays,
          startDate: values.startDate,
          priority: values.priority,
          color: values.color,
          progress: values.progress,
          optimisticDays: values.optimisticDays ?? null,
          pessimisticDays: values.pessimisticDays ?? null,
        });
        taskId = created.taskId ?? null;
      }

      if (taskId && !isSummary) {
        const existingDependencies = dependencies.filter((dependency) => dependency.successorId === taskId);
        for (const row of predecessorRows) {
          if (row.dependencyId) {
            const original = existingDependencies.find((item) => item.id === row.dependencyId);
            if (original && (original.type !== row.type || original.lagDays !== row.lagDays)) {
              await dependenciesApi.update(row.dependencyId, { type: row.type, lagDays: row.lagDays });
            }
          } else {
            await dependenciesApi.create(taskId, {
              predecessorId: row.predecessorId,
              type: row.type,
              lagDays: row.lagDays,
            });
          }
        }
        for (const original of existingDependencies) {
          if (!predecessorRows.some((row) => row.dependencyId === original.id)) {
            await dependenciesApi.remove(original.id);
          }
        }

        const existingAssignments = assignments.filter((assignment) => assignment.taskId === taskId);
        for (const row of allocationRows) {
          if (row.assignmentId) {
            const original = existingAssignments.find((item) => item.id === row.assignmentId);
            if (original && original.allocationPercent !== row.allocationPercent) {
              await assignmentsApi.update(row.assignmentId, {
                allocationPercent: row.allocationPercent,
              });
            }
          } else {
            await assignmentsApi.create(taskId, {
              resourceId: row.resourceId,
              allocationPercent: row.allocationPercent,
            });
          }
        }
        for (const original of existingAssignments) {
          if (!allocationRows.some((row) => row.assignmentId === original.id)) {
            await assignmentsApi.remove(original.id);
          }
        }
      }

      onSaved();
      onClose();
    } catch (error) {
      setErrorText(errorMessage(error));
    } finally {
      setSaving(false);
    }
  });

  const handleDelete = async () => {
    if (!task) return;
    setSaving(true);
    setErrorText(null);
    try {
      await tasksApi.remove(task.id);
      onSaved();
      onClose();
    } catch (error) {
      setErrorText(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      size="lg"
      title={task ? (isSummary ? `Ubah Tugas Induk: ${task.name}` : `Ubah Tugas: ${task.name}`) : 'Tugas Baru'}
      onClose={onClose}
      footer={
        <>
          {task ? (
            <Button variant="danger" onClick={() => void handleDelete()} disabled={saving}>
              Hapus
            </Button>
          ) : null}
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Batal
          </Button>
          <Button onClick={() => void onSubmit()} disabled={saving}>
            {saving ? 'Menyimpan...' : 'Simpan'}
          </Button>
        </>
      }
    >
      <form className="grid grid-cols-1 gap-4 md:grid-cols-2" onSubmit={onSubmit} noValidate>
        <div className="space-y-3">
          <Field label="Nama tugas" htmlFor="task-name" error={errors.name?.message}>
            <Input id="task-name" {...register('name')} />
          </Field>
          <Field label="Deskripsi" htmlFor="task-description" error={errors.description?.message}>
            <Textarea id="task-description" {...register('description')} />
          </Field>
          <Field label="Tugas induk" htmlFor="task-parent" error={errors.parentId?.message}>
            <Select id="task-parent" {...register('parentId')}>
              <option value="">(tanpa induk)</option>
              {parentOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </Select>
          </Field>

          {isSummary ? (
            <p className="rounded border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-700">
              Ini tugas induk. Durasi, tanggal, dan progres dihitung otomatis dari anak-anaknya dan
              tidak bisa diubah manual.
            </p>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            <Field label="Durasi (hari kerja)" htmlFor="task-duration" error={errors.durationDays?.message}>
              <Input
                id="task-duration"
                type="number"
                min={1}
                disabled={isSummary}
                {...register('durationDays', { setValueAs: (value) => (value === '' ? undefined : Number(value)) })}
              />
            </Field>
            <Field label="Mulai paling awal" htmlFor="task-start" error={errors.startDate?.message}>
              <Input id="task-start" type="date" disabled={isSummary} {...register('startDate')} />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Prioritas" htmlFor="task-priority" error={errors.priority?.message}>
              <Select id="task-priority" {...register('priority')}>
                {PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {PRIORITY_LABEL[priority]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Warna indikator" htmlFor="task-color" error={errors.color?.message}>
              <div className="flex items-center gap-2">
                <input
                  id="task-color"
                  type="color"
                  className="h-9 w-12 cursor-pointer rounded border border-slate-300"
                  {...register('color')}
                />
                <span className="font-mono text-xs text-slate-500">{color}</span>
              </div>
            </Field>
          </div>

          <Field
            label="Progres (%)"
            htmlFor="task-progress"
            error={errors.progress?.message}
            hint={isSummary ? 'Dihitung otomatis dari anak (rata-rata berbobot durasi).' : undefined}
          >
            <Input
              id="task-progress"
              type="number"
              min={0}
              max={100}
              disabled={isSummary}
              {...register('progress', { setValueAs: (value) => (value === '' ? undefined : Number(value)) })}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Estimasi optimistis" htmlFor="task-optimistic" error={errors.optimisticDays?.message} hint="Opsional, untuk PERT">
              <Input
                id="task-optimistic"
                type="number"
                min={0}
                {...register('optimisticDays', {
                  setValueAs: (value) => (value === '' || value === null ? null : Number(value)),
                })}
              />
            </Field>
            <Field label="Estimasi pesimistis" htmlFor="task-pessimistic" error={errors.pessimisticDays?.message} hint="Opsional, untuk PERT">
              <Input
                id="task-pessimistic"
                type="number"
                min={0}
                {...register('pessimisticDays', {
                  setValueAs: (value) => (value === '' || value === null ? null : Number(value)),
                })}
              />
            </Field>
          </div>
        </div>

        <div className="space-y-4">
          <section className="rounded-lg border border-slate-200 p-3">
            <header className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-700">Predecessor</h3>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isSummary || predecessorOptions.length === 0}
                onClick={() =>
                  setPredecessorRows((rows) => [
                    ...rows,
                    { predecessorId: predecessorOptions[0]?.id ?? '', type: 'FS', lagDays: 0 },
                  ])
                }
              >
                + Tambah
              </Button>
            </header>
            {isSummary ? (
              <p className="text-[11px] text-slate-500">
                Hanya tugas daun yang boleh punya dependensi.
              </p>
            ) : predecessorRows.length === 0 ? (
              <p className="text-[11px] text-slate-500">Belum ada predecessor.</p>
            ) : (
              <ul className="space-y-2">
                {predecessorRows.map((row, index) => (
                  <li key={`${row.dependencyId ?? 'baru'}-${index}`} className="flex flex-wrap items-end gap-2">
                    <Select
                      aria-label="Tugas pendahulu"
                      className="min-w-[140px] flex-1"
                      value={row.predecessorId}
                      onChange={(event) =>
                        setPredecessorRows((rows) =>
                          rows.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, predecessorId: event.target.value } : item,
                          ),
                        )
                      }
                    >
                      {predecessorOptions.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.name}
                        </option>
                      ))}
                    </Select>
                    <Select
                      aria-label="Tipe dependensi"
                      className="w-24"
                      value={row.type}
                      onChange={(event) =>
                        setPredecessorRows((rows) =>
                          rows.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, type: event.target.value as DependencyType } : item,
                          ),
                        )
                      }
                    >
                      {DEPENDENCY_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {DEPENDENCY_TYPE_LABEL[type].split(' ')[0]}
                        </option>
                      ))}
                    </Select>
                    <Input
                      aria-label="Lag hari kerja"
                      className="w-20"
                      type="number"
                      value={row.lagDays}
                      onChange={(event) =>
                        setPredecessorRows((rows) =>
                          rows.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, lagDays: Number(event.target.value) } : item,
                          ),
                        )
                      }
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setPredecessorRows((rows) => rows.filter((_, i) => i !== index))}
                    >
                      Hapus
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            {task ? (
              <p className="mt-2 text-[11px] text-slate-400">
                Tugas ini: {taskNameById.get(task.id) ?? task.name}
              </p>
            ) : null}
          </section>

          <section className="rounded-lg border border-slate-200 p-3">
            <header className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-700">Penanggung jawab</h3>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isSummary || resources.length === 0}
                onClick={() =>
                  setAllocationRows((rows) => [
                    ...rows,
                    { resourceId: resources[0]?.id ?? '', allocationPercent: 100 },
                  ])
                }
              >
                + Tambah
              </Button>
            </header>
            {isSummary ? (
              <p className="text-[11px] text-slate-500">Hanya tugas daun yang bisa dialokasikan.</p>
            ) : resources.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                Belum ada anggota tim. Tambahkan di halaman Tim.
              </p>
            ) : allocationRows.length === 0 ? (
              <p className="text-[11px] text-slate-500">Belum ada alokasi.</p>
            ) : (
              <ul className="space-y-2">
                {allocationRows.map((row, index) => (
                  <li key={`${row.assignmentId ?? 'baru'}-${index}`} className="flex flex-wrap items-end gap-2">
                    <Select
                      aria-label="Anggota tim"
                      className="min-w-[140px] flex-1"
                      value={row.resourceId}
                      onChange={(event) =>
                        setAllocationRows((rows) =>
                          rows.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, resourceId: event.target.value } : item,
                          ),
                        )
                      }
                    >
                      {resources.map((resource) => (
                        <option key={resource.id} value={resource.id}>
                          {resource.name} - {resource.role}
                        </option>
                      ))}
                    </Select>
                    <Input
                      aria-label="Persen alokasi"
                      className="w-20"
                      type="number"
                      min={1}
                      max={100}
                      value={row.allocationPercent}
                      onChange={(event) =>
                        setAllocationRows((rows) =>
                          rows.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, allocationPercent: Number(event.target.value) }
                              : item,
                          ),
                        )
                      }
                    />
                    <span className="pb-2 text-[11px] text-slate-400">%</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setAllocationRows((rows) => rows.filter((_, i) => i !== index))}
                    >
                      Hapus
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-500">
            <p className="mb-1 font-medium text-slate-600">Catatan</p>
            <p>
              Tanggal mulai maksimum bertindak sebagai batas 'mulai paling awal'. Jadwal sebenarnya
              dihitung dari durasi, dependensi, dan kalender proyek.
            </p>
            {task ? (
              <p className="mt-2">
                Jadwal saat ini:{' '}
                <Badge tone="blue">
                  {task.scheduledStart ?? '-'} s/d {task.scheduledEnd ?? '-'}
                </Badge>
              </p>
            ) : null}
          </div>

          {errorText ? (
            <p role="alert" className="rounded border border-red-200 bg-red-50 px-2.5 py-2 text-xs text-red-700">
              {errorText}
            </p>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}
