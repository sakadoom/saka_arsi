#!/usr/bin/env node
/**
 * Skrip postinstall.
 *
 * 1) Memastikan berkas `server/.env` tersedia (disalin dari `.env.example`
 *    dengan JWT_SECRET acak bila belum ada). Berkas ini diabaikan Git.
 * 2) Menjalankan `prisma generate`. Kegagalan tidak menggagalkan `npm install`
 *    (misalnya saat Prisma belum dikonfigurasi atau tanpa jaringan).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const serverDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const rootDir = resolve(serverDir, '..');

function ensureEnvFile() {
  const envPath = resolve(serverDir, '.env');
  if (existsSync(envPath)) return envPath;

  const examplePath = resolve(rootDir, '.env.example');
  let content = existsSync(examplePath)
    ? readFileSync(examplePath, 'utf8')
    : 'DATABASE_URL=file:./dev.db\nJWT_SECRET=ganti-dengan-string-acak\nPORT=3001\n';

  content = content.replace(
    /^JWT_SECRET=.*$/m,
    `JWT_SECRET=${randomBytes(32).toString('hex')}`,
  );

  writeFileSync(envPath, content, 'utf8');
  console.log('[postinstall] server/.env dibuat dari .env.example dengan JWT_SECRET acak.');
  return envPath;
}

ensureEnvFile();

if (!existsSync(resolve(serverDir, 'prisma', 'schema.prisma'))) {
  console.log('[postinstall] prisma/schema.prisma belum ada, lewati prisma generate.');
  process.exit(0);
}

const result = spawnSync('npx', ['prisma', 'generate'], {
  cwd: serverDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

if (result.status !== 0) {
  console.warn('[postinstall] prisma generate gagal. Jalankan `npm run prisma:generate -w server` setelah .env siap.');
}
process.exit(0);
