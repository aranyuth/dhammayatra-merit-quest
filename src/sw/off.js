/** สวิตช์ปิด: แทนที่ตัวเดิมทันที ลบ cache ของแอป แล้วถอนตัวเอง (build ด้วย VITE_SW=off) */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith('dhammayatra-app-')).map((n) => caches.delete(n))))
      .then(() => self.registration.unregister()),
  ),
);
