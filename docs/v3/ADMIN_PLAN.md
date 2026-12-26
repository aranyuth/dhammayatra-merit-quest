# Admin: structure and API contract

## Structure
วันนี้ · วันและรหัส · สมาชิก · เรื่องแจ้ง · บอร์ดและลานจากเพื่อน · ภารกิจ · ประกาศ · ผู้ดูแลและบันทึก
- Phone: today's date and day number, today's code with "แสดง QR", three figures, attention list. Sections in a sticky scrolling bar.
- Laptop (from 1024 px): full width, section list on the left, figures, 31-day bars beside the department table, attention on the right.
- Admin stands outside the player shell: no lab banner, no bottom nav, a clear way back. The menu entry shows only on a device that has an organiser code or opens `?admin=1`. Hidden entrance (owner's request): hold the profile picture in the header, or the bear or RBK emblem before sign-in, for 5 seconds. The code is still asked for. A quiet text link "สำหรับผู้จัดงาน" at the very bottom of the name search screen leads there too.

## Definitions (Bangkok day, UTC+7; test, demo and disabled accounts excluded everywhere)
- members: volunteers; newToday by created_at
- checkedInToday: distinct volunteers checked in at the stop of the day asked for (not the time of tapping); also `tappedToday` = check-ins made on that calendar date
- missionsToday: completions at that stop / (its check-ins x its visible missions)
- activeToday: distinct volunteers with any dated write that date
- byDay: 31 rows {day, checkins, missions}
- departments: verified members only {name, members, checkedIn, merit}
- top people of the day: shown to organisers for thanking, by points earned that date
- never claim: visits, online now, time spent

## API (JSON; errors {error} in Thai with 400/401/403/404/409/429; all under the admin gate). O = owner only
| Method and path | In | Out |
|---|---|---|
| GET /api/admin/dashboard?day= | day 1-31, default today | {date, day, stop:{id,title,landmark,unlockDate}, code:{value,qrToken,guessable}\|null, dayLock, figures:{members,newToday,verified,directory,checkedIn,tappedToday,missionsDone,missionsPossible,activeToday}, byDay:[], departments:[], thanks:{missions,complete,people:[]}, court:{playersToday,levelsToday,lightsTotal,sharedToday,walksToday}, attention:[{kind,count,text,section}]} |
| GET /api/admin/stops | | {stops:[{id,day,title,landmark,unlockDate,meritPoints,checkins,hasCode,guessable}]} |
| GET /api/admin/stops/:id/code | | {dailyCode,qrToken} (audited; staff only for today and tomorrow) |
| PATCH /api/admin/stops/:id O | {title?,landmark?,unlockDate?,description?} | {stop} |
| POST /api/admin/stops/:id/regenerate-code O | {confirm:true} | {dailyCode,qrToken} |
| GET /api/admin/volunteers?page=&filter=&sort=; with typed text POST /api/admin/volunteers/search {q,page,filter,sort,day} | 50 a page; filter all\|verified\|self\|test\|disabled\|checkedInToday\|notCheckedInToday | {total,page,pages,items:[{id,displayName,team,avatarEmoji,avatarUrl,memberCode,source,days,missions,merit,isTest,disabled,createdAt}]} |
| GET /api/admin/volunteers/:id | | {volunteer, checkins:[{day,at,method}], missionsByDay:[], posts, court:{levels,lights}, history:[audit rows]} |
| PATCH /api/admin/volunteers/:id O | {displayName?,teamName?,isTest?,disabled?} | {volunteer} |
| POST /api/admin/volunteers/:id/reset-pin O | {confirm:true} | {pin} shown once |
| POST /api/admin/volunteers/:id/checkins (staff too) | {day, reason} | {checkins} |
| DELETE /api/admin/volunteers/:id/checkins/:day O | {reason} | {checkins} |
| POST /api/admin/volunteers/:id/link-preview O | {memberCode} | {member, conflict:{id,displayName}\|null} |
| POST /api/admin/volunteers/:id/link-vpeace O | {memberCode} | {volunteer}; 404/409 on faults |
| DELETE /api/admin/volunteers/:id/link-vpeace O | | {volunteer} with the former name |
| POST /api/admin/volunteers/:id/merge O | {fromId, preview?:true} | preview: {moves:{checkins,missions,posts,...},skipped}; real: {volunteer} |
| GET /api/admin/missions | | {daily:[{id,day,order,title,description,guidanceTip,meritPoints,hidden,done}], tracks:[...]} |
| PATCH /api/admin/missions/:kind/:id O | {title?,description?,guidanceTip?,meritPoints?,hidden?} kind=daily\|track | {mission} |
| GET /api/admin/board?filter=&page= | filter all\|image\|hidden | {total,pages,items:[{id,kind:post\|reply,...}]} |
| PATCH /api/admin/board/:kind/:id | {hidden:bool, reason?} | {item} |
| GET /api/admin/court-shares?day=&page= | | {total,items:[{id,day,rows,walks,sadhus,hidden}]} no author |
| PATCH /api/admin/court-shares/:id | {hidden} | {item} |
| GET/POST /api/admin/announcements, DELETE .../:id | POST {text<=160, tone:info\|important, startsAt?, endsAt} O | {items} |
| GET /api/admin/export?kind=members\|day\|departments&day= | header token only | CSV with BOM, formula-safe |
| POST /api/admin/logout-check, GET /api/admin/audit?page=&actor=&action= O | | audit rows with ISO UTC times; the page shows Thai time |
Reports use server/feedback.mjs and src/components/feedback/FeedbackAdmin.tsx as they are.
Public: `/api/state` carries `announcement:{id,text,tone}|null`; players see one quiet, dismissible banner.

### Exact shapes (backend, additive to the table above)
- Section ids used in `attention[].section`: `today`, `stops`, `members`, `feedback`, `board`, `missions`, `announcements`, `admins`. Kinds: `feedback` (unread reports), `noCode` / `guessable` (days from today on), `newImages` (visible posts with a picture on that date), `duplicateLink` (one V-PEACE code on several accounts), `loginFailed` (owner only, last 24 h).
- All times are ISO UTC (`2027-01-05T03:04:05Z`). `date` and `unlockDate` are Bangkok calendar dates `YYYY-MM-DD`.
- A normal account = not test, not demo, not disabled. Every figure and list counts normal accounts only, except the filters `test` (test and demo) and `disabled`.
- Not configured (no ADMIN_TOKEN and no organiser code): every admin path answers 403 `{error, setup:true}`. Wrong or missing code: 401. Too many wrong codes from one address: 429 with `Retry-After` (15 minutes after 10 failures). Personal codes (`RBK-...`) keep working during the pause because they cannot be guessed; the master code waits.
- `GET /api/admin/me` -> `{name, role, isMaster}`; `GET /api/admin/users`, `POST` `{displayName, role}` -> `{user, token}` once, `DELETE /api/admin/users/:id` stay as they are.
- dashboard: no `day` = today's day (before the event day 1, after it day 31) and `date` = today. With `day`, `date` = that stop's date. `today` = today's day number or null outside the event. `code` is filled only for the stop of today or tomorrow; other days: `code:null` with `hasCode:true`, open it through `/stops/:id/code` (audited). `departments[].checkedIn` = checked in at the stop; `merit` = all points so far. `departments[]` also has `yesterday` and `usual` (check-ins by this time of day yesterday, and the median of up to six earlier days; null when it cannot be compared) and `low` (clearly below its own usual level, after taking out what the whole event is down). `thanks` = people who finished every visible mission of the day: `missions` in the day, `complete` how many people, `people:[{id, displayName, team, avatarEmoji, avatarUrl}]` = everyone when 20 or fewer, otherwise 5 picked at random (no ranking). `GET /api/admin/thanks?day=` → `{day, people:[{id, displayName, team}]}`, everyone, by department and name; helpers may read it. (Replaces `topPeople`, which cut through ties.) `missionsDone` / `missionsPossible` and `byDay[].missions` count visible missions only. `court.playersToday` / `levelsToday` for a past date can be low, because replaying a level moves its date.
- dashboard also has `arrivals` = `{hours:[{hour,n}], other, returning}` for the shown day: check-ins members made themselves on that date, by Thai hour; `other` = the rest of the day's check-ins (made on a later date or by an organiser); `returning` = people of that day who had checked in before that midnight (null on day 1). `summary` is null except after the event without `day`: `{people, again, checkins, missions, days, perDay, fullest:{days:[],checkins}|null, departments:[{name, members, came, share}]}`; `people` = came at least once, `again` = more than one day, `perDay` = check-ins / days of the event.
- stops items also carry `description` (for the edit form). PATCH answers `{stop}` in the same shape. Two stops cannot share a date (409).
- volunteers: 50 a page; `sort` = `merit` (default) | `name` | `newest` | `days`; `filter` checkedInToday/notCheckedInToday use today's stop, or `day=` if given. `source` = `vpeace_verified` | `self_registered` | `demo_seed`.
- volunteer detail: `volunteer` = list item + `{firstName, lastName, nickname, level, formerName, mergedInto}`; `checkins[].method` = `qr` | `daily_code` | `tap` | `organizer`; `missionsByDay` = `[{day, done}]`; `posts` = number; `court` = `{levels, lights}`; `history` = audit rows of this person, newest first, at most 50.
- reset-pin answers 409 for a member linked to V-PEACE: they enter by picking their name and have no PIN.
- link-preview `member` = `{memberCode, fullName, department, level, avatarUrl}`. Unlink answers 409 when the account came straight from the directory and so has no former name.
- merge preview: `{from, into, moves, skipped}`; `from` / `into` = `{id, displayName, merit, days}`; `moves` and `skipped` = `{checkins, missions, posts, replies, reactions, rewards, games, court, courtShares}`. `skipped` = both accounts already have it, so it counts once and the better result is kept. The emptied account is disabled with `mergedInto`; entering with its old name and PIN opens the merged account.
- missions: `tracks` = `[{id, title, missions:[{id, order, title, description, guidanceTip, meritPoints, hidden, done}]}]`. Points of a mission somebody already completed can go up, not down (409), because lowering them would take points away. Range 0-500. Creating missions is not part of the page.
- board: 30 a page, newest first. Item `{id, kind, postId, volunteerId, displayName, team, activityTitle, content, imageUrl, hidden, createdAt, reactions, replies}`.
- court-shares: 30 a page, `{total, page, pages, items}`; `day` = event day it was given (null outside the event); `rows` = strings of the board, top to bottom.
- announcements items: `{id, text, tone, startsAt, endsAt, createdBy, active}`, newest first; a time without a zone is read as Bangkok time. Players see one: important first, then newest.
- audit: `{total, page, pages, entries:[{id, actorName, actorRole, action, target, createdAt}], actors:[], actions:[]}`, 50 a page; `actors` and `actions` are the values for the filters.
- export also takes `filter=self|verified` for members. Fetch it with the header and save the blob.
- `logout-check` -> `{ok:true}` and one audit row; call it before forgetting the code on the device.

### Round 3 shapes (ADMIN_SCORE_2.md, backend half). Where this differs from the text above, this wins
**Entry code (3)**
- A right code always gets in. Wrong code: 401 `{error, triesLeft}` for the first 10 in 15 minutes from one address (`triesLeft` counts down to 0). After that a wrong code gets 429 `{error, retryAfter}` + `Retry-After`; `retryAfter` = seconds until wrong codes are checked at normal speed again. The code box and button stay usable during that time: show the time, do not lock the form. Wrong codes sent meanwhile are checked one per second in a queue of 25 seconds at most, so an answer can take a few seconds; when the queue is full the answer is 429 with `retryAfter` 25 without a check: send the code again after that time.
- No code sent at all: 401 without `triesLeft`.

**Check-ins (1, 2, 4, 9, 10)**
- `checkins[]` items (detail, add, remove) become `{day, at, method, addedBy, photoUrl, canRemove, undoUntil}`: `addedBy` = organiser's name or null; `photoUrl` = "" when there is no photo; `canRemove` = the person looking may remove it now; `undoUntil` = ISO time when a helper's own undo ends, null for owners and other rows.
- `POST /volunteers/:id/checkins`: a day that has not come → 400, whatever DAY_LOCK says. Answer adds `bonusPoints` (streak and invitation points given to this member just now).
- `GET /volunteers/:id/checkins/:day/removal` (helpers too) → `{day, method, allowed, reason, points:{checkin, photo, streak, total}, streaks:[3,7], undoUntil}`. `streaks` = the 3- or 7-day rewards that go too. `reason` = Thai text when `allowed` is false (says whom to ask). Call it before the dialog and show `points.total`.
- `DELETE /volunteers/:id/checkins/:day` `{reason}` → `{checkins, removed:{checkin, photo, streak, total}}`. Helper: only `method=organizer` rows they added themselves in the last 10 minutes, else 403 with whom to ask. Missions of the day and invitation points stay.
- `POST /api/admin/checkins` (helpers too) `{ids:[1..50], day, reason}` → `{day, added, results:[{id, displayName, status, bonusPoints}]}` in the order sent; `status` = `added` | `already` | `disabled` | `notFound`. 400 when nothing can be read from the request; otherwise 200 even if nobody was added. Repeated ids count once.
- `DELETE /volunteers/:id/avatar` `{reason?}` (helpers too) → `{volunteer}`; the V-PEACE picture or the emoji shows again. 404 when there is no own picture. `volunteer.ownPicture` (boolean, in the detail) says whether to show the button.
- `DELETE /volunteers/:id/checkins/:day/photo` `{reason?}` (helpers too) → `{checkins}`. The check-in and its points stay.

**Days (6)**
- Stop items (list, PATCH answer) also carry `storyTitle`, `storySubtitle`, `storyBody`. PATCH also takes `meritPoints` (whole number 0-500), `storyTitle` (<=120), `storySubtitle` (<=160), `storyBody` (<=2000, line breaks kept); an empty story field means "same as the day's own text".
- `landmark` and `description` no longer contain a date. Show the date from `unlockDate` everywhere. PATCH refuses nothing here, but a typed-in date will not follow a moved day.
- Changing `meritPoints` counts for check-ins made from then on. Points people already have stay exactly the same.

**Dashboard (5, 7)**
- `phase` = `before` | `during` | `after` the event.
- `figures.checkedInShare` = checkedIn / members (0-1, 4 decimals, 0 without members).
- `compare` = `{date, day, at, checkedIn, tappedToday, newToday, missionsDone}`: the same figures as they stood 24 hours ago, for the day before. null when another day than today is open, or there is no day before. `activeToday` is not compared.
- `departments[]` adds `share` (checkedIn / members) and `byDay:[{day, checkedIn}]`, up to seven days ending at the shown day, oldest first.

**Members, export, audit (5, 12)**
- `volunteers/search`: an exact display name, nickname or member code comes first, then names that start with the text, then the chosen sort.
- Export: helpers get member codes as `•••41`; owners get them whole.
- Reports CSV writes Thai time. Audit targets for the board read `โพสต์ #12 "<activity>" ของ <name>` / `คำตอบ #7 ในโพสต์ #12 ของ <name>`.

**V-PEACE list (11), owner only**
- `POST /api/admin/directory/import` `{rows:[{memberCode, fullName, position?, department?, level?, status?, meritCount?}], preview:true}`, up to 10,000 rows (the page reads the CSV). A field left out or empty keeps what is there. → `{total, counts:{new, changed, unchanged, faulty, missing}, new:[{memberCode, fullName, department}], changed:[{memberCode, fullName, changes:[{field, from, to}]}], faulty:[{row, memberCode, fullName, reason}]}`. The lists hold at most 100 rows each; `counts` are complete. `row` counts from 1. `missing` = members in the database who are not in the file; they are always kept.
- Apply: the same body with `confirm:true` instead of `preview` → `{applied, counts}`. Faulty rows are skipped. It is all or nothing. Accounts already opened keep their name and department.
- `status` = `active` | `inactive` | `expired` | `other`.

**Create a mission (11), owner only**
- `POST /api/admin/missions/daily` `{day, title, description, guidanceTip, meritPoints}` or `POST /api/admin/missions/track` `{trackId, title, description, guidanceTip, meritPoints}` → 201 `{mission}` in the PATCH shape, placed last. Same limits as editing. At most 8 missions a day; that and a title already used in the same day or track answer 409. There is no delete: hide it.

**Players' side (12, 13)**
- Too many wrong check-in codes (10 in 10 minutes, per member): `POST /api/checkin` answers 429 `{error, retryAfter}` in seconds; one more try every 30 seconds until the 10 minutes are over.

### Round 4 shapes (ADMIN_SCORE_3.md, backend half). Where this differs from the text above, this wins
**Entry code (4)**
- A master code (ADMIN_TOKEN) of 20 characters or more is let in at once, however many wrong codes come from that network. A shorter one waits in the queue like any other try. Nothing clears the wrong tries of a network except time (15 minutes). Personal codes (`RBK-...`) are always let in at once.
- `attention[]` gets kind `shortMaster` (owner only, section `admins`) while ADMIN_TOKEN is shorter than 20 characters.
- Unknown `/api/admin/...` paths: JSON 404 `{error}` to organisers and helpers, 401 without a code. Unknown `/api/...` paths: JSON 404.

**Merge (8, 12)**, owner only
- `POST /volunteers/:id/merge` needs `preview:true` or `confirm:true`; neither or both → 400. The preview adds `undoHours: 24`. The real answer adds `undo: {id, until} | null` (null = merged, but no undo can be offered).
- `GET /volunteers/:id` adds `mergeUndo: {id, fromId, fromName, at, by, until} | null` (owner only; the newest merge into this member that can still be tried).
- `POST /api/admin/merges/:id/undo` `{preview:true}` → `{allowed, reason, from:{id, displayName}, into:{id, displayName}}`; `{confirm:true}` → `{volunteer, from}` (both in the list shape). It puts both accounts back exactly as they were, or changes nothing and answers 409 with the reason: more than 24 hours, already undone, or either account has been used or changed since the merge (new check-in, mission, post, points, edited name ...).

**Pictures and codes (10)**
- Board items: `imageUrl` of a hidden post's uploaded picture is `/api/admin/board/:id/image?v=...` and the item has `imageLocked:true`. That address answers only with the `x-admin-token` header, so load it with fetch, make a blob URL and revoke it when done. Other items have `imageLocked:false` and work in `<img>` as before. The players' address of a hidden picture answers 404 to everyone. Replies carry no pictures.
- Helpers get `memberCode` as `•••41` in lists, the detail and its history. Their search matches a member code only when the whole code is typed.

**V-PEACE list (12)**, owner only
- `GET /api/admin/directory/import` → `{last: {id, at, by, new, changed, undoneAt} | null}`. The import answer adds `importId` (null when nothing was written).
- `POST /api/admin/directory/import/undo` `{id, preview:true}` or `{id, confirm:true}` → `{removed, reverted, keptCount, kept:[{memberCode, fullName, reason}]}` (at most 100 in `kept`). `removed` = members the import had added, `reverted` = rows put back. A row changed since, or a new member who already has an account, stays and is listed. Only the newest import; 409 when it was undone already or a newer one exists. No time limit.

**Announcements (12)**, owner only
- Items add `state`: `scheduled` | `running` | `ended`.
- `PATCH /api/admin/announcements/:id` `{text?, tone?, startsAt?, endsAt?, confirm?}` → `{items, id}`. A new text on one that has already started becomes a new announcement (new `id`), so players who closed the old one see it. `endsAt` must be in the future.
- POST and PATCH: the same text as another one whose time overlaps → 409 `{error, duplicate:{id, text, startsAt, endsAt, state}}`; send again with `confirm:true` to do it anyway.

**Missions (12)**, owner only
- `DELETE /api/admin/missions/:kind/:id` `{confirm:true}` → `{ok:true}`. 409 `{error, done}` when anybody has done it (test accounts count too): hide it instead.

**Two people editing (13)**
- Stop items and mission items (lists and PATCH answers) carry `version` (whole number). Send it back unchanged in PATCH as `version`. If somebody saved a different value in one of the same fields after that version → 409 `{error, version, conflicts:[{field, label, value, by, at}]}` and nothing is saved. `field` = the key in the PATCH body, `value` = what is there now. To save anyway, send again with the new `version`. Changes to different fields by two people are both kept. Without `version` nothing is compared.

**ลานแสง switches (management)**, owner only
- `GET /api/admin/settings` → `{court:{on, line, defaultLine, changedBy, changedAt}, courtShare:{same}}`. `line` = own words for the players, "" = `defaultLine` is shown.
- `PATCH /api/admin/settings` `{court?:{on?, line?}, courtShare?:{on?, line?}}` → the same shape. `line` <= 160 characters. Default on. Audit action `settings.edit`.
- Players: `/api/state` carries `features:{court:{on, line}, courtShare:{on, line}}` (`line` = what to show when off, "" when on). With the court off, giving courts is off too. Progress, points and courts already given are kept, and a court finished on the way still counts.

**Service worker**
- `/sw.js`, production builds only. Built JS and CSS from the cache, pages from the network first with the last shell as fallback, `/api` never touched. Switch-off for all devices: build with `VITE_SW=off` and deploy; `/sw.js` then removes itself and its caches at the next opening.

### Round 5 shapes (ADMIN_SCORE_4.md, backend half). Where this differs from the text above, this wins
**ลานแสง switches (1)**
- The rule: with the courts off nobody starts a new court, and nobody loses one they finished, also when it was walked offline and arrives late. `GET/PATCH /api/admin/settings`: each switch adds `effect`, one Thai sentence saying this, to show beside the switch.
- `/api/court/clear` goes on recording; its answer and `/api/court/state` carry `features:{court:{on, line}, courtShare:{on, line}}`, the same as `/api/state`. New and open to everybody: `GET /api/features` -> the same object, one small read.
- Players learn of it without a reload: when the app comes back to the front, when a clear is answered, and when a court is opened while online. A phone without a connection learns of it when it has one again.
- `attention[]` gets `courtOff` (courts off, which also closes giving) or `shareOff` (only giving off). `count` is always 1 and means nothing: show the text without it. `section` is `board`; owners only.

**Helper codes (4)**
- Compared ignoring case, spaces, `-` and `_`; `RBK` may be left out. The owner's code must match exactly.
- A header cannot carry long dashes, Thai digits and the like, so the login form changes those first: `helperCode(typed)` from `src/lib/helperCode.ts` gives the standard form, or null when it is not a helper code. Send what was typed when `isTypable(typed)`, else `helperCode(typed)`; only when that is null show the keyboard message. Letters typed with the Thai layout on cannot be told apart safely (two keys give the dash and the slash), so they still get the message.

**น้อยกว่าปกติ (5)**: `server/low.mjs`; `lowRule` in the dashboard answer is the rule as a Thai text for the page. Show that text instead of an own one.
- Compared are the seven days before today, each up to this time of day, corrected for how many the other departments brought that day (never upwards). Days on which the others brought less than half their usual number are left out. At least three days are needed.
- A day counts as "came" from 30% of the department's best day. Normal = the median of the days it came, at least three.
- `departments[].pattern`: `daily` | `someDays` (some days without it; absent days up to yesterday after coming every day do not count) | `irregular` (a day it came is itself far below its normal) | null (cannot say yet). `usual` = the median head count of the days it came; null for `irregular` and when it is not known. For `someDays` say "ในวันที่มา ราว N คน".
- `low` = under 70% of normal and beyond the chance swing of small numbers (2.5 x the square root). Never when normal is under 15 people, the pattern is `irregular` or null, the whole event is under half its usual, or a `someDays` department has under 30% of its normal today (it is not there today).

**Announcements (7)**, helpers too
- GET, POST, PATCH and DELETE answers add `stopped:[{id, text, tone, startsAt, endsAt, createdBy, state:'stopped', stoppedBy, stoppedAt}]`, newest first, at most 30: those taken down before their end. `items` is unchanged. Deleting one that has already ended only removes it from the list. Those stopped before this round are not in it.

**Search (8)**
- `volunteers/search` (member list and the merge box): exact display name or code, then exact nickname, then the text as a whole word of the name, then names starting with it, then the rest; the chosen sort only decides within a group. The players' name search also puts the exact name or code first.

**Offline (3)**
- Opening the admin page tells the worker to keep that page's files, also over later versions. Players never download them.

## Data (db/migration-admin2.sql, matching schema.sql; a second run stops at the first ALTER and changes nothing)
volunteers.is_test, disabled_at, former_name, former_team, merged_into; daily_missions.hidden, missions.hidden; joy_posts.hidden_at, joy_replies.hidden_at; announcements; admin_login_failures (throttle); indexes for the dashboard queries.
Hidden or disabled things vanish from the player's side (missions, posts, leaderboard) but nobody loses points already earned.

db/migration-admin3.sql (also matching schema.sql): who added a check-in, slower entry and check-in guessing, dates out of the day texts, seeded sample people marked as test accounts.

db/migration-admin4.sql: undo data for the last import and for merges (24 hours), who last edited a field, settings, who stopped an announcement. Run it again if it was run before round 5: every statement can be repeated.

## Safety
- No token configured: closed, with setup instructions, except on a local dev server that sets ADMIN_OPEN=on. Open mode answers only callers on the same machine, never on Cloudflare.
- The code is read from the x-admin-token header only, never from the URL.
- Removed with the old page: GET summary, GET export.csv, POST missions, GET joy-board, DELETE joy-board/posts/:id, DELETE joy-board/replies/:id.
- Failed logins throttled per address and audited; no codes, PINs or report text in the audit.
- Every risky action confirms and is either undoable or audited with who, what and when.

## Round 6

- `attention[]` for a helper holds only what a helper can do (`feedback`, `newImages`). `noCode`, `guessable`, `courtOff`, `shareOff`, `duplicateLink`, `shortMaster`, `loginFailed` are for owners.
- `departments[].missing`: nobody yet today although its turn is certain. Only for a faultless on/off alternation over at least 6 consecutive days, with 15 or more expected and the event not quiet. Other cycles do not repeat enough in 7 days, so they get no mark.
- `lowRule` is two lines separated by a newline.
- `typedCode` / `typedNumber` (`src/lib/helperCode.ts`) read every typed code and number, on the page and on the server: Thai digits, full-width, spaces; codes also drop dashes and a leading #, numbers accept commas but not a minus.

## Round 7

- Search text goes in the body: POST `volunteers/search` {q, filter, sort, page, day}; same answer as GET `volunteers`. A `q` in the URL gets 400, so names and member codes never reach the server log.
- Time limits on the page: search 20 s, reads 30 s, saves 45 s, import, merge, undo and export 150 s. After 8 s a save says that it is still waiting. A save with no answer is never reported as failed: the page says that it does not know, and that pressing again is safe.
- The next press of that save carries `x-try-again: 1`. The server then recognises what already happened, by the same person only: check-ins added in the last 5 minutes count as `added`; the same announcement, a new unused helper of the same name (gets a new token) and the last import within 15 minutes answer the earlier result. Points were already safe (one award per person and day). The other saves set a value or answer 404/409 on a repeat.
- `stops[].codeTag` (owners): a fingerprint of the current code, not the code. POST `stops/:id/regenerate-code` takes {tag}; if the code has changed since, it answers the current code with `already: true` instead of changing it again. Answer: {dailyCode, qrToken, codeTag, already}.
- Import preview: `faulty[].sameAs` is the row of the first use of the same code; the page turns both into line numbers of the file.
- New accounts without a V-PEACE record: names and department up to 80 characters, level 40, otherwise 400. Existing accounts and the directory are not touched (longest real name 40, department 18).
- "วันนี้" keeps the last figures of each day in memory until sign-out and says what time they are from.
