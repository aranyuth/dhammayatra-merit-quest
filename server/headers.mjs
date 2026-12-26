import fs from 'node:fs';

/** อ่านไฟล์ _headers ของ Cloudflare Pages: [{ path: '/teachings/*', headers: [['Cache-Control', '...']] }] */
export function parseHeaders(text) {
  const rules = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (/^\S/.test(line)) rules.push({ path: line.trim(), headers: [] });
    else rules.at(-1)?.headers.push([line.slice(0, line.indexOf(':')).trim(), line.slice(line.indexOf(':') + 1).trim()]);
  }
  return rules;
}

/** ใส่ header ชุดเดียวกับ Cloudflare ให้ไฟล์หน้าเว็บที่เสิร์ฟจากเครื่อง (รองรับ * ท้ายเส้นทาง) */
export function pageHeaders(file) {
  const rules = parseHeaders(fs.readFileSync(file, 'utf-8'));
  return async (c, next) => {
    await next();
    if (c.req.path.startsWith('/api/')) return;
    for (const { path, headers } of rules) {
      if (path.endsWith('*') ? c.req.path.startsWith(path.slice(0, -1)) : c.req.path === path) {
        for (const [name, value] of headers) c.header(name, value);
      }
    }
  };
}
