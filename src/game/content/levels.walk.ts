/**
 * ลานเดินเล่น w001-w162: เก็บแบบย่อบรรทัดละลานเพื่อให้แอปเบา สร้างด้วย tools/game/assemble.mjs
 * from ชนิด กลีบ ผัง(คั่นแถวด้วย /) ทิศที่เดินของคำตอบ ลำดับที่หยุดนิ่ง [sจำนวนโคมในมือ:ช่องที่ตั้ง] [mช่องแรก+จำนวนช่องหมอก] [t ชวนคิด]
 * ห้ามสลับลำดับ เพราะรหัสลานมาจากลำดับบรรทัด และความคืบหน้าของผู้เล่นอ้างรหัสนี้
 */
import type { LevelDef, LevelKind } from '../types.ts';

const nums = (text: string): number[] => (text && text !== '-' ? text.split(',').map(Number) : []);

function unpack(line: string, i: number): LevelDef {
  const [from, kind, petals, plan, dirs, stills, ...more] = line.split(' ');
  const rows = plan.split('/');
  const w = rows[0].length;
  const cells = rows.join('');
  const path = [cells.indexOf('S')];
  for (const d of dirs) {
    const cell = path[path.length - 1] + { U: -w, R: 1, D: w, L: -1 }[d as 'U' | 'R' | 'D' | 'L'];
    path.push(cell);
    // ขึ้นเรือแล้วไปโผล่ที่ท่าคู่
    if ('PQ'.includes(cells[cell])) path.push(cells.indexOf(cells[cell]) === cell ? cells.lastIndexOf(cells[cell]) : cells.indexOf(cells[cell]));
  }
  const level: LevelDef = {
    id: `w${String(i + 1).padStart(3, '0')}`, day: 0, slot: 0, kind: kind as LevelKind, rows, petals: Number(petals), from: Number(from),
    solution: { path, stills: nums(stills), spares: [] },
  };
  for (const part of more) {
    if (part[0] === 's') {
      const [count, at] = part.slice(1).split(':');
      level.spares = Number(count);
      level.solution.spares = nums(at);
    } else if (part === 't') {
      level.think = true;
    } else {
      const [first, size] = part.slice(1).split('+').map(Number);
      level.mist = Array.from({ length: size }, (_, k) => first + k);
    }
  }
  return level;
}

