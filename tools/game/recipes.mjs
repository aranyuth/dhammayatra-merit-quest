/**
 * สูตรของลานทั้งหมด: วันละ 3 ลาน (อุ่นเครื่อง / คิด / ไขใจ) ลานลับ 5 และลานเดินเล่น
 * size [กว้าง, สูง] · chains = ความยาวแถวโคม (ลานสมมาตรจะมีคู่กระจก) · garden = จำนวนสวน
 * has: lotus friends baskets big spares tables boats buddy mist[w,h]
 * nooks = แถวโคมในซอกตัน เข้าไปแตะแล้วออกไม่ได้ ต้องตั้งโคมในมือที่ปากซอก
 * stamp: ผังวางลายสมมาตร · islands = แถวโคมหลังพุ่มไม้ที่ต้องหยุดนิ่งจึงติด · maxForced = สัดส่วนก้าวที่มีทางเดียวสูงสุด · minCount = จำนวนคำตอบขั้นต่ำ
 * bud: บัวตูมติดโคมธรรมดา 'lamp' โคมใหญ่ 'big' หรือไม่ติดโคม 'alone' · buds = จำนวนดอก · waves = ต้องหยุดครั้งเดียวแล้วบัวใต้อีกคนแผ่ต่อ · gain = ลำดับยากกว่าลานบัวธรรมดากี่เท่า
 * steps [ต่ำสุด, สูงสุด] ของคำตอบสั้นสุด · slack = กลีบที่เผื่อ · maxNaive = โอกาสที่เล่นไม่วางแผนแล้วได้ครบ
 */
const SLOT = {
  1: { slack: 4, minNaive: 0.18, maxNaive: 0.7, target: 0.4, maxCount: 200, steps: [5, 10], minChain: 2 },
  2: { slack: 2, maxNaive: 0.3, target: 0.12, maxCount: 60, steps: [8, 14], minChain: 3 },
  3: { slack: 2, maxNaive: 0.08, target: 0.02, maxCount: 12, steps: [10, 18], minChain: 3 },
};

