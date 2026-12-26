// ธรรมยาตรา เควสต์ · เพลงประกอบคลิป 60 วินาที (Walzer) · D major · 120 BPM · 1 ห้อง = 2 วินาที
// ฉาก(ห้อง): 0-3 ประทีปดวงแรก · 3-6 ขบวนธรรมยาตรา · 6-7 น้องหมี · 7-9 ชื่อเกม · 9-12 แผนที่ · 12-15 วงรอบวัน
//            15-19 คืนจุดประทีป · 19-22 หกระดับ · 22-24 ทีม · 24-27 ให้กำลังใจ · 27-30 ปิด
import { note, rand, song, sound, stack } from "walzerjs";

const at = (m) => "<" + Array.from({ length: 30 }, (_, b) => (m[b] ? `[${m[b]}]` : "~")).join(" ") + ">";
const feel = (p, t, v, o) => p.nudge(rand.seed(o).range(0, t)).accent(rand.seed(o + 0.53).range(1 - v, 1));
const hall = (p) => p.roomsize(3.2).roomlp(6000).roomdim(1800).roompredelay(0.02);

const names = ["D", "Bm", "G", "D", "Bm", "G", "A", "D", "A", "Bm", "G", "A", "D", "Bm", "G", "Bm", "G", "D", "A", "D", "Bm", "G", "D", "A", "G", "D", "A", "D", "G", "D"];
const V = { D: "a3,d4,f#4", Bm: "b3,d4,f#4", G: "b3,d4,g4", A: "a3,c#4,e4" };
const R = { D: "d2", Bm: "b1", G: "g1", A: "a1" }, R8 = { D: "d3", Bm: "b2", G: "g2", A: "a2" };
const ch = "<" + names.map((n) => `[${V[n]}]`).join(" ") + ">";
const hi = "<" + names.map((n) => ({ D: "[d4,f#4,a4,d5]", Bm: "[d4,f#4,b4,d5]", G: "[d4,g4,b4,d5]", A: "[c#4,e4,a4,c#5]" })[n]).join(" ") + ">";

// เครื่องสาย: ค้างคอร์ด เปิดเสียงกว้างขึ้นเมื่อเข้าธีม
const strings = hall(stack(
  note(ch).sound("supersaw").unison(5).detune(.14).spread(.8).adsr(.7, .3, .85, .9).hpf(170).lpf(1300).gain(.17).during("0-7 15-17 24-27"),
  note(ch).sound("supersaw").unison(5).detune(.16).spread(.9).adsr(.06, .3, .8, .4).hpf(190).lpf(2700).gain(.20).during("7-15 17-19"),
  note(hi).sound("supersaw").unison(5).detune(.16).spread(.9).adsr(.05, .3, .8, .5).hpf(210).lpf(3600).gain(.21).during("19-24 27-30"))).room(.4);
const pad = hall(note(ch).sound("warmPad").gain(.30).attack(.25).release(.8)).room(.45);
// เสียงประสานร้อง
const choir = hall(stack(
  note(ch).sound("voxOo").attack(.5).release(.9).gain(.16).during("1-6 15-18 24-27"),
  note(hi).sound("voxAh").attack(.12).release(.9).gain(.20).during("6-9 18-24 27-30"))).room(.6);

// ฮาร์ป (แทนขิม): ทำนองเปิด แล้วเป็นเขบ็ตพลิ้วใต้ธีม
const harp = hall(feel(stack(
  note(at({ 0: "~ a4 d5 f#5@3 e5@2", 1: "d5@3 b4 d5@2 f#5@2", 2: "a5@3 g5 f#5 e5 d5@2", 3: "f#5@2 e5 d5 a4@2 d5 e5", 4: "f#5@3 a5 b5@2 a5 f#5", 5: "g5@2 b5 a5 g5 f#5 e5 d5", 6: "a4 c#5 e5 a5 c#5 e5 a5 c#6",
    15: "b4 d5 f#5 b5 f#5 d5 b5 a5", 16: "g4 b4 d5 g5 b5 g5 d5 b4", 17: "a4 d5 f#5 a5 d6 a5 f#5 d5", 18: "a4 c#5 e5 a5 c#6 a5 e6 c#6",
    24: "b4@2 d5 g5@3 f#5@2", 25: "a4@2 d5 f#5@3 e5@2", 26: "a4@2 c#5 e5@3 a5@2" })).sound("harp").gain(.62),
  note(ch).arp("<[0 1 2 1 0 1 2 1]>").transpose(12).sound("harp").gain(.30).during("7-15 19-24 27-29")), .008, .14, .31)).room(.38).pan(.36);

