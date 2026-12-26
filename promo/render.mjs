// เรนเดอร์คลิปเต็ม: node render.mjs [ชื่อไฟล์]
import path from 'node:path'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler'; import { renderMedia, selectComposition } from '@remotion/renderer';
import { exe } from './capture/look.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)); const out = path.join(here, 'out', process.argv[2] ?? 'trailer.mp4'); const t0 = Date.now();
const serveUrl = await bundle({ entryPoint: path.join(here, 'src/index.ts'), publicDir: path.join(here, 'public') });
const composition = await selectComposition({ serveUrl, id: process.env.COMP ?? 'Trailer', browserExecutable: exe }); let last = 0;
await renderMedia({ serveUrl, composition, codec: 'h264', crf: 19, pixelFormat: 'yuv420p', colorSpace: 'bt709', imageFormat: 'jpeg', jpegQuality: 92, audioBitrate: '256k', concurrency: 9, browserExecutable: exe, outputLocation: out, timeoutInMilliseconds: 60000,
  onProgress: ({ renderedFrames }) => { if (renderedFrames - last >= 300) { last = renderedFrames; console.log(renderedFrames, ((Date.now() - t0) / 1000).toFixed(0) + 's'); } } });
fs.rmSync(serveUrl, { recursive: true, force: true }); console.log('done', ((Date.now() - t0) / 1000).toFixed(0) + 's'); process.exit(0);
