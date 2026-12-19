import 'dotenv/config';

const num = (value, fallback) => {
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const nodeEnv = process.env.NODE_ENV || 'development';

export const env = {
  nodeEnv,
  isProd: nodeEnv === 'production',
  isTest: nodeEnv === 'test',
  port: num(process.env.PORT, 4000),
  // Tests use a separate database so a test run can never wipe real data.
  databaseUrl: nodeEnv === 'test' ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET || (nodeEnv === 'production' ? '' : 'dev-only-secret-change-me'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  frontendUrls: (process.env.FRONTEND_URL || 'http://localhost:5173')
    .split(',')
    .map((url) => url.trim().replace(/\/$/, ''))
    .filter(Boolean),
  // Business rules
  maxActiveOrders: 2,
  autoCancelSeconds: num(process.env.AUTO_CANCEL_SECONDS, 120),
  // Simulation
  movementIntervalMs: num(process.env.MOVEMENT_INTERVAL_MS, 1000),
  riderSpeedMps: num(process.env.RIDER_SPEED_MPS, 150),
  jobsEnabled: process.env.JOBS_ENABLED !== 'false',
};

if (!env.databaseUrl) throw new Error('DATABASE_URL (or TEST_DATABASE_URL when testing) is not set');
if (!env.jwtSecret) throw new Error('JWT_SECRET is not set');
