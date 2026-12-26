import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// v3-lab: พอร์ตเริ่มต้นต่างจากของเดิม (3888/5173) เพื่อให้รันคู่กันได้
const apiPort = Number(process.env.API_PORT || 3988);
const webPort = Number(process.env.WEB_PORT || 5273);

/** สร้าง /sw.js พร้อมรายชื่อไฟล์ของรุ่นนี้ VITE_SW=off = ตัวที่ถอนตัวเองจากทุกเครื่อง (docs/v3/SERVICE_WORKER.md) */
function serviceWorker(off: boolean): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const read = (name: string) => fs.readFileSync(new URL(`./src/sw/${name}.js`, import.meta.url), 'utf-8');
      if (off) {
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: read('off') });
        return;
      }
      const files = Object.keys(bundle).filter((f) => /^assets\/.+\.(js|css|woff2?)$/.test(f)).sort();
      const first = new Set<string>();
      const add = (name: string) => {
        const chunk = bundle[name];
        if (first.has(name) || chunk?.type !== 'chunk') return;
        first.add(name);
        chunk.viteMetadata?.importedCss.forEach((css) => first.add(css));
        chunk.imports.forEach(add);
      };
      Object.values(bundle).forEach((c) => c.type === 'chunk' && c.isEntry && add(c.fileName));
      // หน้าผู้จัดงาน: ทุกไฟล์ที่หน้านั้นใช้ รวมส่วนที่โหลดทีหลัง ยกเว้นไฟล์แรกที่เก็บอยู่แล้ว
      const admin = new Set<string>();
      const addAdmin = (name: string) => {
        const chunk = bundle[name];
        if (first.has(name) || admin.has(name) || chunk?.type !== 'chunk') return;
        admin.add(name);
        chunk.viteMetadata?.importedCss.forEach((css) => first.has(css) || admin.add(css));
        [...chunk.imports, ...chunk.dynamicImports].forEach(addAdmin);
      };
      Object.values(bundle).forEach((c) => c.type === 'chunk' && c.facadeModuleId?.endsWith('/admin/AdminApp.tsx') && addAdmin(c.fileName));
      if (admin.size === 0) this.error('ไม่พบไฟล์ของหน้าผู้จัดงาน (src/components/admin/AdminApp.tsx)');
      const list = (names: Iterable<string>) => JSON.stringify([...names].map((f) => `/${f}`));
      const source = read('worker')
        .replace('__FILES__', () => list(files))
        .replace('__FIRST__', () => list(first))
        .replace('__ADMIN__', () => list(admin));
      const version = createHash('sha256').update(source).digest('hex').slice(0, 12);
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: source.replace('__VERSION__', version) });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), serviceWorker(loadEnv(mode, process.cwd()).VITE_SW === 'off')],
  server: {
    port: webPort,
    strictPort: true,
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${apiPort}`,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
}));
