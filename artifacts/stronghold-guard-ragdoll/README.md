# Stronghold guard death ragdolls

Implemented on `bro-stronghold-guard-ragdoll` from `main`.

Guards now collapse under gravity using a constrained torso, neck, shoulders, elbows, hips and knees. The existing limb meshes split into upper/lower sections at death. Joint limits keep the head and legs out of the torso. Oriented geometry contact, impact damping and friction settle the body on terrain or a stronghold slab. Player contact can push the body again after settling.

The equipped pike or sword and shield leave the hands and simulate separately beside the body. A stowed, invisible weapon stays invisible. Equipment remains within the corpse's scene hierarchy for synchronized removal; it has independent world-space motion. Body and equipment retain the existing 30-second lifetime and final-second fade.

Stronghold floor support includes levels 1–3, the roof, and their alternating ladder openings. Floor selection uses the body part or equipment height, so it does not select an overhead ceiling. Equipment release resolves the living pike's below-floor overlap without injecting launch energy.

The host simulates both players' corpse contact and transmits the full nested pose, including equipment visibility and split limbs. Clients build the same hierarchy once and apply the host pose, including when joining after a death.

## Before and after

These captures use the real game renderer, stronghold geometry, guard model, lethal damage handler and remains updates. The before captures were made from the unchanged `main` implementation. Walls, ceilings above the selected level, unrelated scenery and HUD are hidden for visibility. Camera position and simulation timings match in the main before/after images.

| State | Before | After |
| --- | --- | --- |
| Ground-floor collapse, 0.43 s | [Rigid topple](before-ground-floor-collapse.png) | [Jointed collapse and equipment release](after-ground-floor-collapse.png) |
| Ground-floor settled, 4 s | [Equipment stays attached](before-ground-floor-settled.png) | [Separate equipment and body](after-ground-floor-settled.png) |
| Upper-floor collapse, 0.43 s | [Old collapse](before-upper-floor-collapse.png) | [Jointed collapse](after-upper-floor-collapse.png) |
| Upper-floor settled, 4 s | [Body falls below the slab](before-upper-floor-settled.png) | [Body and equipment remain upstairs](after-upper-floor-settled.png) |

Close views: [ground-floor body](after-ground-floor-body-detail.png), [upper-floor body](after-upper-floor-body-detail.png).

Cleanup: [ground floor](after-ground-floor-cleanup.png), [upper floor](after-upper-floor-cleanup.png).

Recordings: [before](before-death-and-settling.webm), [after](after-death-and-settling.webm). These are scripted in-engine gameplay captures, not manual WASD sessions: each uses an actual lethal hit, advances the real simulation in 1/30-second steps, and renders the result. Cleanup advances the simulation clock to the 30-second boundary without waiting 30 wall-clock seconds.

Browser telemetry: [before](before-telemetry.json), [after](after-telemetry.json). Both captures reported zero page errors. After telemetry confirms detached equipment and body removal on both floors.

## Validation

- [Full regression suite](tests.txt): `npm test`.
- [Guard integration checks](guard-tests.txt): lethal hits on levels 1–3; spear and sword selection; geometry above the floor and near contact; constrained joint lengths; stable poses from seconds 5–6; floor separation for contact; 30-second cleanup; guest-player contact and exact nested client pose replication/removal.
- [Physics and floor checks](physics-tests.txt): repeated pushes from opposite sides, shared remains regressions, all slab levels, ladder openings and slab edges.
- [Type check](typecheck.txt): `npx tsc --noEmit` (no diagnostics on success).
- [Production build](build.txt): `NODE_ENV=production npm run build`.
- `git diff --check` passed.

Multiplayer replication was exercised through the game's real host packet and client message handlers in regression tests. A live two-browser WebRTC session was not run.

## Reproduce captures

Start `NODE_ENV=development npm run dev -- --port 3110`. Make Playwright available via `NODE_PATH` and run `node artifacts/stronghold-guard-ragdoll/capture.cjs`. The script uses the installed Google Chrome executable. `CAPTURE_MODE=before` changes output names; baseline capture requires the baseline source. The script overwrites the selected mode's screenshots, telemetry and recording.
