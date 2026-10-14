import { NavLink, Outlet, useParams } from 'react-router-dom';
import { useProject } from '../../hooks/useProject';
import { AppLayout } from './AppLayout';
import { ErrorState, Spinner } from '../ui';

const TABS = [
  { to: 'gantt', label: 'Gantt' },
  { to: 'team', label: 'Tim' },
  { to: 'calendar', label: 'Kalender' },
  { to: 'analysis', label: 'Analisis' },
];

export function ProjectLayout() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data, isPending, isError, error, refetch } = useProject(projectId);

  return (
    <AppLayout>
      {isPending ? (
        <Spinner label="Memuat proyek..." />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => void refetch()} />
      ) : (
        <>
          <div className="mb-4">
            <p className="text-xs uppercase tracking-wide text-slate-400">Proyek</p>
            <h1 className="text-lg font-semibold text-slate-900">{data.project.name}</h1>
            {data.project.description ? (
              <p className="mt-0.5 text-xs text-slate-500">{data.project.description}</p>
            ) : null}
          </div>
          <nav className="mb-4 flex flex-wrap gap-1 border-b border-slate-200">
            {TABS.map((tab) => (
              <NavLink
                key={tab.to}
                to={tab.to}
                className={({ isActive }) =>
                  `-mb-px border-b-2 px-3 py-2 text-sm font-medium transition ${
                    isActive
                      ? 'border-brand-600 text-brand-700'
                      : 'border-transparent text-slate-500 hover:text-slate-700'
                  }`
                }
              >
                {tab.label}
              </NavLink>
            ))}
          </nav>
          <Outlet />
        </>
      )}
    </AppLayout>
  );
}