const days = {
  1: ['lamps', [{ size: [5, 5], chains: [2, 1], has: {}, garden: 0, mirror: 0.3, steps: [6, 8], slack: 6, target: 0.6 }, { size: [5, 6], chains: [2], has: { lotus: 1 }, garden: 0, island: 0, target: 0.25 }, { size: [5, 6], chains: [3], has: { lotus: 1, friends: 1 }, garden: 0, island: 0 }]],
  2: ['place', [{ size: [5, 5], chains: [2, 1], has: { spares: 1 }, garden: 0, mirror: 0.2 }, { size: [5, 6], chains: [2, 2], has: { spares: 1 }, garden: 1, mirror: 0.4 }, { size: [5, 6], chains: [3, 1], has: { spares: 1, friends: 1 }, garden: 1, mirror: 0.6 }]],
  3: ['cover', [{ size: [4, 4], chains: [], garden: 1, steps: [8, 20] }, { size: [5, 5], chains: [], garden: 2, steps: [12, 24] }, { size: [5, 6], chains: [1], garden: 2, steps: [16, 30] }]],
  4: ['place', [{ size: [5, 5], chains: [2], has: { friends: 1, spares: 1 }, garden: 1, mirror: 0.3 }, { size: [5, 6], chains: [2, 1], has: { friends: 2, spares: 1 }, garden: 1, mirror: 0.6 }, { size: [5, 6], chains: [3], has: { friends: 2, spares: 1, lotus: 1 }, garden: 1, island: 0 }]],
  5: ['lamps', [{ size: [5, 6], chains: [3], has: { lotus: 1, friends: 1 }, garden: 0, island: 1, friendsMatter: true }, { size: [5, 7], chains: [4], has: { lotus: 1, friends: 2 }, garden: 0, island: 1, friendsMatter: true }, { size: [6, 7], chains: [3, 2], has: { lotus: 1, friends: 2 }, garden: 0, island: 2, friendsMatter: true }]],
  6: ['tables', [{ size: [5, 5], chains: [2], has: { tables: 2 }, garden: 1, mirror: 0.3 }, { size: [5, 6], chains: [2], has: { tables: 2, friends: 1 }, garden: 2 }, { size: [5, 7], chains: [2, 1], has: { tables: 3 }, garden: 2 }]],
  7: ['still', [{ size: [5, 6], chains: [2], slack: 2, steps: [7, 12], has: { lotus: 1, baskets: 1 }, garden: 1, island: 0 }, { size: [5, 6], chains: [2], has: { lotus: 2, baskets: 1 }, garden: 1, island: 0 }, { size: [5, 6], chains: [2, 1], has: { lotus: 2, baskets: 1, friends: 1 }, garden: 1, island: 0 }]],
  8: ['lamps', [{ size: [5, 5], chains: [1, 1], slack: 2, mirror: 0.2, has: { buddy: 1 }, garden: 0 }, { size: [5, 6], chains: [2, 1], has: { buddy: 1 }, garden: 1, mirror: 0.3 }, { size: [6, 6], chains: [2, 1], has: { buddy: 1, friends: 2 }, garden: 2, mirror: 0.3 }]],
  9: ['place', [{ size: [5, 5], chains: [2], has: { big: 1 }, garden: 1, mirror: 0.4 }, { size: [5, 6], chains: [2], has: { big: 1, spares: 1 }, garden: 1, mirror: 0.6 }, { size: [5, 7], chains: [2, 1], has: { big: 2, spares: 1 }, garden: 1, mirror: 0.6 }]],
  10: ['cover', [{ size: [4, 5], chains: [], has: { buddy: 1 }, garden: 1, steps: [6, 20] }, { size: [5, 6], chains: [], has: { buddy: 1 }, garden: 2, steps: [9, 28] }, { size: [6, 6], chains: [], has: { buddy: 1 }, garden: 2, steps: [12, 32] }]],
  11: ['place', [{ size: [5, 6], chains: [2], has: { big: 1, friends: 1, spares: 1 }, garden: 1 }, { size: [5, 7], chains: [2, 2], has: { big: 1, friends: 1, spares: 1 }, garden: 1, mirror: 0.5 }, { size: [6, 7], chains: [3], has: { big: 1, friends: 2, spares: 1 }, garden: 1 }]],
  12: ['lamps', [{ size: [5, 6], chains: [2], has: { buddy: 1, big: 1 }, garden: 0 }, { size: [6, 6], chains: [3], has: { buddy: 1, big: 1, friends: 1 }, garden: 1 }, { size: [6, 7], chains: [3, 1], has: { buddy: 1, big: 2, friends: 1 }, garden: 1, mirror: 0.6 }]],
  13: ['tables', [{ size: [5, 6], chains: [2], slack: 2, steps: [7, 12], has: { tables: 2, baskets: 1 }, garden: 1 }, { size: [5, 7], chains: [2], has: { tables: 3, baskets: 1 }, garden: 2 }, { size: [6, 7], chains: [3], has: { tables: 3, baskets: 1, friends: 1 }, garden: 2 }]],
  14: ['still', [{ size: [5, 5], chains: [1], has: { lotus: 1, big: 1 }, garden: 1, island: 0 }, { size: [5, 6], chains: [2], has: { lotus: 2, big: 1 }, garden: 1, island: 0 }, { size: [6, 7], chains: [2, 1], has: { lotus: 2, big: 2, friends: 1 }, garden: 1, island: 0 }]],
  15: ['still', [{ size: [5, 6], chains: [2], has: { lotus: 1, mist: [5, 2] }, garden: 1, island: 0 }, { size: [5, 7], chains: [2, 1], has: { lotus: 2, mist: [5, 3] }, garden: 1, island: 0 }, { size: [6, 7], chains: [3, 1], has: { lotus: 2, friends: 1, mist: [6, 3] }, garden: 1, island: 0 }]],
  16: ['lamps', [{ size: [5, 6], chains: [3], has: { friends: 1, mist: [5, 2] }, garden: 1, mirror: 0.4 }, { size: [5, 7], chains: [3, 1], has: { friends: 2, mist: [5, 3] }, garden: 2 }, { size: [6, 7], chains: [4], has: { friends: 2, lotus: 1, mist: [6, 3] }, garden: 1, island: 0 }]],
  17: ['cover', [{ size: [4, 6], chains: [], has: { boats: 1 }, water: true, garden: 0, steps: [8, 24] }, { size: [5, 6], chains: [], has: { boats: 1 }, water: true, garden: 1, steps: [12, 28] }, { size: [5, 7], chains: [], has: { boats: 1 }, water: true, garden: 1, steps: [16, 32] }]],
  18: ['place', [{ size: [5, 6], chains: [2], has: { boats: 1, spares: 1 }, water: true, garden: 0, mirror: 0.3 }, { size: [5, 7], chains: [2, 1], has: { boats: 1, spares: 1, friends: 1 }, water: true, garden: 0, mirror: 0.5 }, { size: [6, 7], chains: [2, 2], has: { boats: 2, spares: 1, friends: 1 }, water: true, garden: 0, mirror: 0.5 }]],
  19: ['lamps', [{ size: [5, 6], chains: [2], has: { lotus: 1, friends: 2 }, garden: 0, island: 1, friendsMatter: true }, { size: [6, 7], chains: [3], has: { lotus: 1, friends: 3 }, garden: 0, island: 2, friendsMatter: true }, { size: [6, 8], chains: [3, 2], has: { lotus: 1, friends: 3 }, garden: 0, island: 3, friendsMatter: true }]],
  20: ['still', [{ size: [5, 6], chains: [1], has: { lotus: 1, boats: 1 }, water: true, garden: 0, island: 0 }, { size: [5, 7], chains: [2], has: { lotus: 2, boats: 1 }, water: true, garden: 0, island: 0 }, { size: [6, 7], chains: [2, 1], has: { lotus: 2, boats: 2, baskets: 1 }, water: true, garden: 0, island: 0 }]],
  21: ['place', [{ size: [5, 6], chains: [2], has: { boats: 1, big: 1 }, water: true, garden: 0 }, { size: [5, 7], chains: [2], has: { boats: 1, big: 1, spares: 1 }, water: true, garden: 0 }, { size: [6, 7], chains: [2, 1], has: { boats: 2, big: 1, spares: 1 }, water: true, garden: 0, mirror: 0.5 }]],
  22: ['tables', [{ size: [5, 6], chains: [1], has: { boats: 1, tables: 2 }, water: true, garden: 0 }, { size: [5, 7], chains: [2], has: { boats: 1, tables: 3 }, water: true, garden: 0 }, { size: [6, 7], chains: [2], has: { boats: 2, tables: 3, friends: 1 }, water: true, garden: 0 }]],
  23: ['still', [{ size: [5, 6], chains: [1], has: { lotus: 1, big: 1, mist: [5, 2] }, garden: 1, island: 0 }, { size: [5, 7], chains: [2], has: { lotus: 2, big: 1, baskets: 1, mist: [5, 3] }, garden: 1, island: 0 }, { size: [6, 7], chains: [2, 1], has: { lotus: 2, big: 2, mist: [6, 3] }, garden: 1, island: 0 }]],
  24: ['cover', [{ size: [5, 5], chains: [1], garden: 1, steps: [12, 24] }, { size: [5, 7], chains: [1], garden: 2, steps: [18, 34] }, { size: [6, 7], chains: [2], garden: 2, steps: [22, 40] }]],
  25: ['place', [{ size: [5, 6], chains: [2, 1], has: { spares: 1, lotus: 1 }, garden: 1, mirror: 0.6, island: 0 }, { size: [5, 7], chains: [2, 1], has: { spares: 2 }, garden: 1, mirror: 0.6 }, { size: [6, 7], chains: [3, 1], has: { spares: 2, friends: 1 }, garden: 1, mirror: 0.6 }]],
  26: ['lamps', [{ size: [5, 6], chains: [2], has: { buddy: 1, lotus: 1 }, garden: 1, island: 0 }, { size: [6, 6], chains: [2, 1], has: { buddy: 1, lotus: 1, friends: 1 }, garden: 1, island: 0 }, { size: [6, 7], chains: [3, 1], has: { buddy: 1, lotus: 1, friends: 2 }, garden: 1, island: 0 }]],
  27: ['place', [{ size: [5, 6], chains: [2], has: { spares: 1, big: 1, lotus: 1 }, garden: 1, island: 0 }, { size: [6, 7], chains: [2, 1], has: { spares: 1, friends: 2, lotus: 1 }, garden: 1, island: 0 }, { size: [6, 7], chains: [2, 1], has: { spares: 2, friends: 1, lotus: 1 }, garden: 1, island: 0 }]],
  28: ['tables', [{ size: [5, 6], chains: [2], has: { tables: 2, mist: [5, 2] }, garden: 1 }, { size: [5, 7], chains: [2], has: { tables: 3, mist: [5, 3], baskets: 1 }, garden: 2 }, { size: [6, 7], chains: [3], has: { tables: 3, friends: 1, lotus: 1 }, garden: 1, island: 0 }]],
  29: ['tables', [{ size: [5, 7], chains: [2], has: { tables: 3, friends: 1 }, garden: 2 }, { size: [6, 7], chains: [3], has: { tables: 3, friends: 2, baskets: 1 }, garden: 2 }, { size: [6, 8], chains: [4], has: { tables: 3, friends: 2, lotus: 1 }, garden: 1, island: 0 }]],
  30: ['place', [{ size: [5, 6], chains: [2, 1], has: { spares: 1, big: 1 }, garden: 1 }, { size: [6, 7], chains: [2], has: { spares: 1, boats: 2, lotus: 1 }, water: true, garden: 0, island: 0 }, { size: [6, 7], chains: [3, 1], has: { spares: 2, big: 1, friends: 1 }, garden: 1 }]],
  31: ['lamps', [{ size: [6, 6], chains: [3], has: { lotus: 1, friends: 1, big: 1 }, garden: 1, island: 0 }, { size: [6, 7], chains: [3], has: { buddy: 1, lotus: 1, big: 1, friends: 1 }, garden: 1, island: 0 }, { size: [6, 8], chains: [4, 2], has: { lotus: 2, friends: 3, big: 1 }, garden: 1, friendsMatter: true, island: 0 }]],
};

/** ลานที่ซ่อนแสงจิ๋วของวัน: สลับไปมา ไม่ให้เดาได้ว่าอยู่ลานไหน */
/** ช่วงแรกเผื่อกลีบให้มากกว่า */
const EASIER = {
  3: { garden: 2, steps: [7, 13], minNaive: 0.2, target: 0.5 },
  7: { minNaive: 0.12, target: 0.3 },
  17: { size: [4, 5], garden: 1, steps: [6, 14], minNaive: 0.12, target: 0.4 },
  19: { slack: 6 },
  24: { size: [5, 4], steps: [8, 17], minNaive: 0.3, target: 0.5 },
  27: { slack: 6 },
  29: { size: [5, 6], slack: 6 },
  31: { slack: 6, steps: [5, 9] },
};
const early = (day, slot) => (day <= 7 && slot === 3 ? { maxCount: 30 } : {});
const secretSlot = (day) => [2, 1, 2, 3, 2, 1, 3][day % 7];

/**
 * ลานที่วาดใหม่หลังรีวิวรอบ 1 (ทับสูตรเดิมด้านบน): ทุกลานมีทางเลือกจริง และลานที่มีบัวต้องหยุดนิ่งจึงจะครบ
 */
