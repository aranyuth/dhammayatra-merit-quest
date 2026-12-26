import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLocalSqliteAdapter, initializeDatabase } from '../server/db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const dbPath = path.join(rootDir, 'data', 'dhammayatra.sqlite');

const db = createLocalSqliteAdapter(dbPath);
initializeDatabase(db, rootDir);
db.close();

console.log(`✅ SQLite database initialized at ${dbPath}`);
