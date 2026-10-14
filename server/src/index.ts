import './env.js';
import { createApp } from './app.js';
import { config } from './config.js';
import { disconnectDatabase } from './db.js';

const app = createApp();

const server = app.listen(config.port, () => {
  console.log(`[server] berjalan di http://localhost:${config.port}`);
  console.log(`[server] health check: http://localhost:${config.port}/api/health`);
});

async function shutdown(signal: string): Promise<void> {
  console.log(`[server] menerima ${signal}, menutup koneksi...`);
  server.close(async () => {
    await disconnectDatabase();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
