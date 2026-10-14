import { execSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Menyiapkan database pengujian terpisah (server/prisma/test.db) sekali per run. */
export default function globalSetup(): void {
  const serverDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

  execSync('npx prisma db push --force-reset --skip-generate', {
    cwd: serverDir,
    stdio: 'pipe',
    env: { ...process.env, DATABASE_URL: 'file:./test.db' },
  });
}
