/**
 * รวมสองบัญชีของคนเดียวกัน และเลิกรวมภายใน 24 ชั่วโมง
 * เลิกรวมได้เฉพาะเมื่อได้ของเดิมครบทุกช่องจริง:
 * - ก่อนและหลังรวม จดแถวของทั้งสองบัญชีไว้ในธุรกรรมเดียวกับการรวม
 * - ตอนเลิกรวม ฐานข้อมูลเทียบเองว่าตอนนี้ยังเหมือน "หลังรวม" และเมื่อคืนแล้วเหมือน "ก่อนรวม" ทุกช่อง
 *   ไม่เหมือนข้อไหน undo_ok กลายเป็น 0 ซึ่งผิด CHECK ทั้งธุรกรรมจึงย้อนกลับ ไม่มีทางคืนได้แค่บางส่วน
 */
const num = (value) => Number(value ?? 0);
const rows = (result) => result.results ?? [];
const UNDO_HOURS = 24;

/** ตารางของบัญชีที่ย้ายตอนรวม: [ชื่อในคำตอบ, ตาราง, คอลัมน์เจ้าของ, คอลัมน์ที่ห้ามซ้ำต่อคน] */
const MERGE_TABLES = [
  ['checkins', 'daily_checkins', 'volunteer_id', 'stop_id'],
  ['missions', 'daily_mission_completions', 'volunteer_id', 'daily_mission_id'],
  ['missions', 'mission_completions', 'volunteer_id', 'mission_id'],
  ['posts', 'joy_posts', 'volunteer_id', null],
  ['replies', 'joy_replies', 'volunteer_id', null],
  ['reactions', 'joy_reactions', 'volunteer_id', 'post_id, reaction_key'],
  ['rewards', 'joy_reward_events', 'volunteer_id', 'event_key'],
  ['games', 'minigame_scores', 'volunteer_id', 'play_date'],
  ['court', 'court_progress', 'volunteer_id', 'level_id'],
  ['courtShares', 'court_shares', 'author_id', 'given_on'],
];

const PERSON_COLUMNS = ['display_name', 'team_name', 'former_name', 'former_team', 'member_code', 'member_level', 'avatar_url', 'registration_source', 'disabled_at', 'merged_into'];
const picture = (column) => [`length(${column})`, `substr(${column}, -24)`];

/**
 * สิ่งที่จดของแต่ละตาราง
 * - whole: จดครบทุกคอลัมน์ คืนด้วยการลบแล้วใส่แถวเดิม (ไม่มีตารางอื่นอ้างถึงแถวเหล่านี้)
 * - ที่เหลือ: แถวอยู่ที่เดิม คืนเฉพาะช่องใน restore (มีรูปใหญ่ หรือมีของคนอื่นอ้างถึง) คอลัมน์แรกคือ id
 */