const REBUILT = {
  'd01-1': { size: [5, 5], islands: [3], chains: [], has: { lotus: 1 }, garden: 0, slack: 6, steps: [4, 8], minWave: 3, minNaive: 0.2, maxNaive: 0.7, target: 0.45 },
  'd01-3': { size: [5, 6], islands: [2, 1], chains: [2], has: { lotus: 2 } },
  'd02-2': { size: [5, 6], islands: [], chains: [2, 2], has: { spares: 1 } },
  'd02-3': { size: [5, 6], islands: [2], chains: [3], has: { spares: 1, lotus: 1 }, minWave: 2 },
  'd04-1': { size: [5, 5], islands: [], chains: [2], has: { friends: 1, spares: 1 } },
  'd04-3': { size: [5, 6], islands: [2], chains: [2], has: { friends: 2, spares: 1, lotus: 1 }, friendsMatter: true, minWave: 2 },
  'd06-3': { size: [5, 7], islands: [2], chains: [2], has: { tables: 3, lotus: 1 }, minWave: 2 },
  'd08-3': { size: [6, 6], islands: [2], chains: [2], has: { buddy: 1, lotus: 1, friends: 1 }, minWave: 2 },
  'd09-1': { size: [5, 5], islands: [], chains: [2], has: { big: 1 } },
  'd09-3': { size: [5, 7], islands: [2], chains: [2], has: { big: 1, spares: 1, lotus: 1 }, minWave: 2 },
  'd10-1': { size: [4, 5], islands: [], chains: [], has: { buddy: 1 }, steps: [6, 20], garden: 2, minNaive: 0.12, noArch: true },
  'd10-3': { size: [6, 6], islands: [], chains: [], has: { buddy: 1 }, steps: [12, 32], garden: 2, noArch: true },
  'd11-1': { size: [5, 6], islands: [], chains: [2], has: { big: 1, friends: 1, spares: 1 } },
  'd11-3': { size: [6, 7], islands: [2], chains: [2], has: { big: 1, friends: 1, spares: 1, lotus: 1 }, minWave: 2 },
  'd12-2': { size: [6, 6], islands: [2], chains: [2], has: { buddy: 1, big: 1, lotus: 1 }, minWave: 2 },
  'd13-3': { size: [6, 7], islands: [3], chains: [2], has: { tables: 3, baskets: 1, lotus: 1 }, minWave: 2 },
  'd15-2': { size: [5, 7], islands: [2, 1], chains: [2], has: { lotus: 2, mist: [5, 3] } },
  'd17-2': { size: [5, 6], islands: [], chains: [], has: { boats: 1 }, water: true, steps: [12, 28], garden: 1 },
  // บัวตูมวันแรก: ก้าวขึ้นไปก็บาน -> โคมใหญ่ต้องได้แสงอีกทางมาก่อน -> ไม่มีโคมข้างบัวเลย ต้องตั้งเอง
  'd18-1': { sizes: [[5, 5], [5, 6]], islands: [2], chains: [2], has: {}, bud: 'lamp', garden: 1, minWave: 2 },
  'd18-2': { sizes: [[5, 6], [5, 7]], islands: [2], chains: [2], has: {}, bud: 'big', minWave: 2 },
  'd18-3': { sizes: [[5, 7], [6, 7], [5, 6]], islands: [2], chains: [2], has: { spares: 1, boats: 1 }, water: true, bud: 'alone', minWave: 2 },
  'd20-2': { sizes: [[5, 7], [6, 7]], islands: [2], chains: [2], sym: 0.3, has: { boats: 1, lotus: 1 }, water: true, bud: 'big', sealed: true, minWave: 2 },
  'd23-3': { sizes: [[6, 7], [5, 7]], islands: [3], chains: [2], has: { big: 1, mist: [6, 3] }, bud: 'big', minWave: 2 },
  'd21-3': { size: [6, 7], islands: [2], chains: [2], has: { boats: 1, spares: 1, lotus: 1, big: 1 }, water: true, minWave: 2 },
  'd22-2': { size: [5, 7], islands: [2], chains: [2], has: { boats: 1, tables: 2, lotus: 1 }, water: true, minWave: 2 },
  'd24-1': { sizes: [[5, 4], [4, 5], [5, 5], [6, 4]], islands: [], chains: [1], steps: [8, 22], garden: 1, minNaive: 0.12, maxForced: 0.6 },
  'd24-2': { size: [5, 7], islands: [], chains: [2], steps: [18, 34], garden: 2 },
  'd25-3': { size: [6, 7], islands: [2], chains: [2, 1], has: { spares: 2, lotus: 1 }, minWave: 2 },
  'd25-2': { sizes: [[5, 7], [6, 6]], islands: [2], chains: [2], has: { spares: 2 }, bud: 'alone', minWave: 2 },
  'd26-3': { size: [6, 6], islands: [2], chains: [2], has: { buddy: 1, lotus: 1, friends: 1 }, arch: true, minCount: 1 },
  'd27-1': { size: [5, 6], islands: [2], chains: [], has: { spares: 1, big: 1, lotus: 1 }, slack: 6 },
  'd27-3': { size: [6, 7], islands: [2], chains: [2, 1], has: { spares: 2, lotus: 1, friends: 1 }, minWave: 2 },
  'd28-3': { sizes: [[6, 7], [5, 7]], islands: [2], chains: [2], has: { tables: 3 }, bud: 'big', minWave: 2 },
  'd29-2': { sizes: [[6, 7], [5, 7]], islands: [2], chains: [3], has: { tables: 2, friends: 1 }, friendsMatter: true, bud: 'big', minWave: 2 },
  'd30-3': { sizes: [[6, 7], [5, 7], [6, 6]], islands: [2], chains: [2], sym: 0.5, has: {}, bud: 'big', buds: 2, sealed: true, minWave: 2 },
  'd31-2': { sizes: [[6, 7], [6, 6]], islands: [2], chains: [2], has: { buddy: 1, lotus: 1, friends: 1 }, sym: 0.5, bud: 'big', sealed: true, waves: true, minWave: 2 },
};

/**
 * รอบ 2 (ทับทั้งสองชุดด้านบน): กลีบเผื่อตามบทบาทของลาน และทางที่เดินไปเองต้องไม่ใช่ทางสั้นที่สุดเสมอ
 * slack (มีพานกลีบ = 2 เสมอ เพราะเผื่อมากกว่านั้นพานก็ไม่จำเป็น): ลานที่สอนสิ่งใหม่ 8 · อุ่นเครื่อง 6 · คิด 4 · ไขใจ 2-4 · สวนกว้าง 10
 * maxLeaf = โอกาสที่คนทั่วไปได้ก้าวเบาเอง · minWin = โอกาสที่เขาได้ 3 แสงในรอบเดียว · maxGreedy = โอกาสที่คนไม่วางแผนได้ 3 แสง
 * bases = ลายเดียวกันทั้งวัน · allMist = หมอกคลุมทั้งลาน · open = ชอบลานที่มีหลายคำตอบ
 */
