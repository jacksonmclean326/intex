// The database connection is shared by API procedures and background jobs.
import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';

const db = drizzle(process.env['DATABASE_URL'] ?? '');

export default db;
