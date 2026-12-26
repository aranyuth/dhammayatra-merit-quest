/** เปิดหน้าผู้จัดงานแล้ว: ให้เก็บไฟล์ของหน้านั้นไว้ด้วย ผู้เล่นทั่วไปไม่ต้องโหลด */
export function keepAdminFiles() {
  if (!import.meta.env.PROD || import.meta.env.VITE_SW === 'off' || !('serviceWorker' in navigator)) return;
  void navigator.serviceWorker.ready.then(
    (reg) => [reg.active, reg.waiting, reg.installing].forEach((w) => w?.postMessage('keep-admin')),
    () => undefined,
  );
}

/** ลงทะเบียน service worker เฉพาะไฟล์ที่ build แล้ว พลาดก็ใช้แอปได้ตามปกติ */
export function startServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  if (import.meta.env.VITE_SW === 'off') {
    // เครื่องที่เคยลงไว้ได้ /sw.js ตัวที่ถอนตัวเองอยู่แล้ว ตรงนี้กันพลาดอีกชั้น
    void sw.getRegistrations().then((all) => all.forEach((r) => void r.update().catch(() => r.unregister())), () => undefined);
    return;
  }
  // รอหน้าแรกโหลดเสร็จก่อน ไม่แย่งเน็ตกัน
  const start = () => void sw.register('/sw.js', { updateViaCache: 'none' }).catch(() => undefined);
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}