const EASY = { maxCount: Infinity, minCount: 3, maxLeaf: 0.45, minWin: 0.4, minNaive: 0.1, maxNaive: 0.75, target: 0.4, steps: [5, 11], slack: 6, maxForced: 0.6 };
const TEACH = { ...EASY, slack: 8 };
const THINK = { maxCount: Infinity, minCount: 3, maxLeaf: 0.4, minWin: 0.08, maxNaive: 0.35, target: 0.12, steps: [7, 15], slack: 4, minWave: 2 };
const SOLVE = { maxCount: 150, minCount: 2, maxLeaf: 0.4, minWin: 0.02, maxGreedy: 0.15, maxNaive: 0.09, target: 0.03, steps: [9, 19], slack: 2, minWave: 2 };
const ROUND2 = {
  // รอบ 3 สัปดาห์แรก: ลานที่ 3 นุ่มลง ลานละหนึ่ง "อ๋อ" (บัวไกลจุดไฟทั้งแถว · โคมในมือรับวงบัวแล้วส่งต่อ · ปูห้องแรกให้ครบก่อนผ่านประตู · รับเพื่อนก่อนถึงบัว · โต๊ะ 3 อยู่หน้าเรา แต่ยังไม่ถึงคิว)
  'd01-3': { ...SOLVE, maxCount: 400, minCount: 3, maxLeaf: 0.7, maxNaive: 0.35, maxGreedy: 1, slack: 4, steps: [8, 16], sizes: [[5, 6], [6, 6], [5, 7]], islands: [5], chains: [2], has: { lotus: 2 }, garden: 0, minWave: 5, minWin: 0.25 },
  'd03-3': { slack: 0, bases: [['....', '....', '.L#L', '....', '....', '....'], ['....', '....', 'L#.L', '....', '....', '....'], ['.....', '.....', '#L.L#', '.....', '.....']], islands: [], chains: [], has: {}, minCount: 2, maxCount: 40, minNaive: 0.1, maxNaive: 0.4, target: 0.4, steps: [14, 22] },
  'd04-3': { ...SOLVE, maxCount: 400, minCount: 3, maxLeaf: 0.7, maxNaive: 0.35, maxGreedy: 1, slack: 4, steps: [8, 16], sizes: [[5, 6], [6, 6]], islands: [2], chains: [2], has: { lotus: 1, friends: 1 }, friendsMatter: true, minWin: 0.2 },
  'd06-3': { ...SOLVE, maxCount: 400, minCount: 3, maxLeaf: 0.7, maxNaive: 0.35, maxGreedy: 1, slack: 4, steps: [8, 16], sizes: [[5, 5], [5, 6]], islands: [2], chains: [2], has: { lotus: 1, tables: 3 }, minWin: 0.12 },
  'd01-1': { ...TEACH, sizes: [[5, 5], [5, 6], [6, 5]], islands: [2], chains: [1], has: { lotus: 1 }, garden: 0, maxLeaf: 0.55, minWave: 2, steps: [4, 10], time: 2 },
  'd02-1': { ...TEACH, sizes: [[5, 5], [5, 6]], islands: [], nooks: [1], chains: [2], has: { spares: 1 } },
  'd02-2': { ...THINK, sizes: [[5, 6], [6, 6]], islands: [], nooks: [2], chains: [2], has: { spares: 1 }, minWave: 0 },
  'd02-3': { ...SOLVE, sizes: [[5, 6], [6, 6], [5, 7]], islands: [], nooks: [2], chains: [2, 1], has: { spares: 1, lotus: 1 }, garden: 3, slack: 4, steps: [8, 16], minWave: 3, maxNaive: 0.35, maxGreedy: 1, maxLeaf: 0.8 },
  'd04-1': { ...TEACH, sizes: [[5, 5], [6, 5], [5, 6]], islands: [], nooks: [1], chains: [3], has: { friends: 1, spares: 1 }, minWin: 0.3 },
  'd04-2': { ...THINK, sizes: [[5, 6], [6, 6]], islands: [], nooks: [2], chains: [1], has: { friends: 2, spares: 1 }, minWave: 0 },
  // วันที่ 5 สวนกว้าง: ที่ว่างเยอะ เพื่อนหลายคน เดินได้หลายแบบ
  'd05-1': { ...EASY, open: true, slack: 8, sizes: [[6, 6], [5, 8]], islands: [1], chains: [3], has: { lotus: 1, friends: 1 }, friendsMatter: true, garden: 0, minWave: 1, minNaive: 0.12, minWin: 0.35, steps: [6, 14] },
  'd05-2': { ...THINK, open: true, slack: 10, size: [6, 7], islands: [2], chains: [3], has: { lotus: 1, friends: 2 }, friendsMatter: true, garden: 0, minCount: 40, maxNaive: 0.5, minWin: 0.15 },
  'd05-3': { ...SOLVE, open: true, slack: 10, size: [6, 8], islands: [3], chains: [3], has: { lotus: 2, friends: 3 }, friendsMatter: true, garden: 0, minCount: 60, maxCount: Infinity, maxNaive: 0.35, target: 0.2, maxGreedy: 0.7, minWin: 0.1, nodes: 120000 },
  'd06-1': { ...TEACH, sizes: [[5, 5], [5, 6]], islands: [], chains: [2], has: { tables: 2 } },
  'd06-2': { ...THINK, sizes: [[5, 6], [6, 6]], islands: [], chains: [2, 1], has: { tables: 2, friends: 1 }, minWave: 0 },
  // วันที่ 7 ลานจิ๋ว: ลานเล็กที่สุดของเดือน ลานละหนึ่งความคิด
  'd07-1': { ...TEACH, slack: 2, sizes: [[4, 5], [5, 5]], islands: [1], chains: [1], has: { lotus: 1, baskets: 1 }, minWave: 1, minChain: 1, minCount: 2, steps: [2, 10], maxForced: 0.8, minWin: 0.2, maxLeaf: 0.75, minNaive: 0.08 },
  'd07-2': { ...THINK, slack: 2, sizes: [[5, 4], [4, 5], [5, 5]], islands: [1], chains: [], has: { lotus: 1, baskets: 1 }, minWave: 1, minChain: 1, steps: [3, 12], minCount: 1, minWin: 0.02, maxForced: 0.8, maxLeaf: 0.75 },
  'd07-3': { ...SOLVE, slack: 2, sizes: [[5, 5], [5, 6], [4, 6]], islands: [1], chains: [], has: { lotus: 1, baskets: 1, friends: 1 }, steps: [4, 15], minWave: 1, minChain: 1, maxForced: 0.8, minWin: 0.05, time: 1.5, minCount: 1, maxLeaf: 0.75 },
  'd08-1': { ...TEACH, sizes: [[5, 5], [6, 5]], islands: [], chains: [1, 1], has: { buddy: 1 } },
  'd08-2': { ...THINK, sizes: [[5, 6], [6, 6]], islands: [], chains: [2, 1], has: { buddy: 1 }, minWave: 0 },
  'd09-2': { ...THINK, time: 2, sizes: [[5, 6], [6, 6]], islands: [], nooks: [1], chains: [], has: { big: 1, spares: 1 }, minChain: 1, minWave: 0 },
  'd09-3': { ...SOLVE, sizes: [[5, 7], [6, 6]], islands: [2], nooks: [1], chains: [], has: { big: 1, spares: 1, lotus: 1 } },
  // วันที่ 11 ลายเดียวสามลาน: โคมในมือ -> เพิ่มโคมใหญ่ -> เพิ่มเพื่อนกับลานบัว
  'd11-1': { ...EASY, islands: [], chains: [], has: { spares: 1 }, minWin: 0.3, garden: 0, motif: { sizes: [[5, 6], [6, 6]], sym: 1, islands: [], nooks: [1], chains: [2], garden: 0, has: {} } },
  'd11-2': { ...THINK, islands: [], chains: [], has: { spares: 1, big: 1 }, minWave: 0, garden: 1 },
  'd11-3': { ...SOLVE, islands: [1], chains: [], has: { spares: 1, big: 1, friends: 1, lotus: 1 }, garden: 0, minWave: 1 },
  'd12-1': { ...EASY, sizes: [[5, 6], [6, 6]], islands: [], chains: [2], has: { buddy: 1, big: 1 }, minWin: 0.25 },
  'd12-3': { ...SOLVE, slack: 4, sizes: [[6, 7], [6, 6]], islands: [2], chains: [2], has: { buddy: 1, big: 1, friends: 1, lotus: 1 }, minWin: 0.03, maxLeaf: 0.45 },
  'd13-1': { ...EASY, slack: 2, sizes: [[5, 6], [5, 5], [6, 5]], islands: [], chains: [2], has: { tables: 2, baskets: 1 }, minWin: 0.3 },
  'd13-3': { ...SOLVE, slack: 2, sizes: [[6, 7], [6, 6]], islands: [3], chains: [2], has: { tables: 3, baskets: 1, lotus: 1 } },
  'd14-1': { ...EASY, sizes: [[5, 5], [5, 6], [6, 5]], islands: [2], chains: [], has: { lotus: 1, big: 1 }, minWave: 2 },
  'd14-2': { ...THINK, sizes: [[5, 6], [6, 6]], islands: [2, 1], chains: [], has: { lotus: 2, big: 1 } },
  'd14-3': { ...SOLVE, sizes: [[6, 7], [6, 6]], islands: [2], chains: [2], has: { lotus: 2, big: 1, friends: 1 } },
  'd15-1': { ...TEACH, sizes: [[5, 6], [6, 5]], islands: [2], chains: [1], has: { lotus: 1, mist: [5, 2] }, minWave: 2 },
  'd15-2': { ...THINK, sizes: [[5, 7], [6, 6]], islands: [2, 1], chains: [2], has: { lotus: 2, mist: [5, 3] } },
  'd15-3': { ...SOLVE, slack: 4, sizes: [[6, 7], [6, 6]], islands: [2], chains: [3], has: { lotus: 2, friends: 1, mist: [6, 3] } },
  // วันที่ 16 หมอกคลุมทั้งลาน: ลานเล็ก กลีบเหลือเฟือ เดินสำรวจได้
  'd16-1': { ...EASY, slack: 8, sizes: [[4, 5], [5, 4], [5, 5]], islands: [], chains: [2, 1], has: { friends: 1 }, allMist: true },
  'd16-2': { ...THINK, slack: 6, sizes: [[5, 6], [6, 5]], islands: [1], chains: [3], has: { lotus: 1 }, allMist: true, minWave: 1, minWin: 0.1, nodes: 200000 },
  'd16-3': { ...SOLVE, slack: 6, sizes: [[5, 6], [6, 6]], islands: [2], chains: [2], has: { lotus: 1, friends: 1 }, allMist: true, minWin: 0, maxGreedy: 0.2, maxNaive: 0.12, maxCount: Infinity, nodes: 200000 },
  'd18-1': { ...TEACH, sizes: [[5, 5], [5, 6]], islands: [2], chains: [2], has: {}, bud: 'lamp', minWave: 2 },
  'd18-3': { ...SOLVE, sizes: [[5, 7], [6, 7], [5, 6]], islands: [1], chains: [1], has: { spares: 1, boats: 1 }, water: true, bud: 'alone', minWave: 1, minChain: 1, minWin: 0.05, time: 1.5, maxLeaf: 0.7, nodes: 120000 },
  'd19-1': { ...EASY, sizes: [[5, 6], [6, 6]], islands: [2], chains: [], has: { lotus: 1, friends: 2 }, friendsMatter: true, minWave: 2 },
  'd19-3': { ...SOLVE, slack: 4, sizes: [[6, 8], [6, 7]], islands: [2, 1], chains: [2], has: { lotus: 2, friends: 3 }, friendsMatter: true, maxGreedy: 0.1 },
  // วันที่ 20 ลานจิ๋วริมน้ำ
  'd20-1': { ...EASY, slack: 4, sizes: [[5, 5], [5, 6]], islands: [1], chains: [1], water: true, has: { boats: 1, lotus: 1 }, minWave: 1, minChain: 1, minCount: 2, steps: [3, 12], maxForced: 0.8, minWin: 0.2, minNaive: 0.08, maxLeaf: 0.75 },
  'd20-2': { ...THINK, slack: 2, sizes: [[5, 5], [5, 6]], islands: [1], chains: [], water: true, bud: 'big', has: { boats: 1 }, minWave: 1, minChain: 1, steps: [4, 14], minWin: 0, minCount: 2, maxLeaf: 0.5, maxForced: 0.7 },
  // d20-3 วางผังเอง (บัวฝั่งนี้ส่งแสงข้ามน้ำไปปลุกบัวตูมอีกฝั่ง) เครื่องสร้างยังวางเรือบนผังแบบนี้ไม่ได้ ให้แก้ผังใน JSON แล้วรวมด้วย assemble.mjs
  'd20-3': { ...SOLVE, slack: 3, bases: [['.~~...', '.~DU~L', '.O~..~', '..~...', '..~L..'], ['.~....', '.~DU~L', '.O~..~', '..~...', '..~L..']], islands: [], chains: [], water: true, bud: 'big', has: { boats: 1, lotus: 1 }, minWave: 1, minChain: 1, minWin: 0.03, maxLeaf: 0.7, maxForced: 0.8, steps: [9, 17] },
  'd21-1': { ...EASY, sizes: [[5, 6], [6, 6]], islands: [], chains: [2], has: { boats: 1, big: 1 }, water: true },
  'd21-2': { ...THINK, sizes: [[5, 7], [6, 7]], islands: [], nooks: [1], chains: [], has: { boats: 1, big: 1, spares: 1 }, water: true, minChain: 1, minWave: 0, minWin: 0.04, nodes: 120000 },
  'd21-3': { ...SOLVE, sizes: [[6, 7]], islands: [1], nooks: [1], chains: [], has: { boats: 1, spares: 1, lotus: 1, big: 1 }, water: true, minWave: 1, minChain: 1, minWin: 0, maxLeaf: 0.5, nodes: 120000 },
  'd22-1': { ...EASY, sizes: [[5, 6], [6, 6]], islands: [], chains: [1, 1], has: { boats: 1, tables: 2 }, water: true, minWin: 0.3 },
  'd22-2': { ...THINK, sizes: [[5, 7], [6, 7]], islands: [2], chains: [1], has: { boats: 1, tables: 2, lotus: 1 }, water: true, maxGreedy: 0.5 },
  'd22-3': { ...SOLVE, sizes: [[6, 7]], islands: [1], chains: [1], has: { boats: 1, tables: 2, friends: 1, lotus: 1 }, water: true, minWave: 1, minChain: 1, minWin: 0.05, time: 1.5, maxLeaf: 0.6, maxGreedy: 0.2 },
  // วันที่ 23 หมอกคลุมทั้งลานอีกครั้ง คราวนี้มีโคมใหญ่และบัวตูม
  'd23-1': { ...EASY, slack: 8, sizes: [[5, 5], [5, 4]], islands: [2], chains: [], has: { lotus: 1, big: 1 }, allMist: true, minWave: 2 },
  'd23-2': { ...THINK, slack: 6, sizes: [[5, 6], [5, 5], [6, 6]], islands: [1], chains: [], has: { lotus: 1, big: 1 }, allMist: true, minWave: 1, minChain: 1, minWin: 0.02, nodes: 200000 },
  'd23-3': { ...SOLVE, slack: 4, sizes: [[5, 6], [6, 6]], islands: [2], chains: [1], has: {}, bud: 'big', allMist: true, minWin: 0, maxCount: Infinity, maxLeaf: 0.5, nodes: 200000 },
  // วันที่ 25 ลายเดียวสามลาน: ลานบัวกับโคมในมือ -> บัวตูมกับโคมในมือสองดวง -> โคมใหญ่ปลุกบัว
  'd25-1': { ...EASY, islands: [], chains: [], has: { spares: 1, lotus: 1 }, minWave: 1, minChain: 1, minCount: 2, steps: [4, 14], minWin: 0.1, minNaive: 0.08, maxLeaf: 0.75, maxForced: 0.7, garden: 0, motif: { sizes: [[5, 7], [6, 6], [6, 7]], sym: 0, islands: [1], nooks: [1], chains: [2], garden: 0, has: { lotus: 1 } } },
  'd25-2': { ...THINK, slack: 6, islands: [], chains: [], has: { spares: 2 }, bud: 'alone', minWave: 1, minChain: 1, minCount: 2, minWin: 0, maxLeaf: 0.7, maxForced: 0.65, garden: 0 },
  'd25-3': { ...SOLVE, islands: [], chains: [], has: { spares: 1, friends: 1 }, bud: 'big', minWave: 1, minChain: 1, minWin: 0, maxLeaf: 0.6, garden: 0 },
  'd26-1': { ...EASY, sizes: [[5, 6], [6, 6]], islands: [2], chains: [1], has: { buddy: 1, lotus: 1 }, minWave: 2, minWin: 0.25 },
  // วันที่ 27 สวนกว้าง: คำตอบมีมาก แต่ยังมีลำดับให้คิด
  'd27-1': { ...EASY, open: true, slack: 8, size: [6, 6], islands: [], nooks: [1], chains: [2, 1], has: { spares: 1, friends: 1 }, garden: 0, minCount: 20, minWin: 0.3, nodes: 200000 },
  'd27-2': { ...THINK, open: true, slack: 10, size: [6, 7], islands: [1], nooks: [1], chains: [2], has: { spares: 1, friends: 2, lotus: 1 }, friendsMatter: true, garden: 0, minCount: 40, maxNaive: 0.4, minWave: 1 },
  'd27-3': { ...SOLVE, open: true, slack: 8, size: [6, 8], islands: [2], nooks: [1], chains: [2], has: { spares: 1, lotus: 1, friends: 2 }, friendsMatter: true, garden: 0, minCount: 30, maxCount: Infinity, maxNaive: 0.12, minWin: 0.02, nodes: 120000 },
  'd08-3': { ...SOLVE, slack: 4, sizes: [[5, 6], [6, 6]], islands: [1], chains: [3], has: { buddy: 1, friends: 1, lotus: 1 }, minWave: 1, minWin: 0.05, time: 1.5, maxLeaf: 0.6, maxGreedy: 0.2 },
  'd28-3': { ...SOLVE, slack: 4, sizes: [[6, 7], [6, 6]], islands: [2], chains: [3], has: { tables: 3 }, bud: 'big', minWin: 0.05, maxLeaf: 0.5, maxForced: 0.6, time: 2 },
  'd28-1': { ...EASY, sizes: [[5, 6], [6, 6]], islands: [], chains: [3], has: { tables: 2, mist: [5, 2] } },
  'd28-2': { ...THINK, slack: 2, sizes: [[5, 7], [6, 6]], islands: [], chains: [2, 1], has: { tables: 3, baskets: 1, mist: [5, 3] }, minWave: 0 },
  'd29-1': { ...EASY, slack: 8, sizes: [[5, 6], [6, 6]], islands: [], chains: [2, 1], has: { tables: 3, friends: 1 }, minWin: 0.25, steps: [6, 14] },
  'd29-2': { ...THINK, sizes: [[6, 7], [5, 7]], islands: [1], chains: [2], has: { tables: 2, friends: 1 }, bud: 'big', minWave: 1, minWin: 0.12, time: 1.5, maxGreedy: 0.5, maxLeaf: 0.5 },
  'd29-3': { ...SOLVE, slack: 4, sizes: [[6, 8], [6, 7]], islands: [3], chains: [2], has: { tables: 3, friends: 2, lotus: 1 }, friendsMatter: true, maxGreedy: 0.1 },
  'd30-1': { ...EASY, sizes: [[5, 6], [6, 6]], islands: [], nooks: [1], chains: [2], has: { spares: 1, big: 1 } },
  'd31-1': { ...EASY, slack: 8, sizes: [[6, 6], [6, 7]], islands: [2], chains: [3], has: { lotus: 1, friends: 1, big: 1 }, minWave: 2, minWin: 0.25, steps: [6, 14] },
  'd31-3': { ...SOLVE, slack: 4, sizes: [[6, 8]], islands: [3], chains: [4], has: { friends: 3 }, friendsMatter: true, bud: 'big', maxGreedy: 0.05, minWave: 3, nodes: 120000 },
};

