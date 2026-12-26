/** ชั้นที่เปิดซ้อนกันอยู่ หนึ่งชั้น = หนึ่งรายการในประวัติ ปุ่มย้อนกลับของมือถือปิดชั้นบนสุด ไม่พาออกจากแอป */
const MARK = 'courtLayer';

/** คืน true = จัดการเองแล้ว (เช่นถอยหนึ่งหน้าในชั้นเดิม) ชั้นยังเปิดอยู่ */
export type OnBack = () => unknown;
export interface Layer {
  back: OnBack;
}

type Page = Pick<Window, 'history' | 'addEventListener' | 'setTimeout'>;

export function createBackStack(page: Page) {
  const layers: Layer[] = [];
  /** กำลังถอยประวัติเอง popstate ที่ตามมาไม่ใช่ผู้เล่นกด */
  let leaving = false;
  const depth = () => Number((page.history.state as Record<string, unknown> | null)?.[MARK]) || 0;

  function sync(): void {
    if (leaving) return;
    const extra = depth() - layers.length;
    if (extra > 0) {
      leaving = true;
      page.history.go(-extra);
      return;
    }
    if (extra < 0) page.history.scrollRestoration = 'manual';
    for (let n = depth() + 1; n <= layers.length; n += 1) page.history.pushState({ ...(page.history.state as object | null), [MARK]: n }, '');
  }

  page.addEventListener('popstate', () => {
    if (leaving) leaving = false;
    else {
      while (layers.length > depth()) {
        const top = layers[layers.length - 1];
        if (top.back() === true) break;
        if (layers[layers.length - 1] === top) layers.pop();
      }
    }
    sync();
  });

  // รีโหลดตอนมีชั้นเปิดอยู่: รายการเก่ายังค้างในประวัติ ถอยทิ้งก่อน ผู้เล่นจะได้ไม่ต้องกดเปล่า
  sync();

  return {
    open(layer: Layer): void {
      layers.push(layer);
      sync();
    },
    /** ปิดด้วยปุ่มในจอ: รอหนึ่งจังหวะเผื่อเปิดชั้นใหม่ต่อทันที จะได้ใช้รายการเดิม */
    close(layer: Layer): void {
      const at = layers.indexOf(layer);
      if (at >= 0) layers.splice(at, 1);
      page.setTimeout(sync, 0);
    },
  };
}
