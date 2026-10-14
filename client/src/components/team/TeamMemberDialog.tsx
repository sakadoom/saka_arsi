import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { formatIDR, resourceCreateSchema, type ResourceCreateInput } from 'shared';
import { errorMessage } from '../../api/client';
import { resourcesApi, type ResourceLoadRow } from '../../api/projects';
import { projectKeys } from '../../hooks/useProject';
import { Button, Field, Input, Modal } from '../ui';
import { useToast } from '../ui/Toast';

interface TeamMemberDialogProps {
  open: boolean;
  projectId: string;
  /** Baris yang sedang diubah, atau null untuk menambah anggota baru. */
  member: ResourceLoadRow | null;
  onClose: () => void;
}

export function TeamMemberDialog({ open, projectId, member, onClose }: TeamMemberDialogProps) {
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ResourceCreateInput>({
    resolver: zodResolver(resourceCreateSchema) as unknown as Resolver<ResourceCreateInput>,
    defaultValues: { name: '', email: '', role: '', salary: 0 },
  });

  useEffect(() => {
    if (!open) return;
    reset(
      member
        ? { name: member.name, email: member.email, role: member.role, salary: member.salary }
        : { name: '', email: '', role: '', salary: 0 },
    );
  }, [open, member, reset]);

  const saveMember = useMutation({
    mutationFn: async (values: ResourceCreateInput) =>
      member
        ? resourcesApi.update(member.resourceId, values)
        : resourcesApi.create(projectId, values),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.resources(projectId) });
      void queryClient.invalidateQueries({ queryKey: projectKeys.analysis(projectId) });
      notify(member ? 'Data anggota tim diperbarui.' : 'Anggota tim ditambahkan.');
      onClose();
    },
    onError: (error) => notify(errorMessage(error), 'error'),
  });

  const onSubmit = handleSubmit((values) => saveMember.mutate(values));

  return (
    <Modal
      open={open}
      title={member ? `Ubah Anggota: ${member.name}` : 'Anggota Tim Baru'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saveMember.isPending}>
            Batal
          </Button>
          <Button onClick={() => void onSubmit()} disabled={saveMember.isPending}>
            {saveMember.isPending ? 'Menyimpan...' : 'Simpan'}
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
        {member ? (
          <p className="text-[11px] text-slate-500">
            Total biaya saat ini: {formatIDR(member.totalCost)} pada {member.assignments.length} tugas.
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
