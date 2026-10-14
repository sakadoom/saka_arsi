import { describe, expect, it } from 'vitest';
import {
  assignmentCreateSchema,
  calendarUpdateSchema,
  dependencyCreateSchema,
  holidayCreateSchema,
  registerSchema,
  resourceCreateSchema,
  taskCreateSchema,
  taskUpdateSchema,
} from './schemas.js';

describe('schemas - auth', () => {
  it('mewajibkan password minimal 8 karakter', () => {
    const result = registerSchema.safeParse({
      name: 'Demo',
      email: 'demo@example.com',
      password: 'pendek',
    });
    expect(result.success).toBe(false);
    expect(result.success ? '' : result.error.issues[0].message).toMatch(/minimal 8/i);
  });

  it('menerima pendaftaran valid dan menormalkan email', () => {
    const result = registerSchema.safeParse({
      name: 'Demo User',
      email: '  demo@example.com  ',
      password: 'Demo12345',
    });
    expect(result.success).toBe(true);
    expect(result.success ? result.data.email : '').toBe('demo@example.com');
  });
});

describe('schemas - tugas', () => {
  const base = { name: 'Tugas', startDate: '2026-10-19' };

  it('memberi nilai default durasi, prioritas, warna, dan progres', () => {
    const result = taskCreateSchema.parse(base);
    expect(result).toMatchObject({
      durationDays: 1,
      priority: 'MEDIUM',
      color: '#6366f1',
      progress: 0,
    });
  });

  it('menolak durasi kurang dari 1', () => {
    expect(taskCreateSchema.safeParse({ ...base, durationDays: 0 }).success).toBe(false);
  });

  it('menolak warna yang bukan heksadesimal', () => {
    expect(taskCreateSchema.safeParse({ ...base, color: 'merah' }).success).toBe(false);
  });

  it('menolak tanggal dengan format salah', () => {
    expect(taskCreateSchema.safeParse({ name: 'X', startDate: '19-10-2026' }).success).toBe(false);
  });

  it('menolak progres di luar 0-100', () => {
    expect(taskCreateSchema.safeParse({ ...base, progress: 120 }).success).toBe(false);
  });

  it('menolak kombinasi estimasi yang tidak masuk akal', () => {
    const result = taskCreateSchema.safeParse({
      ...base,
      optimisticDays: 10,
      pessimisticDays: 4,
    });
    expect(result.success).toBe(false);
  });

  it('menerima estimasi optimistis dan pesimistis yang valid', () => {
    const result = taskCreateSchema.parse({ ...base, optimisticDays: 8, pessimisticDays: 15 });
    expect(result).toMatchObject({ optimisticDays: 8, pessimisticDays: 15 });
  });

  it('menolak field tidak dikenal saat mengubah tugas', () => {
    expect(taskUpdateSchema.safeParse({ parentId: 'x' }).success).toBe(false);
  });
});

describe('schemas - dependensi', () => {
  it('memberi nilai default FS dan lag 0', () => {
    const result = dependencyCreateSchema.parse({ predecessorId: 'a' });
    expect(result).toMatchObject({ type: 'FS', lagDays: 0 });
  });

  it('membatasi lag pada rentang -365 sampai 365', () => {
    expect(dependencyCreateSchema.safeParse({ predecessorId: 'a', lagDays: 400 }).success).toBe(false);
    expect(dependencyCreateSchema.safeParse({ predecessorId: 'a', lagDays: -400 }).success).toBe(false);
    expect(dependencyCreateSchema.safeParse({ predecessorId: 'a', lagDays: -365 }).success).toBe(true);
  });

  it('menolak tipe dependensi lain', () => {
    expect(dependencyCreateSchema.safeParse({ predecessorId: 'a', type: 'FF' }).success).toBe(false);
  });
});

describe('schemas - kalender', () => {
  it('menolak akhir pekan berisi ketujuh hari', () => {
    const result = calendarUpdateSchema.safeParse({ weekendDays: [0, 1, 2, 3, 4, 5, 6] });
    expect(result.success).toBe(false);
  });

  it('menerima konfigurasi akhir pekan yang valid', () => {
    expect(calendarUpdateSchema.safeParse({ weekendDays: [0, 6] }).success).toBe(true);
    expect(calendarUpdateSchema.safeParse({ weekendDays: [5, 6] }).success).toBe(true);
  });

  it('mewajibkan nama hari libur', () => {
    expect(holidayCreateSchema.safeParse({ date: '2026-12-25', name: '' }).success).toBe(false);
    expect(holidayCreateSchema.safeParse({ date: '2026-12-25', name: 'Natal' }).success).toBe(true);
  });
});

describe('schemas - resource dan assignment', () => {
  it('menolak gaji negatif', () => {
    const result = resourceCreateSchema.safeParse({
      name: 'A',
      email: 'a@example.com',
      role: 'Dev',
      salary: -1,
    });
    expect(result.success).toBe(false);
  });

  it('membatasi alokasi 1 sampai 100 persen', () => {
    expect(assignmentCreateSchema.safeParse({ resourceId: 'r1', allocationPercent: 0 }).success).toBe(false);
    expect(assignmentCreateSchema.safeParse({ resourceId: 'r1', allocationPercent: 101 }).success).toBe(false);
    expect(assignmentCreateSchema.parse({ resourceId: 'r1' }).allocationPercent).toBe(100);
  });
});
