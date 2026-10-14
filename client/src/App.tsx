import { Navigate, Route, Routes } from 'react-router-dom';
import { ProjectLayout } from './components/layout/ProjectLayout';
import { Spinner } from './components/ui';
import { ToastProvider } from './components/ui/Toast';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { AnalysisPage } from './pages/Analysis';
import { CalendarPage } from './pages/Calendar';
import { GanttPage } from './pages/Gantt';
import { LoginPage } from './pages/Login';
import { ProjectsPage } from './pages/Projects';
import { RegisterPage } from './pages/Register';
import { TeamPage } from './pages/Team';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, initializing } = useAuth();

  if (initializing) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner label="Memeriksa sesi..." />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route
            path="/projects"
            element={
              <ProtectedRoute>
                <ProjectsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/projects/:projectId"
            element={
              <ProtectedRoute>
                <ProjectLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="gantt" replace />} />
            <Route path="gantt" element={<GanttPage />} />
            <Route path="team" element={<TeamPage />} />
            <Route path="calendar" element={<CalendarPage />} />
            <Route path="analysis" element={<AnalysisPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/projects" replace />} />
        </Routes>
      </AuthProvider>
    </ToastProvider>
  );
}
