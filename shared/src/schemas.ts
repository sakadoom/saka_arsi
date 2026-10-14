/**
 * Skema validasi zod. Dipakai server (jangan percaya data client) dan client
 * (validasi form react-hook-form) supaya aturannya identik.
 */
import { z } from 'zod';
import { validateWeekendDays } from './calendar.js';
import { isValidISODate } from './dates.js';

export const isoDateSchema = z
  .string()
  .refine((value) => isValidISODate(value), { message: 'Format tanggal harus YYYY-MM-DD.' });

export const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, { message: 'Warna harus format heksadesimal #RRGGBB.' });

export const prioritySchema = z.enum(['LOW', 'MEDIUM', 'HIGH'], {
  errorMap: () => ({ message: 'Prioritas harus LOW, MEDIUM, atau HIGH.' }),
});

export const dependencyTypeSchema = z.enum(['FS', 'SS'], {
  errorMap: () => ({ message: 'Tipe dependensi harus FS atau SS.' }),
});

export const weekendDaysSchema = z
  .array(z.number().int().min(0).max(6))
  .superRefine((days, ctx) => {
    try {
      validateWeekendDays(days);
    } catch (error) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: error instanceof Error ? error.message : 'Daftar akhir pekan tidak valid.',
      });
    }
  });

const emailSchema = z.string().trim().min(1, 'Email wajib diisi.').email('Format email tidak valid.');

/* ----------------------------- Auth ----------------------------- */

export const registerSchema = z.object({
  name: z.string().trim().min(1, 'Nama wajib diisi.').max(120, 'Nama maksimal 120 karakter.'),
  email: emailSchema,
  password: z.string().min(8, 'Password minimal 8 karakter.').max(100, 'Password maksimal 100 karakter.'),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password wajib diisi.'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

/* --------------------------- Projects --------------------------- */

export const projectCreateSchema = z.object({
  name: z.string().trim().min(1, 'Nama proyek wajib diisi.').max(200, 'Nama maksimal 200 karakter.'),
  description: z.string().trim().max(2000).nullable().optional(),
  startDate: isoDateSchema,
  weekendDays: weekendDaysSchema.optional(),
});

export const projectUpdateSchema = projectCreateSchema.partial();

export type ProjectCreateInput = z.infer<typeof projectCreateSchema>;
export type ProjectUpdateInput = z.infer<typeof projectUpdateSchema>;

/* ---------------------------- Tasks ----------------------------- */

export const taskCreateSchema = z
  .object({
    name: z.string().trim().min(1, 'Nama tugas wajib diisi.').max(200, 'Nama maksimal 200 karakter.'),
    description: z.string().trim().max(4000).nullable().optional(),
    parentId: z.string().min(1).nullable().optional(),
    position: z.number().int().min(0).optional(),
    durationDays: z.coerce.number().int().min(1, 'Durasi minimal 1 hari kerja.').max(3650).default(1),
    startDate: isoDateSchema,
    priority: prioritySchema.default('MEDIUM'),
    color: hexColorSchema.default('#6366f1'),
    progress: z.coerce.number().int().min(0, 'Progres minimal 0.').max(100, 'Progres maksimal 100.').default(0),
    optimisticDays: z.coerce.number().int().min(0).max(3650).nullable().optional(),
    pessimisticDays: z.coerce.number().int().min(0).max(3650).nullable().optional(),
  })
  .superRefine((value, ctx) => {
    if (
      value.optimisticDays !== null &&
      value.optimisticDays !== undefined &&
      value.pessimisticDays !== null &&
      value.pessimisticDays !== undefined &&
      value.pessimisticDays < value.optimisticDays
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['pessimisticDays'],
        message: 'Estimasi pesimistis tidak boleh lebih kecil dari optimistis.',
      });
    }
  });

export const taskUpdateSchema = z
  .object({
    name: z.string().trim().min(1, 'Nama tugas wajib diisi.').max(200).optional(),
    description: z.string().trim().max(4000).nullable().optional(),
    durationDays: z.coerce.number().int().min(1, 'Durasi minimal 1 hari kerja.').max(3650).optional(),
    startDate: isoDateSchema.optional(),
    priority: prioritySchema.optional(),
    color: hexColorSchema.optional(),
    progress: z.coerce.number().int().min(0).max(100).optional(),
    optimisticDays: z.coerce.number().int().min(0).max(3650).nullable().optional(),
    pessimisticDays: z.coerce.number().int().min(0).max(3650).nullable().optional(),
  })
  .strict();

export const taskMoveSchema = z.object({
  parentId: z.string().min(1).nullable(),
  position: z.coerce.number().int().min(0),
});

export type TaskCreateInput = z.infer<typeof taskCreateSchema>;
export type TaskUpdateInput = z.infer<typeof taskUpdateSchema>;
export type TaskMoveInput = z.infer<typeof taskMoveSchema>;

/* ------------------------- Dependencies ------------------------- */

export const dependencyCreateSchema = z.object({
  predecessorId: z.string().min(1, 'Tugas pendahulu wajib dipilih.'),
  type: dependencyTypeSchema.default('FS'),
  lagDays: z.coerce
    .number()
    .int()
    .min(-365, 'Lag minimal -365 hari.')
    .max(365, 'Lag maksimal 365 hari.')
    .default(0),
});

export const dependencyUpdateSchema = z.object({
  type: dependencyTypeSchema.optional(),
  lagDays: z.coerce.number().int().min(-365).max(365).optional(),
});

export type DependencyCreateInput = z.infer<typeof dependencyCreateSchema>;
export type DependencyUpdateInput = z.infer<typeof dependencyUpdateSchema>;

/* --------------------------- Resources -------------------------- */

export const resourceCreateSchema = z.object({
  name: z.string().trim().min(1, 'Nama anggota wajib diisi.').max(120),
  email: emailSchema,
  role: z.string().trim().min(1, 'Peran wajib diisi.').max(120),
  salary: z.coerce.number().int().min(0, 'Gaji tidak boleh negatif.').max(1_000_000_000),
});

export const resourceUpdateSchema = resourceCreateSchema.partial();

export type ResourceCreateInput = z.infer<typeof resourceCreateSchema>;
export type ResourceUpdateInput = z.infer<typeof resourceUpdateSchema>;

/* -------------------------- Assignments ------------------------- */

export const assignmentCreateSchema = z.object({
  resourceId: z.string().min(1, 'Anggota tim wajib dipilih.'),
  allocationPercent: z.coerce
    .number()
    .int()
    .min(1, 'Alokasi minimal 1%.')
    .max(100, 'Alokasi maksimal 100%.')
    .default(100),
});

export const assignmentUpdateSchema = z.object({
  allocationPercent: z.coerce.number().int().min(1).max(100),
});

export type AssignmentCreateInput = z.infer<typeof assignmentCreateSchema>;
export type AssignmentUpdateInput = z.infer<typeof assignmentUpdateSchema>;

/* --------------------------- Calendar --------------------------- */

export const calendarUpdateSchema = z.object({
  weekendDays: weekendDaysSchema,
});

export const holidayCreateSchema = z.object({
  date: isoDateSchema,
  name: z.string().trim().min(1, 'Nama hari libur wajib diisi.').max(200),
});

export type CalendarUpdateInput = z.infer<typeof calendarUpdateSchema>;
export type HolidayCreateInput = z.infer<typeof holidayCreateSchema>;

/* ------------------------- Analisis query ----------------------- */

export const analysisQuerySchema = z.object({
  criticalOnly: z.coerce.boolean().optional(),
});
