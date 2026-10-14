import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { loginSchema, type LoginInput } from 'shared';
import { Button, Field, Input } from '../components/ui';
import { useAuth } from '../hooks/useAuth';

export function LoginPage() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  if (user) return <Navigate to="/projects" replace />;

  const onSubmit = handleSubmit(async (values) => {
    try {
      await login(values.email, values.password);
      navigate('/projects', { replace: true });
    } catch (error) {
      setError('root', { message: (error as Error).message });
    }
  });

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-semibold text-slate-900">Masuk</h1>
        <p className="mt-1 text-xs text-slate-500">
          Kelola proyek, jadwal, dan tim Anda dalam satu tempat.
        </p>

        <form className="mt-5 space-y-3" onSubmit={onSubmit} noValidate>
          <Field label="Email" htmlFor="email" error={errors.email?.message}>
            <Input id="email" type="email" autoComplete="email" placeholder="demo@example.com" {...register('email')} />
          </Field>
          <Field label="Password" htmlFor="password" error={errors.password?.message}>
            <Input id="password" type="password" autoComplete="current-password" {...register('password')} />
          </Field>

          {errors.root ? (
            <p role="alert" className="rounded border border-red-200 bg-red-50 px-2.5 py-2 text-xs text-red-700">
              {errors.root.message}
            </p>
          ) : null}

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Memproses...' : 'Masuk'}
          </Button>
        </form>

        <p className="mt-4 text-xs text-slate-500">
          Belum punya akun?{' '}
          <Link to="/register" className="font-medium text-brand-600 hover:underline">
            Daftar di sini
          </Link>
        </p>
        <p className="mt-3 rounded border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] text-slate-500">
          Akun demo: <span className="font-medium">demo@example.com</span> / <span className="font-medium">Demo12345</span>
        </p>
      </div>
    </div>
  );
}
