import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackStack } from '../src/game/backStack.ts';

/** ประวัติเบราว์เซอร์จำลอง: go() ไม่ทันทีเหมือนของจริง */
function browser(entries = [null]) {
  let at = entries.length - 1;
  const on = [];
  const move = (to) => {
    at = to;
    on.forEach((f) => f());
  };
  const page = {
    history: {
      get state() {
        return at < 0 ? null : entries[at];
      },
      pushState(s) {
        entries.length = at + 1;
        entries.push(s);
        at += 1;
      },
      go: (n) => setTimeout(() => move(at + n), 5),
    },
    addEventListener: (_, f) => on.push(f),
    setTimeout,
  };
  return { page, at: () => at, back: () => move(at - 1), forward: () => at + 1 < entries.length && move(at + 1) };
}
/** รอหลายช่วงสั้น ๆ เครื่องช้าแค่ไหนตัวจับเวลาที่ตั้งซ้อนกันก็ได้ทำครบ */
const rest = async () => {
  for (let i = 0; i < 6; i += 1) await new Promise((r) => setTimeout(r, 6));
};
const layer = (log, name, keep) => ({ back: () => (log.push(name), keep?.()) });

test('Phone back closes the top layer first, one at a time, and never leaves the app', async () => {
  const b = browser();
  const s = createBackStack(b.page);
  const log = [];
  s.open(layer(log, 'book'));
  s.open(layer(log, 'teaching'));
  assert.equal(b.at(), 2);
  b.back();
  assert.deepEqual(log, ['teaching']);
  b.back();
  assert.deepEqual(log, ['teaching', 'book']);
  assert.equal(b.at(), 0);
});

test('Closing with a button on screen leaves no spare step behind; swapping layers reuses the step', async () => {
  const b = browser();
  const s = createBackStack(b.page);
  const log = [];
  const menu = layer(log, 'menu');
  const sheet = layer(log, 'sheet');
  s.open(menu);
  s.close(menu);
  s.open(sheet);
  await rest();
  assert.equal(b.at(), 1);
  s.close(sheet);
  await rest();
  assert.equal(b.at(), 0);
  b.forward();
  await rest();
  assert.equal(b.at(), 0, 'forward has nothing to open');
  assert.deepEqual(log, []);
});

test('A layer opened while the last one is still stepping back stays open', async () => {
  const b = browser();
  const s = createBackStack(b.page);
  const log = [];
  const one = layer(log, 'one');
  s.open(one);
  s.close(one);
  await new Promise((r) => setTimeout(r, 2));
  s.open(layer(log, 'two'));
  await rest();
  assert.deepEqual(log, []);
  assert.equal(b.at(), 1);
  b.back();
  assert.deepEqual(log, ['two']);
});

test('A layer that steps back inside itself keeps its place', () => {
  const b = browser();
  const s = createBackStack(b.page);
  const log = [];
  let step = 2;
  s.open(layer(log, 'flow', () => step-- > 1));
  b.back();
  assert.equal(b.at(), 1);
  b.back();
  assert.equal(b.at(), 0);
  assert.deepEqual(log, ['flow', 'flow']);
});

test('A reload with a layer open leaves no empty back step', async () => {
  const b = browser([null, { courtLayer: 1 }, { courtLayer: 2 }]);
  const s = createBackStack(b.page);
  await rest();
  assert.equal(b.at(), 0);
  const log = [];
  s.open(layer(log, 'court'));
  assert.equal(b.at(), 1);
  b.back();
  assert.deepEqual([log, b.at()], [['court'], 0]);
});

test('A layer that opens at once after a reload still gets its own step', async () => {
  const b = browser([null, { courtLayer: 1 }]);
  const s = createBackStack(b.page);
  const log = [];
  s.open(layer(log, 'court'));
  await rest();
  assert.equal(b.at(), 1);
  b.back();
  assert.deepEqual([log, b.at()], [['court'], 0]);
});