export const JOURNAL = [
  {
    table: 'volunteers',
    word: 'ข้อมูลบัญชี',
    where: '(id IN ($from, $into) OR merged_into IN ($from, $into))',
    order: 'id',
    columns: ['id', ...PERSON_COLUMNS, 'is_test', 'pin_code', ...picture('custom_avatar_url')],
    restore: [...PERSON_COLUMNS, 'pin_code'],
  },
  {
    table: 'daily_checkins',
    word: 'เช็กอิน',
    order: 'id',
    columns: ['id', 'volunteer_id', 'bonus_points', 'base_points', 'stop_id', 'method', 'checked_in_at', ...picture('bonus_photo_url')],
    restore: ['volunteer_id', 'bonus_points', 'base_points'],
  },
  { table: 'joy_posts', word: 'โพสต์', order: 'id', columns: ['id', 'volunteer_id'], restore: ['volunteer_id'] },
  { table: 'joy_replies', word: 'คำตอบในบอร์ด', order: 'id', columns: ['id', 'volunteer_id'], restore: ['volunteer_id'] },
  { table: 'court_shares', word: 'ลานที่จัดให้เพื่อน', owner: 'author_id', order: 'id', columns: ['id', 'author_id'], restore: ['author_id'] },
  { table: 'joy_notifications', word: 'การแจ้งเตือน', owner: 'recipient_volunteer_id', order: 'id', columns: ['id', 'recipient_volunteer_id'], restore: ['recipient_volunteer_id'] },
  { table: 'feedback_reports', word: 'เรื่องที่แจ้ง', owner: 'contact_id', order: 'id', columns: ['id', 'contact_id'], restore: ['contact_id'] },
  { table: 'daily_mission_completions', word: 'ภารกิจ', order: 'id', whole: true, columns: ['id', 'volunteer_id', 'daily_mission_id', 'reflection_note', 'buddy_name', 'completed_at'] },
  { table: 'mission_completions', word: 'ภารกิจ', order: 'id', whole: true, columns: ['id', 'volunteer_id', 'mission_id', 'reflection_note', 'buddy_name', 'completed_at'] },
  { table: 'joy_reactions', word: 'การอนุโมทนาในบอร์ด', order: 'volunteer_id, post_id, reaction_key', whole: true, columns: ['post_id', 'volunteer_id', 'reaction_key', 'created_at'] },
  { table: 'joy_reward_events', word: 'ดวงบุญ', order: 'id', whole: true, columns: ['id', 'volunteer_id', 'event_key', 'points', 'reward_date', 'created_at'] },
  { table: 'minigame_scores', word: 'เกม', order: 'volunteer_id, play_date', whole: true, columns: ['volunteer_id', 'play_date', 'best_score', 'max_combo', 'updated_at'] },
  {
    table: 'court_progress',
    word: 'ลานแสง',
    order: 'volunteer_id, level_id',
    whole: true,
    columns: ['volunteer_id', 'level_id', 'light', 'spark', 'petals_left', 'play_json', 'created_at', 'updated_at'],
  },
  { table: 'court_side', word: 'ลานแสง', order: 'volunteer_id, level_id', whole: true, columns: ['volunteer_id', 'level_id', 'play_json', 'created_at'] },
  { table: 'court_share_walks', word: 'ลานจากเพื่อน', order: 'volunteer_id, share_id', whole: true, columns: ['volunteer_id', 'share_id', 'drawn_on', 'status', 'sadhu', 'created_at'] },
  { table: 'court_share_traces', word: 'ลานจากเพื่อน', order: 'volunteer_id, share_id', whole: true, columns: ['share_id', 'volunteer_id', 'trail', 'flower'] },
  {
    table: 'referrals',
    word: 'การชวนเพื่อน',
    where: '(referrer_id IN ($from, $into) OR referred_id IN ($from, $into))',
    order: 'id',
    whole: true,
    columns: ['id', 'referrer_id', 'referred_id', 'status', 'referrer_points', 'referred_points', 'created_at', 'rewarded_at'],
  },
];
const whereOf = (t) => t.where ?? `${t.owner ?? 'volunteer_id'} IN ($from, $into)`;
/** แถวของทั้งสองบัญชีเป็น JSON ก้อนเดียว ลำดับคงที่ */
const stateOf = (t) =>
  `(SELECT json_group_array(json(line)) FROM (SELECT json_array(${t.columns.join(', ')}) AS line FROM ${t.table} WHERE ${whereOf(t)} ORDER BY ${t.order}))`;
const savedOf = (t, moment) => `(SELECT data FROM account_merge_data WHERE merge_id = $id AND moment = '${moment}' AND part = '${t.table}')`;
const same = (moment) => JOURNAL.map((t) => `${stateOf(t)} IS ${savedOf(t, moment)}`);

/** ใส่ค่าตามชื่อ ($from) เป็น ?1 ?2 ตามที่ใช้จริง D1 รับเฉพาะแบบเลขลำดับ */
function named(db, sql, values) {
  const args = [];
  const at = new Map();
  const text = sql.replace(/\$([a-z]+)\b/g, (_, name) => {
    if (!at.has(name)) {
      args.push(values[name]);
      at.set(name, args.length);
    }
    return `?${at.get(name)}`;
  });
  return db.prepare(text).bind(...args);
}

const journal = (db, values, moment) =>
  JOURNAL.map((t) => named(db, `INSERT INTO account_merge_data (merge_id, moment, part, data) SELECT $id, '${moment}', '${t.table}', ${stateOf(t)}`, values));

