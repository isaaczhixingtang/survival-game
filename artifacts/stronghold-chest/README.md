# Stronghold third-floor loot chest

Added on branch `bro-stronghold-chest-loot`.

- Location: `(524, strongholdBaseY + 8, 934)`, on solid third-floor slab, away from ladders.
- Independent rolls: iron sword 2%; stone tool 12% (equal axe/pickaxe/shovel/sword); bricks 25% (10–12); shield 10%; iron ingots 19% (7–9); elementium ore 0.1%.
- New B/S/E square inventory icons are collectible placeholders.
- World-level generation marker and stable object ID preserve empty, partially looted and destroyed states. Older saves migrate and save immediately; guests receive host contents instead of rolling.
- Host-granted chest sessions prevent simultaneous access. Contents synchronize on every slot change, and map snapshots retain object IDs.
- Stronghold slabs support placed objects in moon/bouncy physics. Exiting with chest loot on the cursor returns it to the inventory before saving.

## Evidence

- `third-floor-chest.png`: placed chest, existing room and roof ladder.
- `loot-ui.png`: all six rewards including B/S/E icons.
- `loot-transferred.png`: B/S/E transferred to player inventory.
- `opening-and-looting.webm`: approximately 11 seconds, opening with E and transferring items using actual UI clicks.
- `browser-verification.json`: actual full-page reload preserves the transferred items and exactly one depleted chest; no page errors.
- `multiplayer-verification.json`: two isolated browser contexts verify stable IDs, guest opening, host exclusion while guest uses the chest, transfer, release, and depleted map resynchronization. PeerJS JSON packets were routed through the actual game network handlers; a live remote WebRTC connection was not tested.

The capture uses a deterministic showcase fixture from `rollStrongholdLoot(() => 0)` so all rare rewards can be seen. Normal gameplay retains the specified probabilities. Rendering is stepped for reproducible captures; the existing game geometry is intact.

## Validation

- `targeted-tests.txt`: 27 focused tests pass (89 unrelated tests skipped by filter).
- `tests.txt`: all 169 tests pass across 12 files. Includes exact loot boundaries, equal stone-tool selection buckets, quantity bounds, migration, empty/looted/destroyed persistence, two-way transfers, cursor-held exit saves, multiplayer session exclusion and state synchronization.
- `type-check.txt`: `npx tsc --noEmit` result.
- `build.txt`: successful production build. Next.js reports an existing workspace-root/multiple-lockfile warning.

Reproduce tests with `NODE_OPTIONS=--max-old-space-size=8192 npm test`, type checking with `npx tsc --noEmit`, and build with `NODE_ENV=production npm run build`.

For browser evidence, start `NODE_ENV=development npm run dev -- --port 3115`, then run `capture.cjs` or `multiplayer.cjs` with Playwright available through `NODE_PATH`. Chrome is expected at `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`. `CAPTURE_URL` overrides the local URL. The explicit development environment is needed because this task shell defaults `NODE_ENV` to production.
