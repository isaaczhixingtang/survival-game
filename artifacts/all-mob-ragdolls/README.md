# All remaining mob ragdolls

Implemented in the `bro-all-mob-ragdolls` worktree.

Creepers (including self-explosions), stronghold guards, house mimics, bees, cactus snakes, chunk mimics and crystal leviathans now leave pushable remains. Crawling trees retain their sleep/reset behavior. Quantum cubes are excluded. Existing animal, villager, mushroom mimic, zombie and skeleton behavior and loot paths are preserved.

Each added body responds to repeated contact, falls and settles against terrain, fades during its last second, and is removed from both the scene and its entity list after 30 simulation seconds. Leviathans finish their existing falling/crash sequence before starting that lifetime. Large bodies preserve their original scale and can be pushed at their outer bounds. Cactus snakes preserve their visible head and neck pieces as one corpse; zero-length hidden neck pieces are kept numerically valid when reparented.

## Visual evidence

- [Creeper](creeper-settled.png)
- [Stronghold guard](stronghold_guard-settled.png)
- [House mimic](house_mimic-settled.png)
- [Bee](bee-settled.png)
- [Cactus snake](cactus_snake-settled.png)
- [Chunk mimic](chunk_mimic-settled.png)
- [Crystal leviathan](crystal_leviathan-settled.png)
- [34-second death and repeated pushing recording](death-and-pushing.webm)
- [Gameplay telemetry](gameplay-telemetry.json), [capture output](capture-output.txt)

The captures use actual game meshes, renderer, terrain, lethal-damage handlers and update functions in Chromium. The test API isolates each mob and scripts player contact from opposite sides; these are not manual WASD recordings. The blue figure marks the player's feet. Background objects and the normal HUD are hidden for clarity, and the render camera follows the body independently. Cleanup clocks are advanced to the 30-second boundary rather than waiting 30 wall-clock seconds per mob. All seven captures reported no page errors, displacement in both directions, and successful removal.

## Validation

- `npm test -- --reporter=verbose`: **138 passed, 10 files passed** — [output](tests.txt).
- `npx tsc --noEmit`: **exit 0** — [output](typecheck.txt).
- `NODE_ENV=production npm run build`: **passed** — [output](build.txt). Next.js emits the existing multiple-lockfile workspace-root warning.
- Two independent Chromium contexts: **7 matching initial poses, 14 successful guest-contact pushes, 7 client cleanups, no page errors** — [output](multiplayer-output.txt), [telemetry](multiplayer-telemetry.json).

Tests cover hostile lethal hits and gunpowder drops, self-exploding creepers, retained existing animal loot, original crawling tree reset behavior, the leviathan falling/crash/dead transitions, model scale, repeated pushing, slope support, floor separation, fading, scene/entity cleanup, finite transforms for retracted cactus snakes, guest damage requests, and serialized host/client poses and removal.

Multiplayer evidence uses real game JSON serializers and message receivers across separate browser worlds with an in-process packet relay. PeerJS signalling, live WebRTC connectivity, network loss and latency were not exercised. Contact uses scripted opponent feet positions on the host. Corpses are simulated by the host; clients receive their transforms. Special-mob removal IDs remain as small world-scoped tombstones for late receivers; corpse meshes and entity records are removed. Existing living cactus spawn locations are independently randomized per peer; death snapshots place their remains at the host's authoritative location.

## Reproduce

Start the preview with `NODE_ENV=development npm run dev -- --port 3106`. Make Playwright available through `NODE_PATH`, then run:

```sh
NODE_PATH=/path/to/playwright/node_modules node artifacts/all-mob-ragdolls/capture.cjs
NODE_PATH=/path/to/playwright/node_modules node artifacts/all-mob-ragdolls/multiplayer.cjs
```

Both scripts default to local Chrome on macOS and `http://localhost:3106`. Override `RAGDOLL_BROWSER_EXECUTABLE` and `RAGDOLL_BASE_URL` as needed. They overwrite their respective evidence files. Run the production build before the standalone type check; the build regenerates `.next/types`.