const LINES: readonly string[] = [
  '1 lamps 11 G#LLL/..###/..O.L/....L/.S... URULULU 3',
  '1 lamps 13 G..../.LLL./...../O..../###../LLL#S UULLLLUUU 6',
  '1 lamps 12 ##L#G./LL#.../##O.../#O...#/....S. ULLURURU 4 t',
  '1 lamps 13 .G..../..#O../##L#../LL#O../##..S. LURUUULLL 2 t',
  '1 lamps 14 G..#L#/...O#L/....../...LL./....L./...S.. ULUURULULL 6',
  '1 lamps 18 ....G./....../.L#LLL/.#L#../..#.../..O..S LLLLULUUURRRUR 3',
  '1 lamps 11 L#.GLL/L#O.LL/#...../...#../....../...S.. ULUUUUR 5',
  '1 lamps 13 LL#G../##O.../....../.LLLL./.LLLL./.....S UUULLLURU 7',
  '1 lamps 15 G.L../...../.LLL./...../L...L/....S LUULLLUURUL -',
  '1 lamps 11 #..G#/LL.LL/...../.L.L./...../.SL.. URUUUUR -',
  '1 lamps 10 #..GL/L#..L/L#O../L#.#./#..S. LUUUUR 3',
  '1 lamps 12 L#G.../L#O.../#####./.#LL#./..##../...O.S UUUULLLU 7',
  '2 place 12 ...OG./L..#.L/L.#L#L/..#L#./...#../...S.. LULUUUURRR 9 s1:5',
  '2 place 15 .....G/...#.#/...#L#/.L..#./.L..../.....S ULLULUUURRR - s1:10',
  '2 place 14 ##...G/LL#O../##..../....#./....#L/....S# LUUUURDRUU 5 s1:23',
  '2 place 17 ...G../.LLLL./....../....../.###../L#.S.. RUULLLLUUURRR - s1:24',
  '2 lamps 10 ..G../#..L./L#.L./L#.../L#O.S LLUUUU 2',
  '3 cover 18 ...G/.#../..../..../...S UUULDDDLLURULUURRR -',
  '3 cover 16 G.../#.../..../..../L#S. RUUUULDDDLLURUUL - t',
  '3 place 15 .G..../.LLLL./....../....../..#.#./..#L#S UULLULLLUUR - s1:27',
  '3 place 16 G...L#/...##./.O..../##..../LL#.../##...S UUULLLLURULL 7 s1:3',
  '3 lamps 12 G#L#../.O#L#./..#L#./...#O./....S# LLULUULU 6',
  '4 lamps 15 ..G../.LLL./.O.../.F.../##.../LL#F./###S. UUULLULUURR 6',
  '4 place 12 GFLLL/...../...../...../#.#../#L#S. UULLUUUL - s1:21',
  '4 lamps 17 LL#GO/##.../...../L#.#L/L...L/...../.FF.S LLLUURUUURRUL 12',
  '4 place 9 L..G.#/L..O#L/....#L/.....#/....../.....S ULULUUU 6 s1:7',
  '4 lamps 11 .GLL./...../##O../LL#../#L#.S UULLULU 4',
  '5 lamps 14 L#.G./L#.O./#..../.LLL./....F/...F./.S... URRURUUULU 9',
  '5 lamps 14 G.LL./...../.O.##/..#LL/...##/F..../SF..# RULUUURUUL 7',
  '5 lamps 10 LLL#G/###../L.O../L..#./..S.. UURURU 2',
  '5 place 14 GLLL./...../...../.#.../L#.../#..SF RUUULLLLUU - s1:15',
  '5 lamps 12 ..G.../LL..LL/L....L/L..O.L/..##../.#LL#S ULULUULU 4',
  '6 tables 11 ..G../.2.../#...#/L#O#L/L#1#L/#...#/.S#.. URUUUULUR 4',
  '6 tables 13 .3.G../..LL../..LL../.2LL../....../..1S.. LULUUUURR -',
  '6 tables 14 .G.##/..#LL/..O##/...../.21../S.... RRULURULUU 7',
  '6 tables 14 .....G/.LLLL./.L..L./....../..1.23/....S. LLURRRUUUU -',
  '6 lamps 12 L#.O.G/L#.F../#L..L./.L..L./....F./....S. ULUUUURR 6',
  '7 still 12 G..../...../##.../LL#B./##.../LO..L/L..SL LLURURUUUULLL 3',
  '7 still 15 .G#LL/...##/.#.O./...../.LO../..#../.#L#S UULLURULULU 4,7 t',
  '7 still 9 G...#/...#L/..O#L/....#/B..../..L../S.L.. UURRUUUULL 6',
  '7 tables 16 .G.../#..2./L#.../L#.../#O.../S..1. RURDRUUUUULL 2',
  '7 lamps 15 G..../...##/.O#LL/.#L##/..#.O/....S LLLULUURUUL 8',
  '8 lamps 10 .G##../L....L/L....L/....../..LL../S....T URUUUU -',
  '8 lamps 10 G..#L#/...#L#/....#./....O./..LL../.S..T. UUUUUL 5',
  '8 lamps 11 G...../L....L/L....L/....../..LL../S....T URUUUUL -',
  '8 lamps 13 ....G./...#../..#L#./..#L#./...#O./S..L.T URUUUURRR 8',
  '8 lamps 15 #L#GO/#L#../.#L../.#L#./...../...F./SF... RURRURUUUUL 10',
  '9 lamps 12 G..../.LLL./...../.LDL./...../.S... RULLUUUU -',
  '9 place 12 ...G./.L.../...../##D../L..../##S.. URUUULUR - s1:21',
  '9 lamps 17 G..../L...L/...../.LLL./.D.../....S LLURRUULUULLL -',
  '9 still 15 G.##../.#LL#./.#D##./..#O../....../L...S. UULDLLLUUUU 3',
  '9 still 11 ..G.#/...#L/D.O#L/...L#/...L./...../.S... UUUURUU 5',
  '10 cover 12 ...G/...#/..../..../.ST. LUUUURDRUR -',
  '10 lamps 11 G...../L....L/L....L/....../.D..../..ST.. UULUUUL -',
  '10 lamps 13 G...../L....L/L#..#L/....../....../L.ST.L LUURUUULL - t',
  '10 lamps 11 .G..../....L./..##../.#LL#./..##O./.S..T# ULUUUUR 1',
  '10 still 14 G.LL../....../...O../..##../.#LL#./.#LD#S UUULLULLUL 5',
  '11 place 15 ...G./...##/D...L/..L##/..#../...S. LLULURURUUR - s1:13',
  '11 still 13 G#L#../O#L#../..#.../.LLLL./..D.../....S. LLLULUUUU 8',
  '11 place 17 ..G../.L..D/...../...../#.#../#L#.S UUULDLLURURUL - s1:21',
  '11 lamps 11 G...../....D./..LL../..LL../....../..ST.. ULUUULU -',
  '11 lamps 12 ..G../..L../...#./..DL./...L./.S... RULUUUUR -',
  '12 lamps 11 G...../..LL../..LL../....../....../S...DT URUUUUL -',
  '12 lamps 10 G...../....##/...#LL/...L##/....O./.S..T. UUUUUL 5',
  '12 lamps 11 G...../....D./....../....../..LL../S.LL.T URUUULU -',
  '12 still 13 .GLL../....../..O.../..##../.#LL#./.#LD#S UUULLLULU 6',
  '12 lamps 12 .G.../...D./LL.LL/...../.L.L./S.... RRUUUUUL -',
  '13 tables 14 ...1G2/B...../.L##L./O#LL#./.#LL#./..##../.S##.. ULUUUUURRRDRRUL 4',
  '13 tables 12 G...../.#..../.2..../.....L/.....L/1S..T. LUURULUU -',
  '13 tables 13 G.##./O#L#./.#L#./..#../....2/...L./S..1B RRRRUULLLULUUU 13',
  '13 lamps 10 ..G.../L....L/L....L/...D../....../.S##T. UUURUU -',
  '13 still 16 L#OG./L#.../#..../...../.LLL./.D.../...S. LURRUUUULLUR 11',
  '14 still 14 ####.G/DL#.../L#O.../#...../..LL../....S. UULLURURUR 5',
  '14 still 16 G..../...../L...L/L.D.L/#...#/##O../LL#.S ULLURUUULLLU 3',
  '14 lamps 10 .G..#L/..L.#L/.....#/.....O/....../S....T UUUURU 4',
  '14 still 8 G#LD#./.#LL#./.O##../....../..LL../.S.... UUULUU 3',
  '14 lamps 11 G...../....D./....../#....#/..LL../S.LL.T URUUULU -',
  '15 still 14 L#..G/L#O../#..../#...#/..L../..L../....S UULUUULURR 7 m5+15',
  '15 still 16 ..LL.G/..LL../....../..O.../..##../.#LL#./.S##.. LUUURRURRUUR 6 m12+18',
  '15 still 16 .....G/....#./...#L#/...#L#/L..O#L/L...SL LULLUUUURRRR 2 m12+18',
  '15 lamps 16 ...G../..LL../....../...F../.LLLL./.L..L./...S.. RRUUULLURUUL - m12+18',
  '15 lamps 14 G..../.L.L./...../....D/L...L/L..SL UUULDLLUUU - m10+15',
  '16 lamps 15 .G..../..LL../....../..LL../F.LL../..LL../....S. LLLUULUUURU - m6+18',
  '16 still 10 LG...L/L.#..L/.#L#O./.#L#../..#.../#...S# UUUUULLL 3 m12+18',
  '16 lamps 14 .GLL../....../....F./.LLLL./.L..L./....../.....S UUUULULLLU - m12+18',
  '16 lamps 15 .GL../.D.../...../L...L/L...L/.S... UURRULLLUUR - m5+15',
  '16 lamps 10 ...G../....../...LL./....../...#../..STL. UUUUUR - m18+12',
  '17 cover 18 G.../..../...P/~~~~/P.../S... RRRULLLUULDDLLURUL -',
  '17 tables 18 ....G/2.P../~~~~~/.P.../.LLL./...../..1S. LULLUURLLURRRR -',
  '17 still 11 ..G../.L.L./.P.../~~~~~/L~O.P/L~.../~.S.. UURRRUU 2',
  '17 still 15 ..LL.G/....../..PO../~~~~~~/P.~LL~/...~~./....S. LLULULRURUR 8',
  '17 still 15 L.G..L/L..O.L/..##../.#LL#./..##../..S... LULUURURRUL 9 m6+18',
  '18 place 9 .L.LG/.L.L./...P./~~~~~/L~..P/L~O../~.S.. UURRRUU 1 s1:2',
  '18 still 17 .G..L/~..../L~.../L~O.P/~~~~~/....P/S~... URRRRLLUURULL 8',
  '18 place 11 .L..G/.L~../....P/~~~~~/...P./~~O../LL~.S ULLURULUR 3 s1:2',
  '18 place 10 ...G../..LL../..LL../.L..L./....../....S. URUUUULL - s1:13',
  '18 place 13 ...G../.L..../....#./##..../LL#U../##...S ULLUUULUR 3 s1:33',
  '19 lamps 18 ....G./FO..LL/#...L./L#..#./L#..../#F..../.FS... LURUUUULLURRRR 8',
  '19 lamps 12 ~LL~G./.~~.UD/....../....F./....../.~..~S ULURULUU 7',
  '19 place 11 G..../#..L./L#.../L#U../#S... RUUUULL 2 s1:18',
  '19 place 15 G..L./...../...../.U.../.##../#LL#S UULLLUURULL 5 s1:15 t',
  '19 still 16 ....G./P...../~~~~~~/.....P/.L..L~/...O~L/...S~L UULURRRURRRR 1',
  '20 still 17 .....G/.L..L./....P./~~~~~~/~LL~.P/.~~.../.SO... RRURURLULURRR 1',
  '20 still 13 GL.../...../O...P/~~~~~/L~.P./L~.../~...S UULLLLLUU 8',
  '20 still 15 G..../~~.../LL~P./~~~~~/PUD~./..~O./....S ULDLLUULUULLL 2,7',
  '20 still 18 ...G../.....O/.....#/....#L/...##L/.....#/LL...S LLLUUUUURRRULL 11 m18+18 t',
  '20 tables 15 ...G./P...2/~~~~~/PLLL./...../...../.1S.. LUULURRRRUL -',
  '21 place 11 L..G.L/L.PO.L/~~~~~~/..~L~P/..~L~./...~../...S.. RURUURU 7 s1:7',
  '21 place 12 ...G./L...L/L...L/...../D#.#./S.... RRUUULURRU - s1:15',
  '21 still 14 ....G./~.P..~/~~~~~~/.....P/.L..L~/...O~L/...S~L UULURRRURR 1',
  '21 place 13 L..GL/...../.U.../~~.../LL~.S UULLLUURR 5 s1:10',
  '21 lamps 9 .G..../....../....../LL..LL/.....D/.S..T. URUUUUL -',
  '22 tables 14 ..G.2/....P/~~~~~/....P/.LLL./.1.../..S.. LURRRUUULL -',
  '22 tables 16 G.2../L...L/L.1.L/..P../~~~~~/P..../....S ULLLLUURULLL -',
  '22 still 14 G...../O....P/~~~~~~/L~.P../L~.L../~...../..S... UUURLLLLLU 10',
  '22 tables 15 .G.#L/.DU#L/....#/...../.L.L./..2../...1S LULUULURUUL 9',
  '22 tables 11 .G..../....3./..~~../..LL2./..LL../..LL1S LUUUUULLL -',
  '23 still 15 G.#L#./..#L#./..O#../....../.L..L./.L..L./.S.... RUURULULUUL 7 m12+18',
  '23 still 15 ..G../...../.#L../#L#UD/#L#../.#.../.S... RURRULUUUUL 7 m15+15 t',
  '23 lamps 13 LLG../...D./~..../...../...../.L..S LLUURULUU - m10+15',
  '23 still 12 G..../...../#..L./...##/DU#LL/...##/S.... URUUURUULL 3 m15+15',
  '23 still 11 G#LL#./.O#D#./...#../....../.L..../S..... UUURULU 5',
  '24 still 11 ....G/..L../....P/~~~~~/.P.~~/.O~LL/..S~~ LUUULUR 2',
  '24 cover 14 ...G#/...../...../...../.S#T. LUUUURDDRUUR - t',
  '24 still 15 G..../L..PO/~~~~~/P..~L/...~L/....~/..S.. UUULLRULLLL 7',
  '24 place 11 .GL..~/..L..L/....../..O~~./..~LL~/...~~./S..... UUURRULUU 5 s2:9,10',
  '24 lamps 10 ....G/##.UD/LL#../##.../...../....F/....S UUUULUUR 6',
  '25 place 14 L..G.L/L##..L/#LL#../L##..L/..O.../....../.S.... ULURRRURUUUL 5 s2:1,2 t',
  '25 place 12 ....G/~.~../L~L~./L~L~./..~../..O../L.S.. URURUUUU 1 s2:20,25',
  '25 place 10 ....G./..~~../.~LL~P/~~~~~~/...OP./L~..~L/LS...L RUURRUUL 4 s1:29',
  '25 place 16 G#LL#./..##../...U../....../L....L/.....S LUUULDLLLUUU 5 s1:14',
  '25 place 10 L.G.L/L.~~L/.O~L~/..~L~/...~./...S. LULUUUUR 5 s1:3',
  '26 lamps 11 .G..../....O#/....#L/....#L/.....#/LS..TL URUUULU 6',
  '26 lamps 10 G...#L/...##L/....O#/..L.../....../.S..T. UUUUUL 5',
  '26 lamps 10 ..G.../LL..LL/....../~...D~/....../.S..T. UURUUU -',
  '26 lamps 14 .....G/...##./..#LL#/...##./...O../S#LL#T URUUUURRRR 7',
  '26 lamps 12 ...G.#/....O#/..###D/.#LL#U/..##../S....T UUUURRRRUL 8',
  '27 place 13 .G..../..LL../..LL../L~...L/~L~.../~L~O../~~S..~ RUUURUUULLL 2 s2:12,13',
  '27 place 11 L.G.L/L.P.L/~~~~~/P..../.~.../~L~O./~L~S. UUULLLRUL 1 s1:1',
  '27 lamps 13 ...G../.O..#./.F.#L#/F..#L#/F.LL#./..LL../S..... UUUURUURR 6',
  '27 still 15 G~LL~./.~LL~./..~~../...UD./....../L...SL ULULDLLUUUU 3',
  '27 place 11 L#G../L#U../#..../...../LS..L RRUUULU 6 s1:12 t',
  '28 tables 11 G2.../...../#..1#/#...#/L#O#L/L#S#L UUURUULLL 1',
  '28 tables 10 .G.../2L~~./.~LL~/.O~~./...../..B../S.1.. RRUULULUUUR 6',
  '28 tables 19 .G.../#...#/..L2./...D./...U1/...##/S.#LL UUURRDRRUULUULL 7',
  '28 still 13 #..G#/L#O#L/L#.#L/#...#/..L../..L../....S UULULUUUR 7 m10+15',
  '28 lamps 15 GLLLL./.L..L./....../.L..LF/....../....../.....S UUUULLLLLUU - m6+18',
  '29 tables 14 2G#../.#L#./O#L#./..#../...B./L..../S...1 RRRRUULLLULUUUR 12',
  '29 tables 11 #..G#/L#O#L/L#.#L/#..2#/...1./#S..# URRULUUUR 7',
  '29 lamps 15 .....G/...O.F/F~..~~/..LL~L/..LL~L/F.LL.~/S..... UUUUURRRRRU 8',
  '29 tables 15 #L#G./#L#UD/.#.../...../..L2./.1.../S.... URRRUURULUU 10',
  '29 lamps 9 L#G.../L#..../#.UD../..F.../....../....S. UULLUUU 5',
  '30 place 12 G...../.~L.../..~.../L~L~../L~L~O./..~.../....S. UUUUUULLLL 2 s2:12,6',
  '30 place 10 L.G../L~.../~L~../~L~P./~~~~~/PO.../...S. ULLLUUUL 3 s1:1',
  '30 still 15 ..G~~/.P~LL/~~~~~/.~DUP/.O~../..~../S.... UURDDRRUUURUR 3,10',
  '30 still 11 ..G../..L../...P~/~~~~~/.P~LL/..O~~/...S. LULUUUL 2',
  '30 lamps 10 G...../....D./..LL../..LL../....../.S..T. UUUULU -',
  '31 lamps 15 LLG.LL/L....L/..O.../..F.#./...#L#/F..#L#/#F.S## LLULUURRUUU 9',
  '31 lamps 10 ..G.../~.O~.~/..~D~~/...U~L/....~L/.S..T~ URULUURU 7 t',
  '31 lamps 12 ..G.../.....L/.#.#../..#L#./..#L#O/.S.#T. UULUUURR 4',
  '31 tables 13 .G..B./..LL../...O../.2.##./..#LL#/#1.###/...S.. LULUUURRRUULLL 8',
  '31 lamps 10 .G..../....../..LL../..LL../....../S...DT URUUUU -',
];

export const WALK_LEVELS: readonly LevelDef[] = LINES.map(unpack);
