# Pushable mob ragdolls

Implemented on `bro-pushable-mob-ragdolls`.

- Pigs, cows, sheep, chickens, turtles, horses, villagers and mushroom mimics collapse into pushable bodies.
- Zombie bodies retain their articulated death pose and gain contact motion and secondary limb flopping.
- Skeletons retain their seeded collapse/scatter; each of the six pieces has independent velocity, rotation and terrain contact.
- Player contact can repeatedly push remains from either side. Gravity, terrain support, slope sliding, damping and angular motion settle the remains.
- Covered remains persist for 30 simulation seconds, shrinking during the final second before scene/entity cleanup.
- Animal loot paths and living AI remain in place. Crawling trees keep their existing sleep/reset behavior; mushroom mimics now die at zero health.
- Host zombie/skeleton/mushroom transforms synchronize to clients. Contact considers both connected player positions.

## Visual evidence

The captures use real game models, terrain, renderer and update functions in Chromium. Background objects and HUD are hidden for clarity. Player contact positions are scripted through the existing test API; these are not manual WASD recordings. The blue villager in the recording marks the player's feet/contact position, while the render camera provides an overhead view.

- [Upright states](all-upright.png)
- [Collapsing states](all-collapsing.png)
- [All settled remains](all-settled.png)
- Individual settled states: [pig](pig-settled.png), [cow](cow-settled.png), [sheep](sheep-settled.png), [chicken](chicken-settled.png), [turtle](turtle-settled.png), [horse](horse-settled.png), [villager](villager-settled.png), [mushroom mimic](mimic_mushroom-settled.png), [zombie](zombie-settled.png), [skeleton](skeleton-settled.png).
- [Pushing recording](pushing.webm): repeated pig contact from opposite sides, followed by separate contacts with two skeleton bones.
- [Pushing screenshot](pushing-demonstration.png)
- [Cleanup screenshot](cleanup-30-seconds.png), [cleanup results](cleanup.json): every covered model is removed at the 30-second boundary. The test advances entity simulation clocks to check this boundary without waiting 30 wall-clock seconds.
- [Browser telemetry](gameplay-telemetry.json): sampled body/bone positions, death timers and browser errors (none).

## Validation

- `npm test`: see [full test output](tests.txt). Includes actual lethal animal hits and original loot, repeat contact for all body types, independent skeleton motion, transformed geometry support on slopes, floor separation, fading and game-level cleanup.
- `npx tsc --noEmit`: see [type check output](typecheck.txt).
- `npm run build`: see [production build output](build.txt).

The browser capture does not exercise a live two-player session. Network transform handling is implemented but multiplayer interaction was not manually verified.

## Reproduce captures

Start the game with `NODE_ENV=development npm run dev -- --port 3105`. Install Playwright in a temporary location and make it available through `NODE_PATH`, then run `node artifacts/pushable-mob-ragdolls/capture.cjs`. Optionally set `RAGDOLL_BROWSER_EXECUTABLE` to an installed Chromium executable and `RAGDOLL_BASE_URL` to a different preview URL. The script overwrites this directory's screenshots, recording and telemetry.