/**
 * รอบ 4 (ทับทุกชุดด้านบน): ลานที่ 3 ที่ทางแรกที่เห็นพาไปถึงซุ้มพร้อมโคมเกินครึ่ง แต่ยังไม่ครบ ต้องเปลี่ยนความคิดหนึ่งข้อ
 * decoy = ต้องเทียบกันไม่เกินกี่ทางจึงเห็นคำตอบ (ดู decoyOf ใน generate.mjs) กลีบเผื่อห้ามเกินของเดิม เครื่องหมายก้าวเบาที่ได้ไปแล้วจะได้ไม่หาย
 */
const DECOY = { ...SOLVE, decoy: 16, maxCount: 400, minCount: 4, minWin: 0, maxLeaf: 0.7, maxNaive: 0.12, maxGreedy: 0.2, minWave: 1, minChain: 1, steps: [8, 20], nodes: 120000 };
const ROUND4 = {
  'd08-3': { ...DECOY, slack: 4, sizes: [[5, 6], [6, 6], [6, 7]], islands: [2], chains: [2], has: { buddy: 1, friends: 1, lotus: 2 } },
  'd11-3': { ...DECOY, slack: 2, bases: [['LL.LL', '##...', 'L....', '##...', '.....', '.....']], islands: [1], chains: [], has: { spares: 1, big: 1, friends: 1, lotus: 2 }, garden: 0 },
  'd12-3': { ...DECOY, slack: 4, sizes: [[6, 7], [6, 6]], islands: [2], chains: [2], has: { buddy: 1, big: 1, friends: 1, lotus: 2 } },
  'd14-3': { ...DECOY, slack: 2, sizes: [[6, 7], [6, 6]], islands: [2], chains: [2], has: { lotus: 2, big: 1, friends: 1 } },
  'd18-3': { ...DECOY, slack: 2, sizes: [[5, 7], [6, 6], [6, 7]], islands: [2], chains: [1], has: { spares: 1, friends: 1 }, bud: 'alone', gain: 1.5, minCount: 2 },
  'd21-3': { ...DECOY, slack: 2, sizes: [[6, 7]], islands: [2], chains: [1], has: { boats: 1, spares: 1, lotus: 2, big: 1 }, water: true },
  'd19-3': { ...DECOY, slack: 4, sizes: [[6, 8], [6, 7]], islands: [2, 1], chains: [2], has: { lotus: 2, friends: 3 } },
  'd25-3': { ...DECOY, slack: 2, bases: [['......', '#.....', 'L#..#.', '#...#L', '..L..#', '..L...', '......']], islands: [], chains: [], has: { big: 1, friends: 1, lotus: 2 }, garden: 0, minCount: 3 },
  'd27-3': { ...DECOY, slack: 8, size: [6, 8], islands: [2], nooks: [1], chains: [2], has: { spares: 1, lotus: 1, friends: 2 }, garden: 0, maxCount: Infinity },
  'd28-3': { ...DECOY, slack: 4, sizes: [[6, 7], [6, 6]], islands: [2], chains: [3], has: { tables: 2, big: 1, lotus: 1 }, minCount: 2 },
  'd31-3': { ...DECOY, decoy: 4, slack: 4, sizes: [[6, 8], [6, 7]], islands: [2], chains: [3], has: { lotus: 2, friends: 2, big: 1 } },
  // ลานปูกลีบที่จบได้มากกว่าหนึ่งทาง เพื่อให้มีโจทย์แถม "เข้าซุ้มจากช่องที่ผีเสื้อเกาะ"
  'd17-3': { stamp: false, size: [5, 7], chains: [], has: { boats: 1 }, water: true, garden: 2, steps: [16, 32], minCount: 4, maxCount: 60, maxNaive: 0.12, minChain: 3 },
};

