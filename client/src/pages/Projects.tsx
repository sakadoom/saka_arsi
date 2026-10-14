import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import {
  DEFAULT_WEEKEND_DAYS,
  formatISODateID,
  projectCreateSchema,
  todayISODate,
  type ProjectCreateInput,
} from 'shared';
import { projectsApi } from '../api/projects';
import { errorMessage } from '../api/client';
import { AppLayout } from '../components/layout/AppLayout';
import { WeekendPicker } from '../components/calendar/WeekendPicker';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Modal,
  Spinner,
  Textarea,
} from '../components/ui';
import { useToast } from '../components/ui/Toast';
import { projectKeys, useProjects } from '../hooks/useProject';

export function ProjectsPage() {
  const { data: projects, isPending, isError, error, refetch } = useProjects();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProjectCreateInput>({
    resolver: zodResolver(projectCreateSchema),
    defaultValues: {
      name: '',
      description: '',
      startDate: todayISODate(),
      weekendDays: [...DEFAULT_WEEKEND_DAYS],
    },
  });

  const createProject = useMutation({
    mutationFn: (values: ProjectCreateInput) =>
      projectsApi.create({
        name: values.name,
        description: values.description ?? null,
        startDate: values.startDate,
        weekendDays: values.weekendDays ?? [...DEFAULT_WEEKEND_DAYS],
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.list });
      notify('Proyek berhasil dibuat.');
      setDialogOpen(false);
      reset();
    },
    onError: (mutationError) => notify(errorMessage(mutationError), 'error'),
  });

  const removeProject = useMutation({
    mutationFn: (projectId: string) => projectsApi.remove(projectId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.list });
      notify('Proyek dihapus.');
      setDeleteTarget(null);
    },
    onError: (mutationError) => notify(errorMessage(mutationError), 'error'),
  });

  const onSubmit = handleSubmit((values) => createProject.mutate(values));

  return (
    <AppLayout>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Daftar Proyek</h1>
          <p className="text-xs text-slate-500">Pilih proyek untuk membuka Gantt Chart.</p>
        </div>
        <Button onClick={() => setDialogOpen(true)}>+ Proyek Baru</Button>
      </div>

      {isPending ? (
        <Spinner label="Memuat proyek..." />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => void refetch()} />
      ) : projects.length === 0 ? (
        <EmptyState
          title="Belum ada proyek"
          description="Buat proyek pertama Anda untuk mulai menyusun jadwal."
        />
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <li key={project.id} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
              <Link
                to={`/projects/${project.id}/gantt`}
                className="text-sm font-semibold text-slate-900 hover:text-brand-700"
              >
                {project.name}
              </Link>
              <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                {project.description || 'Tanpa deskripsi'}
              </p>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-[11px] text-slate-500">
                <div>
                  <dt>Mulai</dt>
                  <dd className="font-medium text-slate-700">{formatISODateID(project.startDate)}</dd>
                </div>
                <div>
                  <dt>Tugas</dt>
                  <dd className="font-medium text-slate-700">{project.taskCount}</dd>
                </div>
                <div>
                  <dt>Anggota</dt>
                  <dd className="font-medium text-slate-700">{project.resourceCount}</dd>
                </div>
              </dl>
              <div className="mt-3 flex items-center gap-2">
                <Link
                  to={`/projects/${project.id}/gantt`}
                  className="rounded-md bg-brand-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-brand-700"
                >
                  Buka Gantt
                </Link>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setDeleteTarget({ id: project.id, name: project.name })}
                >
                  Hapus
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={dialogOpen}
        title="Proyek Baru"
        onClose={() => setDialogOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialogOpen(false)}>
              Batal
            </Button>
            <Button onClick={() => void onSubmit()} disabled={isSubmitting || createProject.isPending}>
              {createProject.isPending ? 'Menyimpan...' : 'Simpan'}
            </Button>
          </>
        }
      >
        <form className="space-y-3" onSubmit={onSubmit} noValidate>
          <Field label="Nama proyek" htmlFor="project-name" error={errors.name?.message}>
            <Input id="project-name" {...register('name')} />
          </Field>
          <Field label="Deskripsi (opsional)" htmlFor="project-description" error={errors.description?.message}>
            <Textarea id="project-description" {...register('description')} />
          </Field>
          <Field label="Tanggal mulai" htmlFor="project-start" error={errors.startDate?.message}>
            <Input id="project-start" type="date" {...register('startDate')} />
          </Field>
          <Controller
            control={control}
            name="weekendDays"
            render={({ field }) => (
              <WeekendPicker value={field.value ?? []} onChange={field.onChange} />
            )}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus proyek"
        message={`Proyek "${deleteTarget?.name ?? ''}" beserta seluruh tugas, dependensi, dan anggotanya akan dihapus permanen.`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && removeProject.mutate(deleteTarget.id)}
        busy={removeProject.isPending}
      />
    </AppLayout>
  );
}