/** ย้ายทุกอย่างจาก $from ไป $into ในครั้งเดียว ที่ซ้ำกันเก็บผลที่ดีกว่า ไม่มีดวงบุญหาย */
function mergeStatements(db, from, into, values) {
  const run = (sql) => named(db, sql, values);
  const betterPhoto = `EXISTS (
    SELECT 1 FROM daily_checkins a WHERE a.volunteer_id = $from AND a.stop_id = daily_checkins.stop_id AND a.bonus_points > daily_checkins.bonus_points)`;
  const statements = [
    // รูปที่กำลังจะถูกแทน เก็บไว้เผื่อเลิกรวม
    run(`INSERT INTO account_merge_data (merge_id, moment, part, data) SELECT $id, 'photo', CAST(id AS TEXT), bonus_photo_url FROM daily_checkins WHERE volunteer_id = $into AND ${betterPhoto}`),
    // เช็กอินวันเดียวกัน: ถ้าบัญชีเก่ามีรูปที่ได้โบนัสมากกว่า ให้รูปและโบนัสตามมา
    run(
      `UPDATE daily_checkins SET
         bonus_photo_url = (SELECT a.bonus_photo_url FROM daily_checkins a WHERE a.volunteer_id = $from AND a.stop_id = daily_checkins.stop_id),
         bonus_points = (SELECT a.bonus_points FROM daily_checkins a WHERE a.volunteer_id = $from AND a.stop_id = daily_checkins.stop_id)
       WHERE volunteer_id = $into AND ${betterPhoto}`,
    ),
    // แต้มของวันเดียวกันไม่เท่ากัน (ผู้ดูแลเปลี่ยนแต้มระหว่างนั้น): เก็บแต้มที่มากกว่า
    run(
      `UPDATE daily_checkins SET base_points = MAX(
           COALESCE(base_points, (SELECT merit_points FROM route_stops WHERE id = stop_id)),
           COALESCE((SELECT a.base_points FROM daily_checkins a WHERE a.volunteer_id = $from AND a.stop_id = daily_checkins.stop_id),
                    (SELECT merit_points FROM route_stops WHERE id = stop_id)))
       WHERE volunteer_id = $into AND EXISTS (
         SELECT 1 FROM daily_checkins a WHERE a.volunteer_id = $from AND a.stop_id = daily_checkins.stop_id
           AND a.base_points IS NOT daily_checkins.base_points)`,
    ),
    run(
      `INSERT INTO minigame_scores (volunteer_id, play_date, best_score, max_combo, updated_at)
       SELECT $into, play_date, best_score, max_combo, updated_at FROM minigame_scores WHERE volunteer_id = $from
       ON CONFLICT (volunteer_id, play_date) DO UPDATE SET
         best_score = MAX(best_score, excluded.best_score), max_combo = MAX(max_combo, excluded.max_combo)`,
    ),
    run(
      `INSERT INTO court_progress (volunteer_id, level_id, light, spark, petals_left, play_json, created_at, updated_at)
       SELECT $into, level_id, light, spark, petals_left, play_json, created_at, updated_at FROM court_progress WHERE volunteer_id = $from
       ON CONFLICT (volunteer_id, level_id) DO UPDATE SET
         play_json = CASE WHEN excluded.light > light OR (excluded.light = light AND excluded.petals_left > petals_left) THEN excluded.play_json ELSE play_json END,
         light = MAX(light, excluded.light), spark = MAX(spark, excluded.spark), petals_left = MAX(petals_left, excluded.petals_left)`,
    ),
    run('DELETE FROM minigame_scores WHERE volunteer_id = $from'),
    run('DELETE FROM court_progress WHERE volunteer_id = $from'),
  ];
  for (const [, table, owner] of MERGE_TABLES) {
    if (table !== 'minigame_scores' && table !== 'court_progress') statements.push(run(`UPDATE OR IGNORE ${table} SET ${owner} = $into WHERE ${owner} = $from`));
  }
  statements.push(
    run('UPDATE OR IGNORE court_share_walks SET volunteer_id = $into WHERE volunteer_id = $from'),
    run('UPDATE OR IGNORE court_share_traces SET volunteer_id = $into WHERE volunteer_id = $from'),
    run('UPDATE OR IGNORE court_side SET volunteer_id = $into WHERE volunteer_id = $from'),
    run('UPDATE joy_notifications SET recipient_volunteer_id = $into WHERE recipient_volunteer_id = $from'),
    run('UPDATE feedback_reports SET contact_id = $into WHERE contact_id = $from'),
    run('UPDATE OR IGNORE referrals SET referred_id = $into WHERE referred_id = $from'),
    run('UPDATE referrals SET referrer_id = $into WHERE referrer_id = $from'),
    // ชวนตัวเองไม่ได้
    run("DELETE FROM referrals WHERE referrer_id = referred_id AND referrer_id = $into AND status = 'pending'"),
    run("UPDATE volunteers SET disabled_at = COALESCE(disabled_at, datetime('now')), merged_into = $into, member_code = '' WHERE id = $from"),
    run('UPDATE volunteers SET merged_into = $into WHERE merged_into = $from'),
    run(
      `UPDATE volunteers SET custom_avatar_url = (SELECT a.custom_avatar_url FROM volunteers a WHERE a.id = $from)
       WHERE id = $into AND custom_avatar_url = ''`,
    ),
  );
  if (from.member_code && !into.member_code) {
    statements.push(
      // คนเดียวกันมักใช้ PIN เดียวกัน ชื่อกับ PIN ซ้ำกันสองบัญชีไม่ได้ บัญชีที่ปิดจึงคืน PIN ให้บัญชีที่เก็บไว้
      run("UPDATE volunteers SET pin_code = pin_code || '-' || id WHERE id = $from AND pin_code = (SELECT pin_code FROM volunteers WHERE id = $into)"),
      db
        .prepare(
          `UPDATE volunteers SET former_name = display_name, former_team = team_name, display_name = ?, team_name = ?, member_code = ?,
             member_level = ?, avatar_url = ?, registration_source = 'vpeace_verified' WHERE id = ?`,
        )
        .bind(from.display_name, from.team_name, from.member_code, from.member_level, from.avatar_url, into.id),
    );
  }
  return statements;
}

