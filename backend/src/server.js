import http from 'http';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { createApp } from './app.js';
import { initSocket } from './realtime/socket.js';
import { startJobs, stopJobs } from './jobs/index.js';
import { seedDatabase } from '../prisma/seed.js';

const server = http.createServer(createApp());
initSocket(server);

// Convenience for hosts without a shell (e.g. Render free tier): seed once when the database is empty.
if (process.env.SEED_IF_EMPTY === 'true' && (await prisma.user.count()) === 0) {
  console.log('Database is empty → seeding demo data');
  await seedDatabase();
}

server.listen(env.port, () => {
  console.log(`API listening on :${env.port} (${env.nodeEnv})`);
  startJobs();
});

async function shutdown(signal) {
  console.log(`${signal} received, shutting down`);
  stopJobs();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