/**
 * รอบ 5: ลานที่ 3 สี่ลานมีความคิดคนละข้อ (idea ใน generate.mjs) แทนซอกตันแบบเดิม พุ่มไม้น้อยเพื่อให้อ่านออกก่อนเดิน
 * และลานที่ 1 ของวันที่ 24, 25, 29 กับลานที่ 2 ของวันที่ 24 นุ่มลง ให้คนที่ไม่วางแผนผ่านได้เอง
 */
const ROUND5 = {
  'd24-1': { sizes: [[4, 4], [5, 3], [4, 5]], islands: [], chains: [1], steps: [8, 18], garden: 2, minNaive: 0.25, minAll: 0.25, maxForced: 0.7, target: 0.35 },
  'd24-2': { sizes: [[5, 5], [4, 5], [4, 6]], islands: [], chains: [2], steps: [12, 26], garden: 2, minNaive: 0.1, minAll: 0.09, maxForced: 0.65, target: 0.12 },
  // ซุ้มอยู่ฝั่งเดียวกับเรา: ข้ามไปแล้วต้องกลับ จึงต้องเหลือทางกลับบ้านไว้
  'd17-3': { stamp: true, water: true, bases: [['..P~P.', '...~..', '...~..', '..Q~Q.', '...~..', '...~..']], islands: [], chains: [], has: { boats: 2 }, garden: 0, steps: [20, 32] },
  'd24-3': { bases: [['......', '......', '......', '......', '..LL..', '..LL..', '.....#']], islands: [], chains: [], garden: 0, steps: [30, 40], maxCount: 400 },
  'd25-1': { ...EASY, bases: [['#....#', '...###', 'L#...#', '#.#..L', '..L...', '..L...', '......']], islands: [], chains: [], has: { spares: 1 }, minWave: 0, minChain: 1, minCount: 3, steps: [4, 14], minWin: 0.2, minNaive: 0.18, maxLeaf: 0.75, maxForced: 0.6, garden: 0 },
  'd29-1': { ...EASY, slack: 8, sizes: [[5, 6]], islands: [], chains: [3], has: { tables: 2, friends: 1 }, minWin: 0.4, minNaive: 0.22, steps: [5, 12] },
  'd14-3': { ...DECOY, decoy: 0, idea: 'afar', slack: 2, sizes: [[6, 7], [6, 6]], islands: [], chains: [3, 2], has: { lotus: 1, big: 1, friends: 2 }, maxLeaf: 0.5, garden: 2 },
  'd19-3': { ...DECOY, decoy: 0, idea: 'gather', slack: 4, sizes: [[6, 7], [6, 6]], islands: [3], chains: [2], has: { lotus: 1, friends: 3 }, garden: 2 },
  'd21-3': { ...DECOY, decoy: 0, idea: 'ferry', slack: 2, sizes: [[6, 7]], islands: [2], chains: [1], has: { boats: 2, big: 1, lotus: 1, friends: 1 }, water: true, garden: 0 },
};

