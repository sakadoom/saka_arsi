import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useParams } from 'react-router-dom';
import { formatIDR, formatISODateID, resourceCreateSchema, type ResourceCreateInput } from 'shared';
import { errorMessage } from '../api/client';
import { resourcesApi } from '../api/projects';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Modal,
  Spinner,
} from '../components/ui';
import { useToast } from '../components/ui/Toast';
import { projectKeys, useAnalysis, useResourceLoad } from '../hooks/useProject';

export function TeamPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const { data: resources, isPending, isError, error, refetch } = useResourceLoad(projectId);
  const analysis = useAnalysis(projectId);

  const [dialog, setDialog] = useState<{ open: boolean; resourceId: string | null }>({
    open: false,
    resourceId: null,
  });
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ResourceCreateInput>({
    resolver: zodResolver(resourceCreateSchema),
    defaultValues: { name: '', email: '', role: '', salary: 0 },
  });

  const current = resources?.find((item) => item.resourceId === dialog.resourceId) ?? null;

  const invalidate = () => {
    if (!projectId) return;
    void queryClient.invalidateQueries({ queryKey: projectKeys.resources(projectId) });
    void queryClient.invalidateQueries({ queryKey: projectKeys.analysis(projectId) });
  };

  const saveResource = useMutation({
    mutationFn: async (values: ResourceCreateInput) => {
      if (!projectId) throw new Error('Proyek belum dipilih.');
      if (dialog.resourceId) {
        return resourcesApi.update(dialog.resourceId, values);
      }
      return resourcesApi.create(projectId, values);
    },
    onSuccess: () => {
      invalidate();
      notify('Data anggota tim disimpan.');
      setDialog({ open: false, resourceId: null });
      reset();
    },
    onError: (mutationError) => notify(errorMessage(mutationError), 'error'),
  });

  const removeResource = useMutation({
    mutationFn: (resourceId: string) => resourcesApi.remove(resourceId),
    onSuccess: () => {
      invalidate();
      notify('Anggota tim dihapus.');
      setDeleteTarget(null);
    },
    onError: (mutationError) => notify(errorMessage(mutationError), 'error'),
  });

  const openCreate = () => {
    reset({ name: '', email: '', role: '', salary: 0 });
    setDialog({ open: true, resourceId: null });
  };

  const openEdit = (resourceId: string) => {
    const row = resources?.find((item) => item.resourceId === resourceId);
    if (!row) return;
    reset({ name: row.name, email: row.email, role: row.role, salary: row.salary });
    setDialog({ open: true, resourceId });
  };

  const onSubmit = handleSubmit((values) => saveResource.mutate(values));

  if (isPending) return <Spinner label="Memuat tim..." />;
  if (isError) return <ErrorState message={(error as Error).message} onRetry={() => void refetch()} />;

  const overallocations = analysis.data?.overallocations ?? [];

  return (
    <div className="space-y-4">
      <Card
        title="Anggota Tim"
        actions={
          <Button size="sm" onClick={openCreate}>
            + Anggota
          </Button>
        }
      >
        {resources.length === 0 ? (
          <EmptyState title="Belum ada anggota tim" description="Tambahkan anggota untuk mulai mengalokasikan tugas." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="px-2 py-2">Nama</th>
                  <th className="px-2 py-2">Email</th>
                  <th className="px-2 py-2">Peran</th>
                  <th className="px-2 py-2 text-right">Gaji / bulan</th>
                  <th className="px-2 py-2 text-right">Tarif harian</th>
                  <th className="px-2 py-2">Tugas dialokasikan</th>
                  <th className="px-2 py-2 text-right">Total biaya</th>
                  <th className="px-2 py-2 text-right">Puncak alokasi</th>
                  <th className="px-2 py-2" />
                </tr>
              </thead>
              <tbody>
                {resources.map((row) => (
                  <tr key={row.resourceId} className="border-b border-slate-100 align-top">
                    <td className="px-2 py-2 font-medium text-slate-800">{row.name}</td>
                    <td className="px-2 py-2 text-slate-600">{row.email}</td>
                    <td className="px-2 py-2 text-slate-600">{row.role}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-slate-600">{formatIDR(row.salary)}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-slate-600">
                      {formatIDR(row.dailyRate)}
                    </td>
                    <td className="px-2 py-2">
                      {row.assignments.length === 0 ? (
                        <span className="text-slate-400">-</span>
                      ) : (
                        <ul className="space-y-0.5">
                          {row.assignments.map((assignment) => (
                            <li key={assignment.taskId} className="text-slate-600">
                              {assignment.taskName}{' '}
                              <span className="text-slate-400">({assignment.allocationPercent}%)</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums font-medium text-slate-800">
                      {formatIDR(row.totalCost)}
                    </td>
                    <td className="px-2 py-2 text-right">
                      <Badge tone={row.peakAllocationPercent > 100 ? 'red' : 'green'}>
                        {row.peakAllocationPercent}%
                      </Badge>
                    </td>
                    <td className="px-2 py-2 text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="sm" onClick={() => openEdit(row.resourceId)}>
                          Ubah
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeleteTarget({ id: row.resourceId, name: row.name })}
                        >
                          Hapus
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Peringatan Over-alokasi">
        {overallocations.length === 0 ? (
          <p className="text-xs text-slate-500">
            Tidak ada anggota tim yang alokasinya melebihi 100% pada satu hari kerja.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {overallocations.map((warning) => (
              <li
                key={`${warning.resourceId}-${warning.date}`}
                className="rounded border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-800"
              >
                <span className="font-medium">{warning.resourceName}</span> dialokasikan{' '}
                <span className="font-medium">{warning.totalPercent}%</span> pada{' '}
                {formatISODateID(warning.date)} (lebih dari 100%).
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Modal
        open={dialog.open}
        title={dialog.resourceId ? 'Ubah Anggota Tim' : 'Anggota Tim Baru'}
        onClose={() => setDialog({ open: false, resourceId: null })}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog({ open: false, resourceId: null })}>
              Batal
            </Button>
            <Button onClick={() => void onSubmit()} disabled={isSubmitting || saveResource.isPending}>
              {saveResource.isPending ? 'Menyimpan...' : 'Simpan'}
            </Button>
          </>
        }
      >
        <form className="space-y-3" onSubmit={onSubmit} noValidate>
          <Field label="Nama" htmlFor="resource-name" error={errors.name?.message}>
            <Input id="resource-name" {...register('name')} />
          </Field>
          <Field label="Email" htmlFor="resource-email" error={errors.email?.message}>
            <Input id="resource-email" type="email" {...register('email')} />
          </Field>
          <Field label="Peran" htmlFor="resource-role" error={errors.role?.message}>
            <Input id="resource-role" {...register('role')} />
          </Field>
          <Field
            label="Gaji per bulan (rupiah)"
            htmlFor="resource-salary"
            error={errors.salary?.message}
            hint="Tarif harian = gaji / 22 hari kerja."
          >
            <Input
              id="resource-salary"
              type="number"
              min={0}
              step={100000}
              {...register('salary', { setValueAs: (value) => (value === '' ? 0 : Number(value)) })}
            />
          </Field>
          {current ? (
            <p className="text-[11px] text-slate-500">
              Total biaya saat ini: {formatIDR(current.totalCost)} pada {current.assignments.length} tugas.
            </p>
          ) : null}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus anggota tim"
        message={`Anggota "${deleteTarget?.name ?? ''}" akan dihapus beserta seluruh alokasinya.`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && removeResource.mutate(deleteTarget.id)}
        busy={removeResource.isPending}
      />
    </div>
  );
}
