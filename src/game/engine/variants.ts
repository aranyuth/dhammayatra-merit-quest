/** ลานเดิมกลับซ้ายขวา: ใช้กับลานเดินเล่นรอบสอง และใช้แปลงคำตอบกลับก่อนส่งให้เซิร์ฟเวอร์ */
import type { LevelDef, PlayInput } from '../types.ts';

const flipCell = (w: number, cell: number) => cell - (cell % w) + (w - 1 - (cell % w));

export function mirrorPlay(w: number, play: PlayInput): PlayInput {
  return { path: play.path.map((c) => flipCell(w, c)), stills: [...play.stills], spares: play.spares.map((c) => flipCell(w, c)) };
}

export function mirrorLevel(level: LevelDef): LevelDef {
  const w = level.rows[0].length;
  return {
    ...level,
    rows: level.rows.map((row) => row.split('').reverse().join('')),
    mist: level.mist?.map((c) => flipCell(w, c)),
    secret: level.secret === undefined ? undefined : flipCell(w, level.secret),
    solution: mirrorPlay(w, level.solution),
  };
}