/**
 * รอบ 6: เลิกซอกตันกับโคมในมือในวันที่ 9, 25 และ 30 และเปลี่ยนลานที่ 3 ที่คนวางแผนชนะตั้งแต่ความคิดแรก
 * d25-1, d30-1 และ d31-3 ในเกมตอนนี้คัดนอกสูตรนี้ (รอบ 7 ดู GDD ข้อ 5) สร้างใหม่จากสูตรจะได้ลานแบบเดิม
 */
const ROUND6 = {
  'd09-2': { ...THINK, sizes: [[6, 6], [6, 5]], islands: [], chains: [2], has: { buddy: 1, big: 1 }, minWave: 0, minChain: 1 },
  'd30-1': { ...EASY, sizes: [[5, 6], [6, 6]], islands: [], chains: [3], has: { big: 1, lotus: 1, friends: 1 }, minWave: 1 },
  'd09-3': { ...DECOY, slack: 2, sizes: [[5, 7], [6, 6], [5, 6]], islands: [], chains: [3], has: { big: 2, lotus: 1, friends: 1 }, garden: 2 },
  'd22-3': { ...DECOY, slack: 4, sizes: [[6, 7]], islands: [1], chains: [2], has: { boats: 1, tables: 2, lotus: 2, friends: 1 }, water: true, garden: 0, minCount: 2 },
  'd18-3': { ...DECOY, slack: 2, sizes: [[6, 6], [6, 7], [5, 7]], islands: [2], chains: [2], bud: 'big', has: { friends: 2 }, garden: 2, minCount: 2 },
};

/** ลานที่มีทางล่อ ตัวตรวจด่านเช็กว่ายังล่ออยู่ */
/** รอบ 9: ลานไขใจที่กรรมการผ่านด้วยแผนแรก วันที่ 1 ล่อเบา ๆ มีคำตอบหลายทาง ส่วนวันที่ 30 เป็นคืนก่อนวันใหญ่ */
const ROUND8 = {
  'd01-3': { ...DECOY, decoy: 6, slack: 4, sizes: [[5, 6], [5, 7], [6, 6]], islands: [2], chains: [2], has: { lotus: 2 }, garden: 0, minCount: 6, maxCount: 600, maxNaive: 0.3, steps: [8, 14] },
  'd30-3': { ...DECOY, slack: 2, sizes: [[6, 7], [6, 6]], islands: [2], chains: [2], bud: 'big', has: { friends: 1 }, garden: 2, minCount: 2 },
  'd15-3': { ...DECOY, decoy: 8, slack: 4, sizes: [[6, 7], [6, 6]], islands: [2], chains: [2], has: { lotus: 2, friends: 1, mist: [6, 3] }, garden: 0, minCount: 4 },
  'd19-2': { ...DECOY, decoy: 8, slack: 4, sizes: [[6, 6], [6, 7]], islands: [2], chains: [2], has: { lotus: 1, friends: 2 }, garden: 2, minCount: 3 },
};
export const DECOYS = Object.entries({ ...ROUND4, ...ROUND5, ...ROUND6, ...ROUND8 }).filter(([, r]) => r.decoy).map(([id]) => id);

const rebuilt = (day, slot) => {
  const id = `d${String(day).padStart(2, '0')}-${slot}`;
  const spec = ROUND8[id] ?? ROUND6[id] ?? ROUND5[id] ?? ROUND4[id] ?? ROUND2[id] ?? REBUILT[id];
  return spec ? { stamp: true, garden: 1, water: false, minCount: 2, maxForced: 0.55, ...spec } : {};
};

const list = [];
for (const [dayText, [kind, slots]] of Object.entries(days)) {
  const day = Number(dayText);
  slots.forEach((s, i) => {
    const slot = i + 1;
    const cover = kind === 'cover' ? { slack: 0, maxCount: [60, 60, 40][i], maxNaive: 1 } : {};
    list.push({ ...SLOT[slot], ...early(day, slot), ...cover, id: `d${String(day).padStart(2, '0')}-${slot}`, day, slot, kind, ...s, ...(slot === 1 ? EASIER[day] : {}), ...rebuilt(day, slot), secret: secretSlot(day) === slot });
  });
}

// ลานลับประจำช่วง: ยากและสวยที่สุดของช่วงนั้น
const secrets = [
  { size: [5, 7], chains: [4, 1], has: { lotus: 1, friends: 2, spares: 1 }, kind: 'lamps', garden: 1, island: 0 },
  { size: [6, 7], chains: [2, 1], has: { buddy: 1, big: 2, lotus: 1 }, kind: 'lamps', garden: 1, island: 0 },
  { size: [6, 8], chains: [2, 1], has: { boats: 2, friends: 2, lotus: 1 }, kind: 'lamps', water: true, garden: 0, island: 0 },
  { size: [6, 8], chains: [2, 2], has: { spares: 2, big: 1, friends: 1 }, kind: 'place', garden: 1 },
  { size: [6, 8], chains: [4, 2], has: { lotus: 2, friends: 3, tables: 2 }, kind: 'lamps', garden: 1, friendsMatter: true, island: 0 },
];
secrets.forEach((s, i) => list.push({ ...SLOT[3], slack: 0, steps: [12, 20], id: `s${i + 1}`, day: 0, slot: 0, ...s }));

// ลานแรกก่อนเข้าสู่ระบบ
list.push({ ...SLOT[1], id: 't1', day: 0, slot: 0, kind: 'lamps', size: [4, 4], chains: [3], has: {}, garden: 0, mirror: 0, steps: [4, 7], minChain: 3, maxNaive: 0.95, hand: true });

