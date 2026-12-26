import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { createApp } from './app.mjs';
import { createLocalSqliteAdapter, initializeDatabase } from './db.mjs';
import { pageHeaders } from './headers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const dbPath = process.env.DB_PATH || path.join(rootDir, 'data', 'dhammayatra.sqlite');
const port = Number(process.env.PORT || 3988);

const db = createLocalSqliteAdapter(dbPath);
initializeDatabase(db, rootDir);

const app = createApp(() => db);

const distDir = path.join(rootDir, 'dist');
if (fs.existsSync(distDir)) {
  app.use('/*', pageHeaders(path.join(rootDir, 'public', '_headers')));
  app.use('/*', serveStatic({ root: './dist' }));
  app.get('*', (c) => {
    const html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8');
    return c.html(html);
  });
}

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`🌼 ธรรมยาตรา เควสต์ API & SQLite พร้อมใช้งานที่ http://127.0.0.1:${info.port}`);
  console.log(`🗄️  SQLite file: ${dbPath}`);
});
