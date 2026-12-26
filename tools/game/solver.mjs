/**
 * ตัวแก้ลานแสงแบบเร็ว ใช้ตอนสร้างและตรวจด่านเท่านั้น (ไม่ถูกส่งไปที่เบราว์เซอร์)
 * จำลองกติกาซ้ำด้วย typed array เพื่อความเร็ว แต่ทุกคำตอบที่คืนออกไปต้องผ่าน judge() ใน rules.ts อีกครั้ง
 * ถ้าสองชุดไม่ตรงกันจะโยน error ทันที จึงใช้เป็นตัวจับผิดกติกาได้ด้วย
 */
import { BASKET_PETALS, COVER_SLACK, WAVE_R2, boardOf, dist2, judge, neighbours } from '../../src/game/engine/rules.ts';

const WALK = '.OUFB123PQSGT';
const BUDDY_WALK = '.OUFBS';

/**
 * หาเส้นทางที่ได้ครบ `need` แสง (3 = ครบทุกอย่าง, 2 = งานหลักอย่างเดียว) โดยใช้กลีบไม่เกิน petals
 * mode 'min'   : เพิ่มงบทีละก้าวจนเจอคำตอบสั้นสุด
 * mode 'count' : นับคำตอบทั้งหมดในงบ petals (หยุดที่ cap)
 * onFound(play): เรียกทุกคำตอบที่เจอ ใช้คัดคำตอบหรือดูว่าทุกคำตอบใช้ท่าเดียวกันไหม
 */
