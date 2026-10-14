import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useParams } from 'react-router-dom';
import {
  DEFAULT_WEEKEND_DAYS,
  formatISODateID,
  holidayCreateSchema,
  todayISODate,
  validateWeekendDays,
  type HolidayCreateInput,
} from 'shared';
import { errorMessage } from '../api/client';
import { calendarApi } from '../api/projects';
import { MiniCalendar } from '../components/calendar/MiniCalendar';
import { WeekendPicker } from '../components/calendar/WeekendPicker';
import { Button, Card, EmptyState, ErrorState, Field, Input, Spinner } from '../components/ui';
import { useToast } from '../components/ui/Toast';
import { projectKeys, useProject } from '../hooks/useProject';

export function CalendarPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { data, isPending, isError, error, refetch } = useProject(projectId);

  const [weekendDays, setWeekendDays] = useState<number[]>([]);
  const [weekendError, setWeekendError] = useState<string | null>(null);
  const initialized = useRef(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<HolidayCreateInput>({
    resolver: zodResolver(holidayCreateSchema),
    defaultValues: { date: todayISODate(), name: '' },
  });

  useEffect(() => {
    if (data && !initialized.current) {
      setWeekendDays(data.project.weekendDays);
      initialized.current = true;
    }
  }, [data]);

  const invalidate = () => {
    if (!projectId) return;
    void queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) });
    void queryClient.invalidateQueries({ queryKey: projectKeys.analysis(projectId) });
    void queryClient.invalidateQueries({ queryKey: projectKeys.resources(projectId) });
  };

  const saveCalendar = useMutation({
    mutationFn: (days: number[]) => calendarApi.updateWeekend(projectId as string, days),
    onSuccess: () => {
      invalidate();
      notify('Jadwal diperbarui.');
    },
    onError: (mutationError) => notify(errorMessage(mutationError), 'error'),
  });

  const addHoliday = useMutation({
    mutationFn: (values: HolidayCreateInput) => calendarApi.addHoliday(projectId as string, values),
    onSuccess: () => {
      invalidate();
      notify('Jadwal diperbarui setelah menambah hari libur.');
      reset({ date: todayISODate(), name: '' });
    },
    onError: (mutationError) => notify(errorMessage(mutationError), 'error'),
  });

  const removeHoliday = useMutation({
    mutationFn: (holidayId: string) => calendarApi.removeHoliday(holidayId),
    onSuccess: () => {
      invalidate();
      notify('Jadwal diperbarui setelah menghapus hari libur.');
    },
    onError: (mutationError) => notify(errorMessage(mutationError), 'error'),
  });

  if (isPending) return <Spinner label="Memuat kalender..." />;
  if (isError) return <ErrorState message={(error as Error).message} onRetry={() => void refetch()} />;

  const holidays = data.holidays;
  const holidaySet = new Set(holidays.map((holiday) => holiday.date));

  const handleWeekendChange = (days: number[]) => {
    setWeekendDays(days);
    try {
      validateWeekendDays(days);
      setWeekendError(null);
    } catch (validationError) {
      setWeekendError((validationError as Error).message);
    }
  };

  const onSaveCalendar = () => {
    try {
      validateWeekendDays(weekendDays);
    } catch (validationError) {
      setWeekendError((validationError as Error).message);
      return;
    }
    saveCalendar.mutate(weekendDays);
  };

  const dirty =
    weekendDays.length !== data.project.weekendDays.length ||
    [...weekendDays].sort().join(',') !== [...data.project.weekendDays].sort().join(',');

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <Card
          title="Akhir Pekan dan Hari Kerja"
          actions={
            <Button size="sm" onClick={onSaveCalendar} disabled={!dirty || saveCalendar.isPending}>
              {saveCalendar.isPending ? 'Menyimpan...' : 'Simpan kalender'}
            </Button>
          }
        >
          <WeekendPicker value={weekendDays} onChange={handleWeekendChange} />
          {weekendError ? (
            <p role="alert" className="mt-2 text-xs text-red-600">
              {weekendError}
            </p>
          ) : null}
          <p className="mt-3 text-xs text-slate-500">
            Durasi tugas hanya menghitung hari kerja. Setelah disimpan, seluruh jadwal akan dihitung
            ulang otomatis. Hari kerja saat ini:{' '}
            <span className="font-medium">
              {['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
                .filter((_, day) => !weekendDays.includes(day))
                .join(', ') || 'tidak ada'}
            </span>
            .
          </p>
        </Card>

        <Card title="Hari Libur Khusus">
          <form
            className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-[160px_1fr_auto] sm:items-end"
            onSubmit={handleSubmit((values) => addHoliday.mutate(values))}
            noValidate
          >
            <Field label="Tanggal" htmlFor="holiday-date" error={errors.date?.message}>
              <Input id="holiday-date" type="date" {...register('date')} />
            </Field>
            <Field label="Nama hari libur" htmlFor="holiday-name" error={errors.name?.message}>
              <Input id="holiday-name" placeholder="mis. Hari Raya Natal" {...register('name')} />
            </Field>
            <Button type="submit" disabled={addHoliday.isPending}>
              + Tambah
            </Button>
          </form>

          {holidays.length === 0 ? (
            <EmptyState title="Belum ada hari libur" description="Tambahkan hari libur khusus proyek." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {holidays.map((holiday) => (
                <li key={holiday.id} className="flex items-center justify-between py-2 text-sm">
                  <div>
                    <p className="font-medium text-slate-800">{holiday.name}</p>
                    <p className="text-xs text-slate-500">{formatISODateID(holiday.date)}</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => removeHoliday.mutate(holiday.id)}
                    disabled={removeHoliday.isPending}
                  >
                    Hapus
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Kalender Bulanan">
        <MiniCalendar
          weekendDays={weekendDays.length > 0 ? weekendDays : DEFAULT_WEEKEND_DAYS}
          holidays={holidaySet}
          initialMonth={data.project.startDate}
        />
      </Card>
    </div>
  );
}
