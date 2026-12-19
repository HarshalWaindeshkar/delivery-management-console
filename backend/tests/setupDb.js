// Rebuilds the TEST database from the SQL migrations. Refuses to run against anything but TEST_DATABASE_URL.
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const url = process.env.TEST_DATABASE_URL;
if (process.env.NODE_ENV !== 'test' || !url) {
  console.error('Refusing to run: set NODE_ENV=test and TEST_DATABASE_URL (a throw-away database).');
  process.exit(1);
}
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../prisma/migrations');
const client = new pg.Client({ connectionString: url });
await client.connect();
await client.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
for (const name of fs.readdirSync(dir).filter((d) => fs.statSync(path.join(dir, d)).isDirectory()).sort()) {
  await client.query(fs.readFileSync(path.join(dir, name, 'migration.sql'), 'utf8'));
}
await client.end();
console.log('Test database ready');
