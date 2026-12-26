import assert from 'node:assert/strict';
import test from 'node:test';
import { drawTeaching } from '../src/lib/teachingDeck.ts';

const memory = (value = null) => ({ value, getItem() { return this.value; }, setItem(_, v) { this.value = v; } });
const ids = Array.from({ length: 112 }, (_, i) => i + 1);

test('Teachings: every one is shown once before any repeats, also across visits', () => {
  const store = memory();
  let next = null;
  let last = null;
  for (let round = 0; round < 3; round += 1) {
    const seen = new Set();
    for (let i = 0; i < ids.length; i += 1) {
      const drawn = drawTeaching(ids, memory2(store));
      if (next !== null) assert.equal(drawn.id, next, 'the picture loaded ahead is the one shown');
      assert.notEqual(drawn.id, last);
      seen.add(drawn.id);
      next = drawn.next;
      last = drawn.id;
    }
    assert.equal(seen.size, ids.length);
  }
});

// การเปิดแอปครั้งใหม่ = อ่านค่าที่เก็บไว้ใหม่ทุกครั้ง
const memory2 = (store) => ({ getItem: () => store.value, setItem: (_, v) => { store.value = v; } });

test('Teachings: broken or blocked storage and removed teachings do not stop it', () => {
  assert.ok(ids.includes(drawTeaching(ids, memory('{oops')).id));
  assert.ok(ids.includes(drawTeaching(ids, memory('{"rest":null}')).id));
  const blocked = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  assert.ok(ids.includes(drawTeaching(ids, blocked).id));
  assert.equal(drawTeaching([5, 6], memory('{"rest":[6,999],"last":5}')).id, 6);
  assert.deepEqual(drawTeaching([7], memory()), { id: 7, next: 7 });
  assert.equal(drawTeaching([], memory()), null);
});
