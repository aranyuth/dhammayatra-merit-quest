import test from 'node:test';
import assert from 'node:assert/strict';
import { createCourtSound } from '../audio.ts';

/** AudioContext จำลองที่จดทุกเสียง: เริ่มเมื่อไร ความถี่เท่าไร */
const started = [];
const gains = [];
const playing = [];
const end = () => playing.splice(0).forEach((o) => o.onended?.());
let ctx = null;
class FakeContext {
  constructor() {
    ctx = this;
  }
  state = 'running';
  currentTime = 1;
  destination = {};
  resume = () => new Promise((done) => (this.wake = () => ((this.state = 'running'), done())));
  param = () => {
    const p = { value: 0, target: null, setValueAtTime: (v) => void (p.value = v), exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime: (v) => void (p.target = v) };
    return p;
  };
  createGain = () => {
    const g = { gain: this.param(), connect() {}, disconnect() {} };
    gains.push(g);
    return g;
  };
  createDynamicsCompressor = () => ({ threshold: this.param(), ratio: this.param(), connect() {}, disconnect() {} });
  createOscillator = () => {
    const o = { frequency: this.param(), connect() {}, disconnect() {}, stop() {}, start: (at) => void started.push({ at, freq: o.frequency.value }) };
    playing.push(o);
    return o;
  };
}
const listeners = {};
globalThis.window = { AudioContext: FakeContext, addEventListener: (name, fn) => (listeners[name] = fn) };
const buzzed = [];
const wasNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userActivation: { hasBeenActive: true }, vibrate: (ms) => buzzed.push(ms) } });
test.after(() => {
  delete globalThis.window;
  Object.defineProperty(globalThis, 'navigator', wasNavigator);
});

const sound = createCourtSound();
listeners.pointerdown();
/** เสียงใหม่จากการเรียก f โดยเวลาผ่านไปนานพอจนไม่ชนเสียงก่อนหน้า */
const heard = (f) => {
  end();
  ctx.currentTime += 5;
  started.length = 0;
  f();
  return started.map((s) => ({ freq: s.freq, at: s.at - ctx.currentTime }));
};
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];

test('Lamps lit at the same moment ring one after another, always rising, and never late', () => {
  const notes = heard(() => {
    for (let i = 0; i < 8; i += 1) sound.light(i, 0);
  }).filter((n) => SCALE.includes(n.freq));
  const times = [...new Set(notes.map((n) => +n.at.toFixed(3)))];
  assert.ok(times.length >= 4);
  for (let i = 1; i < times.length; i += 1) assert.ok(times[i] - times[i - 1] >= 0.054, `gap ${times[i] - times[i - 1]}`);
  assert.ok(Math.max(...times) <= 0.221);
  const lead = times.map((t) => Math.max(...notes.filter((n) => +n.at.toFixed(3) === t).map((n) => n.freq)));
  assert.deepEqual(lead, [...lead].sort((a, b) => a - b));
});

test('A bell planned for later does not push back the lamps before it', () => {
  const notes = heard(() => {
    sound.light(5, 170);
    sound.light(0, 0);
  });
  assert.ok(notes.some((n) => n.freq === SCALE[0] && n.at < 0.001));
});

test('A wave that lights lamps leaves the melody to them; an empty wave plays its own', () => {
  assert.ok(heard(() => sound.wave(5, 3)).every((n) => !SCALE.includes(n.freq)));
  assert.ok(heard(() => sound.wave(5)).some((n) => SCALE.includes(n.freq)));
});

test('Every sound has a part above 300 Hz, which is all a phone speaker can play', () => {
  const plays = {
    step: () => sound.step(0),
    light: () => sound.light(0, 0),
    bigLight: () => sound.bigLight(0),
    friend: () => sound.friend(1),
    basket: () => sound.basket(),
    table: () => sound.table(1),
    spare: () => sound.spare(),
    undo: () => sound.undo(),
    blocked: () => sound.blocked(),
    wave: () => sound.wave(5, 3),
    spark: () => sound.spark(),
    finish: () => sound.finish(1),
  };
  for (const [name, f] of Object.entries(plays)) assert.ok(heard(f).some((n) => n.freq >= 300), name);
});

test('Muting is silent at once, even for notes already planned, and nothing vibrates', () => {
  const bus = gains[0];
  sound.finish(3);
  sound.setMuted(true);
  assert.equal(bus.gain.target, 0);
  assert.equal(heard(() => sound.wave(5)).length, 0);
  sound.buzz(20);
  assert.deepEqual(buzzed, []);
  sound.setMuted(false);
  assert.ok(bus.gain.target > 0);
  sound.buzz(20);
  assert.deepEqual(buzzed, [20]);
});

test('Sounds asked for while the audio was asleep do not all burst out when it wakes', async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  end();
  ctx.state = 'suspended';
  started.length = 0;
  for (let i = 0; i < 8; i += 1) sound.step(i);
  await wait(260);
  sound.light(0, 0);
  assert.equal(started.length, 0);
  ctx.wake();
  await wait(5);
  assert.deepEqual(started.map((s) => s.freq).filter((f) => SCALE.includes(f)), [SCALE[0]]);
  assert.equal(started.length, 2);
});