// มาริมบา (แทนระนาด): ธีมหลัก สดใส จำง่าย
const theme = { 7: "d5@3 a4 d5 e5 f#5@2", 8: "e5@3 f#5 e5@2 c#5@2", 9: "d5@3 e5 f#5@2 a5@2", 10: "b5@3 a5 f#5@2 d5@2", 11: "e5@2 f#5 e5 a5@4", 12: "d5@3 a4 d5 e5 f#5@2", 13: "f#5@3 a5 b5@2 a5@2", 14: "g5@2 f#5 e5 d5@2 e5@2",
  19: "d5@3 a4 d5 e5 f#5@2", 20: "f#5@3 a5 b5@2 d6@2", 21: "d6@3 b5 a5@2 b5@2", 22: "a5@3 f#5 a5@2 d6@2", 23: "c#6@3 b5 a5@2 e5@2", 27: "d5@2 f#5@2 a5@2 d6@2", 28: "b5@2 d6@2 a5@2 c#6@2" };
const roll = { 6: "a4 b4 c#5 e5 a5 c#6 e6 a6", 29: "d6*16" };
const marimba = hall(feel(stack(note(at(theme)).sound("marimba").gain(.95), note(at(theme)).transpose(-12).sound("marimba").gain(.55),
  note(at(theme)).transpose(12).sound("glass").gain(.10), note(at(roll)).sound("marimba").velocity(.6).gain(.5),
  note(at({ 17: "f#5*2 a5*2 d6*2 a5*2", 18: "e5*2 a5*2 c#6*2 e6*2" })).sound("marimba").gain(.42)), .006, .12, .17)).room(.24).delay(.14).delaysync(3 / 8).delayfeedback(.25).pan(.6);
// ขลุ่ย: เสียงนุ่มในช่วงเงียบ
const flute = hall(note(at({ 3: "~@4 a5@4", 4: "b5@5 a5@3", 5: "g5@4 a5@2 b5@2", 24: "d6@4 b5@4", 25: "a5@6 f#5@2", 26: "e5@4 a5@4" })).sound("triangle").adsr(.08, .2, .8, .25).vib(5, .14).lpf(2800).hpf(300).gain(.20)).room(.5);

// เครื่องเป่า: ประกาศชื่อเกม เลื่อนระดับ และปิดคลิป (จังหวะเลื่อนระดับ 0 .75 1.5 2.25 3 4 วิ)
const brass = hall(stack(
  note(at({ 7: "[d4,a4,d5,f#5]@6 ~@2", 11: "~@4 [a3,e4,a4]@2 [a3,e4,c#5]@2", 19: "[a3,d4,f#4]@3 [b3,e4,g4]@3 [d4,f#4,a4]@2", 20: "~ [d4,f#4,b4]@3 [d4,f#4,d5]@3 ~", 21: "[d4,g4,b4,d5]@7 ~", 22: "~@4 [d4,a4]@4", 23: "[c#4,a4]@4 [e4,c#5]@4", 27: "[d4,a4,d5,f#5]@8", 28: "[d4,g4,b4]@4 [e4,a4,c#5]@4", 29: "[d4,a4,d5,f#5]@6 ~@2" })).sound("brassChord").gain(.30),
  note(at({ 9: "f#4@4 a4@4", 10: "b4@4 d5@4", 13: "d4@4 f#4@4", 14: "g4@4 a4@4" })).sound("brassChord").gain(.17))).attack(.02).release(.3).room(.3).pan(.44);