export function solve(level, { petals = level.petals, need = 3, mode = 'min', cap = 200, maxNodes = 600000, avoid = null, onFound = null } = {}) {
  const b = boardOf(level);
  const n = b.cells.length;
  const buddyMode = b.buddyStart >= 0;
  const spareMax = level.spares ?? 0;
  const nb = Array.from({ length: n }, (_, c) => neighbours(b, c));
  const lampList = b.lamps;
  const cover = level.kind === 'cover';
  const goalFriends = need === 3 && !cover ? b.friends.length : 0;
  const coverSlack = need === 3 ? 0 : COVER_SLACK;
  const tableCells = b.cells.flatMap((c, i) => ('123'.includes(c) ? [i] : []));
  const walkable = b.cells.map((c, i) => WALK.includes(c) && !(avoid && avoid.has(i)));
  const totalWalk = b.walkable.length;

  const laid = new Uint8Array(n);
  const spare = new Uint8Array(n);
  const path = [b.start];
  const bPath = [];
  const waves = []; // [cell, r2, จำนวนช่องใน path, ใน bPath] เรียงตามเวลา
  let nodes = 0;
  let found = null;
  let count = 0;
  let budget = 0;
  let aborted = false;

  // ระยะขั้นต่ำถึงซุ้ม (ไม่สนกลีบที่ปูแล้ว)
  const gateDist = bfs(b.gate, null, true);

  function bfs(from, blocked, ignoreHead) {
    const d = new Int16Array(n).fill(999);
    const q = [from];
    d[from] = 0;
    for (let i = 0; i < q.length; i += 1) {
      const c = q[i];
      if (c === b.gate && !(ignoreHead && i === 0)) continue;
      for (const m of nb[c]) {
        if (!walkable[m] || spare[m] || (blocked && blocked[m]) || d[m] <= d[c] + 1) continue;
        d[m] = d[c] + 1;
        q.push(m);
        const p = b.pier.get(m);
        if (p !== undefined && !(blocked && blocked[p]) && d[p] > d[m]) {
          d[p] = d[m];
          q.push(p);
        }
      }
    }
    return d;
  }

  /** คลื่นที่เกิดจริง: ลานบัวทุกครั้ง บัวตูมเฉพาะเมื่อโคมข้าง ๆ ติดแล้วในตอนที่หยุด */
  const realWaves = (extra) => {
    if (!waves.some(([c]) => b.cells[c] === 'U')) return waves;
    const real = [];
    for (let i = 0; i < waves.length; ) {
      let j = i;
      while (j < waves.length && waves[j][2] === waves[i][2]) j += 1;
      let rest = waves.slice(i, j); // หยุดครั้งเดียวกัน (เรากับบัดดี้)
      for (let more = true; more; ) {
        const lit = lightOf([...path.slice(0, waves[i][2]), ...bPath.slice(0, waves[i][3])], real, extra);
        const ready = rest.filter(([c]) => b.cells[c] === 'O' || nb[c].some((m) => lit[m]));
        real.push(...ready);
        rest = rest.filter((v) => !ready.includes(v));
        more = ready.length > 0 && rest.length > 0;
      }
      i = j;
    }
    return real;
  };
  const lampOk = (cells, extra) => {
    const lit = lightOf(cells, realWaves(extra), extra);
    return lampList.every((l) => lit[l]);
  };
  const lightOf = (cells, waves, extra) => {
    // คำนวณไฟจากเส้นทาง + วงแสง + โคมในมือ
    const lamps = extra.length ? [...lampList, ...extra] : lampList;
    const isL = new Uint8Array(n);
    for (const l of lamps) isL[l] = 1;
    const touch = new Uint8Array(n);
    for (const c of cells) for (const m of nb[c]) if (isL[m]) touch[m] += 1;
    const seen = new Set();
    for (const [c, r2] of waves) {
      for (const l of lamps) {
        const key = c * 100 + l;
        if (!seen.has(key) && dist2(b, c, l) <= r2) {
          seen.add(key);
          touch[l] += 1;
        }
      }
    }
    const lit = new Uint8Array(n);
    let left = lamps.length;
    let changed = true;
    while (changed && left) {
      changed = false;
      for (const l of lamps) {
        if (lit[l]) continue;
        let s = touch[l];
        for (const m of nb[l]) s += lit[m];
        if (s >= (b.cells[l] === 'D' ? 2 : 1)) {
          lit[l] = 1;
          left -= 1;
          changed = true;
        }
      }
    }
    return lit;
  };

  function sparesFor(cells) {
    if (lampOk(cells, [])) return [];
    if (!spareMax) return null;
    if (buddyMode) return null; // วางไว้ก่อนแล้วในลูปนอก
    const on = new Set(cells);
    const free = [];
    for (let c = 0; c < n; c += 1) if (b.cells[c] === '.' && !on.has(c)) free.push(c);
    const nearLamp = free.filter((c) => nb[c].some((m) => 'LDU'.includes(b.cells[m])));
    for (const c of nearLamp) if (lampOk(cells, [c])) return [c];
    if (spareMax >= 2) {
      for (const c of nearLamp) for (const d of free) if (d !== c && lampOk(cells, [c, d])) return [c, d];
    }
    return null;
  }

  let steps = 0;
  let petalsNow = 0;
  let friends = 0;
  let tables = 0;
  let buddy = -1;

  function finish() {
    if (friends < goalFriends || tables < b.tables) return;
    if (cover) {
      let un = 0;
      for (const c of b.walkable) if (!laid[c]) un += 1;
      if (un > coverSlack) return;
    }
    const cells = [...path, ...bPath];
    const placed = buddyMode ? (lampOk(cells, fixedSpares) ? fixedSpares : null) : sparesFor(cells);
    if (!placed) return;
    count += 1;
    const play = { path: [...path], stills: stillsOf(), spares: [...placed] };
    if (!found) found = play;
    onFound?.(play);
  }

  let fixedSpares = [];
  const stillAt = [];
  const stillsOf = () => [...stillAt];

  function dfs() {
    nodes += 1;
    if (nodes > maxNodes) {
      aborted = true;
      return;
    }
    const head = path[path.length - 1];
    if (head === b.gate) {
      finish();
      return;
    }
    const left = petalsNow - steps;
    if (left < 1) return;
    const dHead = bfs(head, laid, false);
    let bonus = 0;
    for (let c = 0; c < n; c += 1) if (b.cells[c] === 'B' && !laid[c]) bonus += BASKET_PETALS;
    const reach = left + bonus;
    if (dHead[b.gate] > reach) return;
    if (!buddyMode) {
      if (goalFriends) for (const f of b.friends) if (!laid[f] && dHead[f] + gateDist[f] > reach) return;
      if (cover) {
        let un = 0;
        for (const c of b.walkable) if (!laid[c] && dHead[c] === 999) un += 1;
        if (un > coverSlack) return;
      }
    }
    if (b.tables) for (const t of tableCells) if (!laid[t] && dHead[t] + gateDist[t] > reach) return;

    for (const c of nb[head]) {
      if (aborted || (found && mode === 'min') || count >= cap) return;
      if (!walkable[c] || laid[c] || spare[c]) continue;
      const ch = b.cells[c];
      if ((ch === '1' || ch === '2' || ch === '3') && Number(ch) !== tables + 1) continue;
      // เดิน
      const save = [petalsNow, friends, tables, buddy, path.length, bPath.length, waves.length, stillAt.length];
      const undo = [];
      const enter = (x) => {
        laid[x] = 1;
        undo.push(x);
        const k = b.cells[x];
        if (k === 'F') friends += 1;
        if (k === 'B') petalsNow += BASKET_PETALS;
        if (k === '1' || k === '2' || k === '3') tables += 1;
      };
      steps += 1;
      path.push(c);
      enter(c);
      if (buddyMode) {
        const dx = (c % b.w) - (head % b.w);
        const dy = Math.floor(c / b.w) - Math.floor(head / b.w);
        const x = (buddy % b.w) - dx;
        const y = Math.floor(buddy / b.w) + dy;
        if (x >= 0 && x < b.w && y >= 0 && y < b.h) {
          const t = y * b.w + x;
          if (BUDDY_WALK.includes(b.cells[t]) && !laid[t] && !spare[t]) {
            buddy = t;
            bPath.push(t);
            enter(t);
          }
        }
      }
      const pier = b.pier.get(c);
      if (pier !== undefined && !laid[pier]) {
        path.push(pier);
        enter(pier);
      }
      const now = path[path.length - 1];
      const r2 = WAVE_R2[Math.min(friends, WAVE_R2.length - 1)];
      let still = false;
      if ('OU'.includes(b.cells[now])) {
        waves.push([now, r2, path.length, bPath.length]);
        still = true;
      }
      if (now !== b.gate && buddy >= 0 && 'OU'.includes(b.cells[buddy])) {
        waves.push([buddy, r2, path.length, bPath.length]);
        still = true;
      }
      if (still) stillAt.push(path.length - 1);
      dfs();
      // ถอย
      steps -= 1;
      for (const x of undo) laid[x] = 0;
      [petalsNow, friends, tables, buddy] = save;
      path.length = save[4];
      bPath.length = save[5];
      waves.length = save[6];
      stillAt.length = save[7];
    }
  }

  function attempt(limit) {
    budget = limit;
    petalsNow = budget;
    steps = 0;
    friends = 0;
    tables = 0;
    laid.fill(0);
    path.length = 1;
    bPath.length = 0;
    waves.length = 0;
    stillAt.length = 0;
    laid[b.start] = 1;
    buddy = b.buddyStart;
    if (buddy >= 0) {
      laid[buddy] = 1;
      bPath.push(buddy);
    }
    dfs();
  }

  const spareSets = [[]];
  if (buddyMode && spareMax) {
    for (let c = 0; c < n; c += 1) if (b.cells[c] === '.' && nb[c].some((m) => 'LDU'.includes(b.cells[m]))) spareSets.push([c]);
  }

  const first = Math.max(1, Math.min(petals, gateDist[b.start]));
  const limits = mode === 'min' ? range(first, petals) : [petals];
  let used = 0;
  outer: for (const limit of limits) {
    for (const set of spareSets) {
      fixedSpares = set;
      spare.fill(0);
      for (const c of set) spare[c] = 1;
      attempt(limit);
      if (aborted) break outer;
      if (mode === 'min' && found) {
        used = limit;
        break outer;
      }
    }
  }
  if (found) {
    found = trimStills({ ...level, petals: mode === 'min' ? used : petals }, found, need);
  }
  return { found, minPetals: mode === 'min' ? used : null, count, nodes, aborted, totalWalk };
}

function range(a, z) {
  const out = [];
  for (let i = a; i <= z; i += 1) out.push(i);
  return out;
}

/** ตัดการหยุดที่ไม่จำเป็นออกจากคำตอบ และตรวจด้วยกติกาจริง */
export function trimStills(level, play, need) {
  const ok = (p) => {
    const r = judge(level, p);
    if (!r.ok) throw new Error(`${level.id}: solver and rules disagree (${r.reason})`);
    return need === 3 ? r.result.light === 3 : r.result.main && r.result.gate;
  };
  if (!ok(play)) throw new Error(`${level.id}: solver found a path that rules.ts scores lower`);
  let cur = play;
  for (const i of play.stills) {
    const next = { ...cur, stills: cur.stills.filter((s) => s !== i) };
    if (ok(next)) cur = next;
  }
  return cur;
}

/** ตัวสุ่มที่ได้ผลเดิมทุกครั้ง */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
