import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../ui';

export function AppLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex w-full max-w-[1400px] items-center justify-between gap-4 px-4 py-3">
          <Link to="/projects" className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded bg-brand-600 text-xs font-bold text-white">
              G
            </span>
            <span className="text-sm font-semibold text-slate-900">Manajemen Proyek Gantt</span>
          </Link>
          <div className="flex items-center gap-3">
            {user ? (
              <>
                <span className="hidden text-xs text-slate-500 sm:inline">{user.name}</span>
                <Button variant="secondary" size="sm" onClick={logout}>
                  Keluar
                </Button>
              </>
            ) : null}
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col px-4 py-5">{children}</main>
    </div>
  );
}
