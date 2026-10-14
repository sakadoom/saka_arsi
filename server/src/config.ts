import './env.js';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().int().positive().default(3001),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL wajib diisi.'),
  JWT_SECRET: z
    .string()
    .min(1, 'JWT_SECRET wajib diisi. Salin .env.example ke server/.env dan isi dengan string acak.'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues.map((issue) => ` - ${issue.path.join('.')}: ${issue.message}`);
  console.error('\n[konfigurasi] Gagal memuat konfigurasi server:\n' + issues.join('\n'));
  console.error('\nBuat berkas server/.env (salin dari .env.example) dan isi nilainya.\n');
  process.exit(1);
}

export const config = {
  nodeEnv: parsed.data.NODE_ENV,
  port: parsed.data.PORT,
  databaseUrl: parsed.data.DATABASE_URL,
  jwtSecret: parsed.data.JWT_SECRET,
  jwtExpiresIn: '7d' as const,
  isTest: parsed.data.NODE_ENV === 'test',
};
