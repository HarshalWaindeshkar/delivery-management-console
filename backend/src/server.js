import http from 'http';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { createApp } from './app.js';
import { initSocket } from './realtime/socket.js';
import { startJobs, stopJobs } from './jobs/index.js';

const server = http.createServer(createApp());
initSocket(server);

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
