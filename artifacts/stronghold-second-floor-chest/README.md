# Stronghold second-floor chest

Implemented on `bro-stronghold-second-floor-chest`.

- Second floor: `(524, strongholdBaseY + 4, 934)` on solid slab, clear of ladder openings.
- Third floor remains at `(524, strongholdBaseY + 8, 934)`.
- Both new chests independently retain the original rolls and quantities: iron sword 2%, stone tool 12%, bricks 25% (10–12), shield 10%, iron ingots 19% (7–9), elementium ore 0.1%.
- After all rarity rolls finish, additional separate brick stacks (10–12 each) fill shortages until five slots are occupied. Successful rare rolls are never repeated or replaced; all six rewards can still appear.
- Each floor has its own persisted generation marker and stable object ID. Loading old saves adds the second-floor chest and immediately saves the migration. Existing third-floor contents stay intact, including empty or removed chests. Looted or removed chests do not refill or respawn on reload.
- Both markers are included in multiplayer map snapshots; guests use the host's contents and existing chest session synchronization.

## Verification

- `tests.txt`: all 184 tests pass across 12 files. Covers exact rarity boundaries, tool pool, quantity ranges, filler stacks, independent generation, legacy saves with/without generation metadata, preserved partial/empty/removed third-floor state, transfers, partial/empty/removed state across reload, and multiplayer synchronization for each floor.
- `targeted-tests.txt`: initial focused run, 130 passing tests (before the final extra migration case).
- `type-check.txt`: `npx tsc --noEmit` passed.
- `build.txt`: production build passed. Existing Next.js multiple-lockfile/workspace-root warning remains.
- `browser-verification.json`: naturally generated loot, five occupied slots in each chest, both reachable through E-key aiming, actual UI transfer from the second-floor chest, full browser reload preserving inventory and exactly two chests; no page errors.
- `multiplayer-verification.json`: two isolated browser contexts exercise guest opening, host exclusion, guest transfer, release, and depleted map resynchronization for the second-floor chest. PeerJS JSON packets are routed through actual network handlers. Live remote WebRTC was not tested. This test uses a single-item fixture to verify transfer and depletion.

## Screenshots and recording

- `floor-2-location.png`, `floor-3-location.png`: accessible chest locations.
- `floor-2-inventory.png`, `floor-3-inventory.png`: naturally generated inventories with five occupied slots each.
- `second-floor-loot-transferred.png`: a brick stack moved into the player's inventory.
- `opening-and-looting.webm`: 24.48-second recording showing both floors, opening with E and looting the added chest with actual inventory clicks. Rendering is stepped and the camera is positioned through the existing test API for reproducible captures; loot is not modified. Lighting is increased for visibility.
- `video-check.txt`: video metadata and successful extraction of a frame for visual inspection. Screenshots and extracted video frame were inspected.

## Reproduce

```sh
NODE_OPTIONS=--max-old-space-size=8192 npm test
npx tsc --noEmit
NODE_ENV=production npm run build
NODE_ENV=development npm run dev -- --port 3116
# In another terminal, with Playwright installed outside this repository:
NODE_PATH=/tmp/ragdoll-browser/node_modules node artifacts/stronghold-second-floor-chest/capture.cjs
NODE_PATH=/tmp/ragdoll-browser/node_modules node artifacts/stronghold-second-floor-chest/multiplayer.cjs
```

Chrome is expected at `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`. Set `CAPTURE_URL` to override `http://localhost:3116`.