const bass = feel(stack(
  note("<" + names.map((n) => `[${R8[n]}@3 ${R8[n]} ${R8[n]}@2 ${R8[n]} ${R8[n]}]`).join(" ") + ">").sound("triangle").adsr(.005, .2, .55, .08).gate(.85).lpf(700).gain(.52).during("7-15 19-24 27-29"),
  note("<" + names.map((n) => R[n]).join(" ") + ">").sound("sine").adsr(.15, .2, .9, .5).gain(.42).during("3-15 17-24 27-30"),
  note("<" + names.map((n) => R8[n]).join(" ") + ">").sound("sine").adsr(.3, .2, .9, .6).gain(.24).during("0-3 15-17 24-27")), .004, .08, .97);

// กลอง: กลองใหญ่ ทิมปานี ทอม ลูกกระพรวน
const big = hall(feel(stack(
  sound(at({ 3: "bassDrum@4 ~@4", 4: "bassDrum@4 ~@4", 5: "bassDrum@4 bassDrum@2 bassDrum bassDrum", 6: "bassDrum bassDrum bassDrum bassDrum bassDrum*2 bassDrum*2 bassDrum*2 bassDrum*2", 7: "bassDrum@3 bassDrum ~ ~ bassDrum bassDrum", 19: "bassDrum@3 bassDrum@3 bassDrum@2", 20: "~ bassDrum@3 bassDrum@3 bassDrum", 21: "bassDrum@4 bassDrum@2 bassDrum bassDrum", 27: "bassDrum@4 bassDrum@2 bassDrum bassDrum", 28: "bassDrum@2 bassDrum@2 bassDrum*2 bassDrum*2 bassDrum*2 bassDrum*2", 29: "bassDrum" })).gain(.85),
  sound("<[bassDrum@3 bassDrum bassDrum@3 bassDrum]>").gain(.5).during("8-15 22-24"),
  sound("[~ tom ~ tom ~ tom tom tom]").gain(.24).during("8-15 19-24")), .006, .1, 1.21)).room(.3);
const timp = hall(note(at({ 7: "d3", 11: "~@6 a2 a2", 14: "~@4 a2 a2 a2*2 a2*2", 19: "d3", 21: "g2@4 g2 g2 d3 d3", 23: "~@4 a2 a2 a2*2 a2*2", 27: "d3@4 d3@2 a2 a2", 28: "g2@4 a2@2 a2*2 a2*2", 29: "d3" })).sound("timpani").gain(.62)).room(.3);
const kit = feel(stack(
  sound("[~ ~ cp ~ ~ ~ cp ~]").gain(.26).during("7-15 19-24"), sound("shaker*16").velocity("[.5 .25 .8 .3]*4").gain(.34).during("7-15 17-24"),
  sound("tb*8").velocity("[.4 .9]*4").gain(.17).during("9-15 19-24"), sound("kickSoft*4").gain(.42).during("8-15 19-24")), .006, .16, .67).hpf(60).room(.12);
const metal = hall(stack(
  sound(at({ 7: "crash", 9: "crash", 12: "crash", 19: "crash", 21: "crash", 27: "crash" })).hpf(300).gain(.34),
  sound(at({ 0: "gong", 7: "gong", 27: "gong", 29: "~@2 gong@6" })).gain(.34), sound(at({ 6: "cymbalSwell", 18: "cymbalSwell", 26: "cymbalSwell" })).gain(.42),
  note(at({ 0: "d4", 3: "d4", 7: "d5", 15: "b4", 21: "d5", 24: "d5", 27: "d4", 29: "d5" })).sound("tubularBells").gain(.30))).room(.5);

export default song({ title: "Dhammayatra Quest Trailer", bpm: 120, bars: 30, seed: 9, loop: false, tail: 3, polyphony: 220,
  master: { gain: 1.1, ceiling: -1, compressor: { threshold: -14, ratio: 2, attack: .02, release: .16 } } },
  { strings, pad, choir, harp, marimba, flute, brass, bass, big, timp, kit, metal });
