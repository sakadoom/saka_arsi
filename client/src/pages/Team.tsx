import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { formatIDR, formatISODateID } from 'shared';
import { errorMessage } from '../api/client';
import { resourcesApi } from '../api/projects';
import { TeamMemberDialog } from '../components/team/TeamMemberDialog';
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Spinner } from '../components/ui';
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

  const removeResource = useMutation({
    mutationFn: (resourceId: string) => resourcesApi.remove(resourceId),
    onSuccess: () => {
      if (projectId) {
        void queryClient.invalidateQueries({ queryKey: projectKeys.resources(projectId) });
        void queryClient.invalidateQueries({ queryKey: projectKeys.analysis(projectId) });
      }
      notify('Anggota tim dihapus.');
      setDeleteTarget(null);
    },
    onError: (mutationError) => notify(errorMessage(mutationError), 'error'),
  });

  if (isPending) return <Spinner label="Memuat tim..." />;
  if (isError) return <ErrorState message={(error as Error).message} onRetry={() => void refetch()} />;

  const overallocations = analysis.data?.overallocations ?? [];
  const member = resources.find((row) => row.resourceId === dialog.resourceId) ?? null;

  return (
    <div className="space-y-4">
      <Card
        title="Anggota Tim"
        actions={
          <Button size="sm" onClick={() => setDialog({ open: true, resourceId: null })}>
            + Anggota
          </Button>
        }
      >
        {resources.length === 0 ? (
          <EmptyState
            title="Belum ada anggota tim"
            description="Tambahkan anggota untuk mulai mengalokasikan tugas."
          />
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
                    <td className="px-2 py-2 text-right tabular-nums text-slate-600">
                      {formatIDR(row.salary)}
                    </td>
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
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDialog({ open: true, resourceId: row.resourceId })}
                        >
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

      <TeamMemberDialog
        open={dialog.open}
        projectId={projectId as string}
        member={member}
        onClose={() => setDialog({ open: false, resourceId: null })}
      />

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