/** คืนทุกแถวตามที่จดไว้ก่อนรวม */
function restoreStatements(db, values) {
  const run = (sql) => named(db, sql, values);
  // พักชื่อไว้ก่อน ระหว่างคืนทีละแถวจะได้ไม่มีสองบัญชีชื่อและ PIN ซ้ำกัน
  const aside = run('UPDATE volunteers SET display_name = id WHERE id = $into');
  const statements = JOURNAL.flatMap((t) => {
    const saved = `json_each(${savedOf(t, 'before')})`;
    const cell = (column) => `json_extract(j.value, '$[${t.columns.indexOf(column)}]')`;
    if (t.whole) {
      return [
        run(`DELETE FROM ${t.table} WHERE ${whereOf(t)}`),
        run(`INSERT INTO ${t.table} (${t.columns.join(', ')}) SELECT ${t.columns.map(cell).join(', ')} FROM ${saved} j`),
      ];
    }
    return [run(`UPDATE ${t.table} SET ${t.restore.map((column) => `${column} = ${cell(column)}`).join(', ')} FROM ${saved} j WHERE ${t.table}.id = ${cell('id')}`)];
  });
  statements.push(
    run(
      `UPDATE daily_checkins SET bonus_photo_url = p.data FROM account_merge_data p
       WHERE p.merge_id = $id AND p.moment = 'photo' AND daily_checkins.id = CAST(p.part AS INTEGER)`,
    ),
    // การรวมใส่รูปโปรไฟล์ให้เฉพาะบัญชีที่ยังไม่มีรูปของตัวเอง
    run(
      `UPDATE volunteers SET custom_avatar_url = '' WHERE id = $into AND custom_avatar_url <> '' AND EXISTS (
         SELECT 1 FROM json_each(${savedOf(JOURNAL[0], 'before')}) j
         WHERE json_extract(j.value, '$[0]') = $into AND json_extract(j.value, '$[${JOURNAL[0].columns.indexOf('length(custom_avatar_url)')}]') = 0)`,
    ),
  );
  return [aside, ...statements];
}

/**
 * @param {import('hono').Hono} app
 * @param {object} tools ส่วนที่ใช้ร่วมกันจาก admin.mjs
 */