// ลานเดินเล่น: แม่แบบหนึ่งตัวอักษร = หนึ่งแนวคิด วันหนึ่งเปิด 5 ลาน (วันแรก 12) ใช้เฉพาะสิ่งที่เปิดตัวแล้วในวันนั้น และส่วนใหญ่ใช้สิ่งใหม่ของสัปดาห์นั้น
const WALK = {
  a: { kind: 'lamps', sizes: [[5, 6], [5, 5], [6, 6]], islands: [3], chains: [2], has: { lotus: 1 } },
  b: { kind: 'lamps', sizes: [[5, 6], [6, 6], [6, 5]], islands: [2, 1], chains: [], has: { lotus: 2 }, minNaive: 0.035, maxLeaf: 0.75, minWin: 0, minChain: 1, time: 2 },
  c: { kind: 'lamps', sizes: [[5, 7], [5, 6], [6, 6]], islands: [1], chains: [3, 1], has: { lotus: 1 } },
  d: { kind: 'lamps', sizes: [[6, 6], [5, 7], [6, 7]], islands: [2], chains: [4], has: { lotus: 1 } },
  e: { kind: 'lamps', sizes: [[6, 6], [5, 6], [5, 7]], islands: [], chains: [2, 1, 1], has: {} },
  f: { kind: 'place', sizes: [[5, 6], [6, 6]], islands: [], nooks: [1], chains: [2], has: { spares: 1 } },
  g: { kind: 'place', sizes: [[5, 6], [6, 6], [5, 7]], islands: [2], nooks: [1], chains: [], has: { spares: 1, lotus: 1 } },
  h: { kind: 'cover', sizes: [[5, 5], [4, 5], [5, 4], [6, 4], [4, 6]], time: 6, islands: [], chains: [], garden: 3, steps: [10, 22] },
  i: { kind: 'cover', sizes: [[5, 5], [4, 5], [5, 4], [6, 4], [4, 6]], time: 6, islands: [], chains: [1], garden: 2, steps: [10, 22] },
  j: { kind: 'lamps', sizes: [[6, 6], [5, 7]], islands: [2], chains: [2], has: { lotus: 1, friends: 2 }, friendsMatter: true },
  k: { kind: 'place', size: [5, 6], islands: [], nooks: [1], chains: [3], has: { friends: 1, spares: 1 } },
  l: { kind: 'tables', sizes: [[5, 6], [6, 6], [5, 7]], islands: [2], chains: [], has: { tables: 2, lotus: 1 } },
  m: { kind: 'tables', size: [6, 6], islands: [], chains: [3], has: { tables: 3 } },
  n: { kind: 'still', sizes: [[5, 7], [6, 6], [5, 6]], islands: [2], chains: [2], slack: 2, has: { lotus: 1, baskets: 1 } },
  o: { kind: 'still', sizes: [[6, 6], [5, 7], [6, 7]], islands: [2, 1], chains: [1], has: { lotus: 2 } },
  p: { kind: 'lamps', size: [6, 6], islands: [], chains: [2, 1], has: { buddy: 1 } },
  q: { kind: 'lamps', size: [6, 6], islands: [2], chains: [1], has: { buddy: 1, lotus: 1 } },
  r: { kind: 'lamps', size: [5, 6], islands: [], chains: [2, 1], has: { big: 1 } },
  s: { kind: 'still', size: [6, 6], islands: [3], chains: [1], bigIsle: true, has: { lotus: 1 } },
  t: { kind: 'place', size: [5, 6], islands: [], nooks: [1], chains: [1], has: { big: 1, spares: 1 } },
  u: { kind: 'still', sizes: [[5, 7], [6, 6]], islands: [2], chains: [2], has: { lotus: 1, big: 1 } },
  v: { kind: 'still', sizes: [[5, 7], [6, 7], [6, 6]], islands: [2], chains: [2], has: { lotus: 1, mist: [5, 3] } },
  w: { kind: 'lamps', size: [6, 7], islands: [], chains: [3, 1], has: { friends: 1, mist: [6, 3] } },
  x: { kind: 'still', sizes: [[5, 7], [6, 7]], islands: [2], chains: [1], water: true, has: { boats: 1, lotus: 1 } },
  y: { kind: 'tables', size: [5, 7], islands: [], chains: [2], water: true, has: { boats: 1, tables: 2 } },
  z: { kind: 'cover', sizes: [[5, 5], [5, 6], [4, 6], [4, 5]], time: 6, islands: [], chains: [], water: true, garden: 1, has: { boats: 1 }, steps: [9, 20] },
  B: { kind: 'lamps', size: [6, 6], islands: [], chains: [2], has: { buddy: 1, big: 1 } },
  C: { kind: 'cover', sizes: [[5, 5], [4, 5], [5, 6]], time: 6, islands: [], chains: [], garden: 2, has: { buddy: 1 }, steps: [6, 20], noArch: true },
  M: { kind: 'tables', sizes: [[6, 6], [5, 6]], islands: [], chains: [2], has: { tables: 2, buddy: 1 } },
  X: { kind: 'lamps', sizes: [[5, 6], [6, 6]], islands: [], chains: [2, 1], has: { big: 1, mist: [5, 3] } },
  Y: { kind: 'lamps', sizes: [[6, 6], [5, 6]], islands: [], chains: [2, 1], has: { buddy: 1, mist: [6, 2] } },
  G: { kind: 'place', sizes: [[5, 7], [6, 7]], islands: [2], chains: [2], water: true, has: { boats: 1, lotus: 1, spares: 1 } },
  T: { kind: 'tables', sizes: [[5, 7], [6, 7]], islands: [2], chains: [1], slack: 2, has: { tables: 2, lotus: 1, baskets: 1 } },
  F: { kind: 'lamps', size: [6, 7], islands: [2], chains: [3], has: { lotus: 1, friends: 3 }, friendsMatter: true },
  P: { kind: 'place', sizes: [[6, 7], [5, 7]], islands: [2], chains: [2, 1], has: { spares: 2, lotus: 1 } },
  // บัวตูม (ตั้งแต่วันที่ 18): โคมใหญ่ โคมในมือ เพื่อน บัดดี้ ข้ามน้ำ หมอก โต๊ะ
  '1': { kind: 'still', sizes: [[5, 6], [5, 7], [6, 6]], islands: [2], chains: [1], bud: 'big', has: {} },
  '2': { kind: 'place', sizes: [[5, 6], [6, 6], [5, 5]], islands: [2], chains: [1], bud: 'alone', has: { spares: 1 } },
  '3': { kind: 'lamps', sizes: [[5, 7], [6, 6]], islands: [2], chains: [], bud: 'big', has: { friends: 1 }, friendsMatter: true },
  '4': { kind: 'lamps', size: [6, 6], islands: [2], chains: [], bud: 'big', sealed: true, sym: 0.5, waves: true, has: { buddy: 1, lotus: 1 } },
  '5': { kind: 'still', sizes: [[5, 7], [6, 7]], islands: [2], chains: [], water: true, bud: 'big', sealed: true, sym: 0.3, has: { boats: 1, lotus: 1 } },
  '6': { kind: 'still', sizes: [[5, 7], [6, 7]], islands: [2], chains: [1], bud: 'big', has: { mist: [5, 3] }, minWin: 0, maxLeaf: 0.75, time: 2 },
  '7': { kind: 'tables', sizes: [[5, 7], [6, 7]], islands: [2], chains: [1], bud: 'big', has: { tables: 2 } },
};
const WALK_DAYS = [
  'aabbccddeeab', 'gfgfa', 'hifgb', 'jkjga', 'jjakd', 'lmlmj', 'nonlb',
  'pqpqj', 'rtrsu', 'CBpqs', 'tutBr', 'BqBsr', 'TMTBu', 'suqsB',
  'vvvwX', 'wvwXY', 'zyxxv', 'GxG12', 'F322x', 'xx5vy', 'G6x25',
  'yyx75', 'v6X6s', 'xCxP3', 'PPG2G', 'qqBq4', 'PGF12', '7T7vw',
  '7TF73', 'PG5xB', 'F4q7B',
];
let walkNo = 0;
WALK_DAYS.forEach((letters, i) => {
  for (const letter of letters) {
    walkNo += 1;
    const cover = WALK[letter].kind === 'cover' ? { slack: 0, maxCount: 59, minAll: 0.045, maxForced: 0.5 } : {};
    list.push({
      stamp: true, sym: 0.75, garden: 1, slack: 4, steps: [6, 15], minChain: 2, target: 0.1, trials: 150,
      minNaive: 0.045, maxNaive: 0.21, minCount: 2, maxCount: Infinity, maxForced: 0.48, maxLeaf: 0.6, minWin: 0.05,
      ...(i >= 16 && walkNo % 3 === 0 ? { water: true } : {}), ...WALK[letter], ...cover, id: `w${String(walkNo).padStart(3, '0')}`, day: 0, slot: 0, from: i + 1, secret: false,
    });
  }
});

export const RECIPES = list;
