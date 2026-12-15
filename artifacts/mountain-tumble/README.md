# Mountain fall evidence

Implemented on `bro-mountain-fall-ragdoll`.

## Gameplay

[27-second gameplay recording](mountain-tumble.webm): a jump from two placed stone blocks on Mountain Peak, first-person tumbling downhill, repeated impact damage, settling at the shoreline, blackout, blink/push-up recovery, and standing again.

The recording uses the existing test API to set up the tower and starting position, then dispatches normal movement/jump input. Physics, damage, rendering, and recovery run in the production build in headless Chrome. The tumble uses a sphere representing the curled body, with camera pitch and roll following its movement.

Recorded route: (320, 350) to (431.74, 341.08), three distinct damaging impacts, 100 HP initially and 84 HP at settling. Existing health regeneration remains active between impacts. Full state samples: [telemetry](gameplay-telemetry.json).

Screenshots: [tower](tower.png), [tumbling](tumbling.png), [impact and health loss](impact-health-loss.png), [blackout](blackout.png), [recovery](recovery.png), [standing](standing.png). Tumbling and impact screenshots are unmodified frames extracted from the recording at 11 and 8 seconds.

## Validation

- [Full test suite](tests.txt): 9 files, 91 tests passed. Command: `NODE_OPTIONS=--max-old-space-size=8192 npm test -- --maxWorkers=1`.
- [Targeted checks](integration-tests.txt): 9 passed, covering the two-block threshold and tower, slow frames, repeated impacts and downhill travel, force-based damage, health-based death, respawn, settling/recovery, water cushioning, frame rates and mode/location exclusions.
- [Type-check](typecheck.txt): `npm exec -- tsc --noEmit`, exit 0.
- [Production build](build.txt): `npm run build`, passed.
- `git diff --check`: passed.

The first default-memory test run lost a worker; a later run encountered an existing randomized chunk-mimic assertion. The final full run passed with one worker and a larger Node heap. The build reports the existing multiple-lockfile workspace warning.
