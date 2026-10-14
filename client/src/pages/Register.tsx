import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { registerSchema, type RegisterInput } from 'shared';
import { Button, Field, Input } from '../components/ui';
import { useAuth } from '../hooks/useAuth';

export function RegisterPage() {
  const { register: registerUser, user } = useAuth();
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '' },
  });

  if (user) return <Navigate to="/projects" replace />;

  const onSubmit = handleSubmit(async (values) => {
    try {
      await registerUser(values.name, values.email, values.password);
      navigate('/projects', { replace: true });
    } catch (error) {
      setError('root', { message: (error as Error).message });
    }
  });

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-semibold text-slate-900">Daftar Akun</h1>
        <p className="mt-1 text-xs text-slate-500">Password minimal 8 karakter.</p>

        <form className="mt-5 space-y-3" onSubmit={onSubmit} noValidate>
          <Field label="Nama" htmlFor="name" error={errors.name?.message}>
            <Input id="name" autoComplete="name" {...register('name')} />
          </Field>
          <Field label="Email" htmlFor="email" error={errors.email?.message}>
            <Input id="email" type="email" autoComplete="email" {...register('email')} />
          </Field>
          <Field label="Password" htmlFor="password" error={errors.password?.message}>
            <Input id="password" type="password" autoComplete="new-password" {...register('password')} />
          </Field>

          {errors.root ? (
            <p role="alert" className="rounded border border-red-200 bg-red-50 px-2.5 py-2 text-xs text-red-700">
              {errors.root.message}
            </p>
          ) : null}

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Memproses...' : 'Daftar'}
          </Button>
        </form>

        <p className="mt-4 text-xs text-slate-500">
          Sudah punya akun?{' '}
          <Link to="/login" className="font-medium text-brand-600 hover:underline">
            Masuk
          </Link>
        </p>
      </div>
    </div>
  );
}
