# Service worker

`/sw.js` exists only in production builds. `vite.config.ts` makes it from `src/sw/worker.js` with the file list of that build; `src/sw/register.ts` registers it after the first page has loaded.

| Request | What happens |
|---|---|
| Built files with a hash in the name (JS, CSS) of this build | cache first |
| Pages | network first; the page kept with this build when the network fails, or gives nothing for 8 seconds |
| `/api/...`, pictures, other sites, everything that is not GET | not touched, never stored |

- Nothing about a person is stored: the page is the same for everybody, and codes and member data only come from `/api`.
- **The organiser page**: its files are kept only on devices where that page was opened (the page sends the worker a `keep-admin` message; a mark in the cache makes the next versions keep them too). Players do not download them.
- **New version**: pages come from the network, so players have it the next time they open or reload the app. The new worker waits until the old pages are closed, then removes the older caches. An old page that is still open keeps its own files until then.
- If a deploy happens while the worker installs, the page does not match the files, the install stops, and it tries again at the next opening.

## Switching it off on all devices

1. Build with `VITE_SW=off` (PowerShell: `$env:VITE_SW='off'; npm run build`) and deploy.
2. `/sw.js` is now a worker that takes over at once, deletes the app's caches and removes itself. It reaches each device the next time the app is opened with a connection.
3. Keep `VITE_SW=off` in the following deploys until all devices have been here. Do not just delete `/sw.js`: the site then answers with the web page instead, and the old worker stays.

To switch it on again, build without the variable.

## Tests

- `tests/service-worker.test.mjs`: what may be stored and what is never touched.
- 25 Dec 2026, headless Chrome, two successive builds and one with `VITE_SW=off` behind a server that behaves like Cloudflare Pages (a missing file answers with the page): the second build was there at the next opening and after a plain reload; the older cache was gone once the old page was closed (allow a few seconds for the old worker to finish); with the server stopped the app opened from the cache; with the network stuck the page came after 8 seconds; the switch left no worker and no cache. Not tested on a real phone or on Cloudflare itself.
- Same day, same setup: after one visit to `?admin=1` and with the server stopped, the organiser page opened with its own "no internet" message; the next version kept its files again; a player's cache had none of them.
