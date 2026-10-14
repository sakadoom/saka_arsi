import { useParams } from 'react-router-dom';
import { formatIDR, formatISODateID, formatNumberID } from 'shared';
import { PertChart } from '../components/pert/PertChart';
import { Badge, Card, EmptyState, ErrorState, Spinner } from '../components/ui';
import { useAnalysis } from '../hooks/useProject';

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <p className="text-[11px] uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 text-base font-semibold text-slate-900">{value}</p>
      {hint ? <p className="mt-0.5 text-[11px] text-slate-500">{hint}</p> : null}
    </div>
  );
}

export function AnalysisPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data, isPending, isError, error, refetch } = useAnalysis(projectId);

  if (isPending) return <Spinner label="Menghitung analisis..." />;
  if (isError) return <ErrorState message={(error as Error).message} onRetry={() => void refetch()} />;

  const { summary, cpm, pert, cost, resourceLoad } = data;
  const nameById = new Map(cpm.tasks.map((task) => [task.id, task.name]));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Stat label="Tanggal mulai" value={formatISODateID(summary.startDate)} hint={`${summary.taskCount} tugas`} />
        <Stat label="Tanggal selesai" value={formatISODateID(summary.endDate)} hint={`${summary.leafTaskCount} tugas daun`} />
        <Stat label="Total hari kerja" value={`${summary.totalWorkingDays} hari`} hint={`${summary.holidayCount} hari libur`} />
        <Stat label="Total biaya" value={formatIDR(summary.totalCost)} hint="gaji / 22 hari kerja" />
        <Stat
          label="Tugas kritis"
          value={String(summary.criticalTaskCount)}
          hint={`jalur kritis ${summary.criticalPathLength} tugas`}
        />
      </div>

      <Card title="Tabel CPM (Critical Path Method)">
        {cpm.tasks.length === 0 ? (
          <EmptyState title="Belum ada tugas daun" description="Tambahkan tugas untuk menghitung jalur kritis." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="px-2 py-2">Tugas</th>
                  <th className="px-2 py-2 text-right">Durasi</th>
                  <th className="px-2 py-2 text-right">ES</th>
                  <th className="px-2 py-2 text-right">EF</th>
                  <th className="px-2 py-2 text-right">LS</th>
                  <th className="px-2 py-2 text-right">LF</th>
                  <th className="px-2 py-2 text-right">Float</th>
                  <th className="px-2 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {cpm.tasks.map((task) => (
                  <tr
                    key={task.id}
                    className={`border-b border-slate-100 ${task.isCritical ? 'bg-red-50/60' : ''}`}
                  >
                    <td className="px-2 py-2 font-medium text-slate-800">{task.name}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-slate-600">{task.durationDays}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-slate-600">{task.es}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-slate-600">{task.ef}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-slate-600">{task.ls}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-slate-600">{task.lf}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-slate-600">{task.totalFloat}</td>
                    <td className="px-2 py-2">
                      {task.isCritical ? <Badge tone="red">Kritis</Badge> : <Badge tone="slate">Float {task.totalFloat}</Badge>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Jalur Kritis">
          {cpm.criticalPath.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada jalur kritis yang terdeteksi.</p>
          ) : (
            <ol className="space-y-1.5 text-xs">
              {cpm.criticalPath.map((id, index) => (
                <li key={id} className="flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-[10px] font-semibold text-white">
                    {index + 1}
                  </span>
                  <span className="text-slate-700">{nameById.get(id) ?? id}</span>
                </li>
              ))}
            </ol>
          )}
          {cpm.criticalPaths.length > 1 ? (
            <div className="mt-3 border-t border-slate-100 pt-3">
              <p className="mb-1 text-[11px] font-medium text-slate-600">Jalur kritis lain</p>
              <ul className="space-y-1 text-[11px] text-slate-500">
                {cpm.criticalPaths.slice(1).map((path) => (
                  <li key={path.join('>')}>{path.map((id) => nameById.get(id) ?? id).join(' → ')}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>

        <Card title="Ringkasan PERT (estimasi tiga titik)">
          {pert.totalVariance === null ? (
            <p className="text-xs text-slate-500">
              Isi estimasi optimistis dan pesimistis pada tugas untuk melihat variance dan simpangan baku
              sepanjang jalur kritis.
            </p>
          ) : (
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-slate-400">Total variansi jalur kritis</dt>
                <dd className="tabular-nums font-medium text-slate-800">{formatNumberID(pert.totalVariance)}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Simpangan baku</dt>
                <dd className="tabular-nums font-medium text-slate-800">
                  {pert.standardDeviation === null ? '-' : formatNumberID(pert.standardDeviation)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Total te jalur kritis</dt>
                <dd className="tabular-nums font-medium text-slate-800">
                  {pert.criticalExpectedTime === null ? '-' : formatNumberID(pert.criticalExpectedTime)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Kolom jaringan</dt>
                <dd className="tabular-nums font-medium text-slate-800">{pert.columnCount}</dd>
              </div>
            </dl>
          )}
        </Card>
      </div>

      <Card title="Diagram PERT">
        <PertChart pert={pert} />
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Biaya per Tugas">
          {cost.tasks.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada tugas yang punya alokasi anggota.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {cost.tasks.map((row) => (
                <li key={row.taskId} className="flex items-center justify-between py-1.5">
                  <div>
                    <p className="font-medium text-slate-700">{row.taskName}</p>
                    <p className="text-[11px] text-slate-500">
                      {row.durationDays} hari -{' '}
                      {row.assignments
                        .map((assignment) => `${assignment.resourceName} ${assignment.allocationPercent}%`)
                        .join(', ')}
                    </p>
                  </div>
                  <span className="tabular-nums text-slate-700">{formatIDR(row.cost)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Beban Resource">
          {resourceLoad.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada anggota tim.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {resourceLoad.map((row) => (
                <li key={row.resourceId} className="flex items-center justify-between py-1.5">
                  <div>
                    <p className="font-medium text-slate-700">{row.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {row.role} - {row.assignments.length} tugas
                      {row.overallocatedDays > 0 ? ` - ${row.overallocatedDays} hari over-alokasi` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={row.peakAllocationPercent > 100 ? 'red' : 'green'}>
                      puncak {row.peakAllocationPercent}%
                    </Badge>
                    <span className="tabular-nums text-slate-700">{formatIDR(row.totalCost)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
