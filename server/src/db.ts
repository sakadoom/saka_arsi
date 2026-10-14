import './env.js';
import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient({
  log: process.env.PRISMA_LOG === '1' ? ['query', 'warn', 'error'] : ['warn', 'error'],
});

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}