export function registerMergeRoutes(app, { guard, fail, readBody, audit, now, loadPeople, loadItems, toItem, batchUnlessTaken, BAD, NO_PERSON, NAME_TAKEN }) {
  const untilOf = (row) => new Date(Date.parse(row.created_at) + UNDO_HOURS * 3_600_000).toISOString();

  /** จำนวนที่ย้ายได้ และที่ทั้งสองบัญชีมีเหมือนกัน */
  async function countMerge(db, fromId, intoId) {
    const results = await db.batch(
      MERGE_TABLES.map(([, table, owner, unique]) =>
        db
          .prepare(
            `SELECT COUNT(*) AS n, COALESCE(SUM(${unique ? `(${unique}) IN (SELECT ${unique} FROM ${table} WHERE ${owner} = ?2)` : '0 * length(?2)'}), 0) AS same
             FROM ${table} WHERE ${owner} = ?1`,
          )
          .bind(fromId, intoId),
      ),
    );
    const moves = {};
    const skipped = {};
    results.forEach((result, i) => {
      const [key] = MERGE_TABLES[i];
      const r = rows(result)[0];
      moves[key] = (moves[key] ?? 0) + num(r.n) - num(r.same);
      skipped[key] = (skipped[key] ?? 0) + num(r.same);
    });
    return { moves, skipped };
  }

  app.post(
    '/api/admin/volunteers/:id/merge',
    guard(async (c, db) => {
      const body = await readBody(c);
      const intoId = c.req.param('id');
      const fromId = typeof body?.fromId === 'string' ? body.fromId : '';
      if (!fromId) return fail(c, 400, 'เลือกบัญชีที่จะรวมเข้ามาก่อน');
      if ((body.preview === true) === (body.confirm === true)) return fail(c, 400, 'ดูก่อนว่าอะไรจะย้ายบ้าง แล้วค่อยยืนยันรวมบัญชี');
      if (fromId === intoId) return fail(c, 400, 'เลือกสองบัญชีที่ต่างกัน');
      const people = await loadPeople(db, [fromId, intoId]);
      const from = people.get(fromId);
      const into = people.get(intoId);
      if (!from || !into) return fail(c, 404, NO_PERSON);
      if (into.disabled_at) return fail(c, 409, 'บัญชีที่จะเก็บไว้ปิดอยู่ เปิดบัญชีก่อน');
      if (from.merged_into) return fail(c, 409, 'บัญชีนี้รวมไปแล้ว');
      if (Boolean(from.is_test) !== Boolean(into.is_test) || (from.registration_source === 'demo_seed') !== (into.registration_source === 'demo_seed')) {
        return fail(c, 409, 'รวมบัญชีทดลองกับบัญชีจริงไม่ได้');
      }
      if (from.member_code && into.member_code && from.member_code !== into.member_code) {
        return fail(c, 409, 'สองบัญชีนี้ผูก V-PEACE คนละรหัส ยกเลิกการผูกบัญชีที่ผิดก่อน');
      }
      const { moves, skipped } = await countMerge(db, fromId, intoId);
      if (body.preview === true) {
        const [a, b] = await loadItems(db, [fromId, intoId]);
        const brief = (x) => ({ id: x.id, displayName: x.displayName, merit: x.merit, days: x.days });
        return c.json({ from: brief(a), into: brief(b), moves, skipped, undoHours: UNDO_HOURS });
      }
      const summary = `เช็กอิน ${moves.checkins} ภารกิจ ${moves.missions} โพสต์ ${moves.posts}`;
      const merge = { id: crypto.randomUUID(), created_at: now().toISOString() };
      const values = { id: merge.id, from: fromId, into: intoId };
      const saved = await batchUnlessTaken(db, [
        // ของที่จดไว้เผื่อเลิกรวม เก็บเท่าที่ยังใช้ได้
        db
          .prepare('DELETE FROM account_merge_data WHERE merge_id IN (SELECT id FROM account_merges WHERE created_at < ?)')
          .bind(new Date(now().getTime() - UNDO_HOURS * 3_600_000).toISOString()),
        db
          .prepare('INSERT INTO account_merges (id, from_id, into_id, from_name, into_name, actor_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind(merge.id, fromId, intoId, from.display_name, into.display_name, c.get('admin').name, merge.created_at),
        ...journal(db, values, 'before'),
        ...mergeStatements(db, from, into, values),
        ...journal(db, values, 'after'),
        audit(c, 'volunteer.merge', `${intoId} รับ ${from.display_name} (${fromId}): ${summary}`),
        audit(c, 'volunteer.merged_away', `${fromId} รวมเข้ากับ ${into.display_name} (${intoId})`),
      ]);
      if (!saved) return fail(c, 409, NAME_TAKEN);
      return c.json({ volunteer: await toItem(db, intoId), undo: { id: merge.id, until: untilOf(merge) } });
    }),
  );

  /** เหตุผลที่เลิกรวมไม่ได้ '' = ได้ */
  async function whyNot(db, merge) {
    if (merge.undone_at) return 'เลิกรวมครั้งนี้ไปแล้ว';
    if (untilOf(merge) <= now().toISOString()) return `เลิกรวมได้ภายใน ${UNDO_HOURS} ชั่วโมงหลังรวมเท่านั้น`;
    const values = { id: merge.id, from: merge.from_id, into: merge.into_id };
    const [result] = await db.batch([named(db, `SELECT ${same('after').map((test, i) => `${test} AS t${i}`).join(', ')}`, values)]);
    const moved = JOURNAL.filter((_, i) => !num(rows(result)[0][`t${i}`])).map((t) => t.word);
    return moved.length > 0 ? `มีการเปลี่ยนแปลงหลังจากรวมแล้ว (${[...new Set(moved)].join(', ')}) จึงคืนให้ตรงของเดิมทั้งหมดไม่ได้` : '';
  }

  app.post(
    '/api/admin/merges/:id/undo',
    guard(async (c, db) => {
      const body = await readBody(c);
      if (!body || (body.preview === true) === (body.confirm === true)) return fail(c, 400, BAD);
      const merge = await db.prepare('SELECT * FROM account_merges WHERE id = ?').bind(c.req.param('id')).first();
      if (!merge) return fail(c, 404, 'ไม่พบการรวมบัญชีครั้งนี้');
      const reason = await whyNot(db, merge);
      if (body.preview === true) {
        return c.json({
          allowed: !reason,
          reason,
          from: { id: merge.from_id, displayName: merge.from_name },
          into: { id: merge.into_id, displayName: merge.into_name },
        });
      }
      if (reason) return fail(c, 409, reason);
      const values = { id: merge.id, from: merge.from_id, into: merge.into_id, now: now().toISOString(), who: c.get('admin').name };
      const check = (moment, more) => `CASE WHEN ${[...more, ...same(moment)].join(' AND ')} THEN 1 ELSE 0 END`;
      let saved;
      try {
        saved = await batchUnlessTaken(db, [
          named(db, `UPDATE account_merges SET undo_ok = ${check('after', ['undone_at IS NULL'])}, undone_at = $now, undone_by = $who WHERE id = $id`, values),
          ...restoreStatements(db, values),
          named(db, `UPDATE account_merges SET undo_ok = ${check('before', [])} WHERE id = $id`, values),
          db.prepare('DELETE FROM account_merge_data WHERE merge_id = ?').bind(merge.id),
          audit(c, 'volunteer.unmerge', `${merge.into_id} แยกกลับจาก ${merge.from_name} (${merge.from_id})`),
          audit(c, 'volunteer.unmerged', `${merge.from_id} แยกกลับจาก ${merge.into_name} (${merge.into_id})`),
        ]);
      } catch (err) {
        if (!/CHECK/i.test(`${err?.message ?? ''} ${err?.cause?.message ?? ''}`)) throw err;
        const why = await whyNot(db, await db.prepare('SELECT * FROM account_merges WHERE id = ?').bind(merge.id).first());
        return fail(c, 409, why || 'คืนให้ตรงของเดิมทั้งหมดไม่ได้ จึงไม่ได้เปลี่ยนอะไร');
      }
      if (!saved) return fail(c, 409, NAME_TAKEN);
      return c.json({ volunteer: await toItem(db, merge.into_id), from: await toItem(db, merge.from_id) });
    }),
  );

  /** การรวมล่าสุดเข้าบัญชีนี้ที่ยังลองเลิกได้ */
  async function lastMerge(db, intoId) {
    const row = await db
      .prepare('SELECT * FROM account_merges WHERE into_id = ? AND undone_at IS NULL AND created_at > ? ORDER BY created_at DESC LIMIT 1')
      .bind(intoId, new Date(now().getTime() - UNDO_HOURS * 3_600_000).toISOString())
      .first();
    return row ? { id: row.id, fromId: row.from_id, fromName: row.from_name, at: row.created_at, by: row.actor_name, until: untilOf(row) } : null;
  }
  return { lastMerge };
}
