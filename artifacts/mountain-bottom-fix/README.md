# Mountain bottom recovery fix

A two-block mountain drop starts first-person tumbling. Contact on flat shelves now retains outward rolling momentum; recovery is allowed only after settling in the low shoreline band (radius at least 165, terrain no higher than 3). Existing impact damage and health-based death remain active.

## Recorded gameplay

[Gameplay recording](mountain-tumble.webm) uses a production build in headless Chrome, with a placed shelf and two-block tower near the upper slope. The test API sets up the world; keyboard input starts the jump. The player rolls across the shelf and down to the shoreline, takes five damaging impacts, then blacks out and completes recovery with 67 HP. Recovery starts at radius 181.12, after 11.4 seconds of tumbling. State samples are in [telemetry](gameplay-telemetry.json).

Screenshots: [shelf](rolling-across-shelf.png), [tumble](tumbling.png), [impacts](impact-health-loss.png), [blackout](blackout.png), [recovery](recovery.png), [standing](standing.png). The earliest tumble screenshots coincide with impact feedback; the recording shows the continued descent.

## Validation

- [Tests](tests.txt): full Vitest suite, single worker.
- [Type-check](typecheck.txt): passed after build. An initial concurrent check raced Next.js regenerating its types; the sequential rerun passed.
- [Production build](build.txt): passed; existing multiple-lockfile warning.
- Regression coverage includes flat ledges, two-block trigger, repeated impact damage, health-based death, recovery, mode exclusions, and seven routes including both sides of the summit.
