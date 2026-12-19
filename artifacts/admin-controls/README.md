# Session admin controls

Implemented on `bro-admin-controls`. The exact `IsaacT` display name can complete the agreed private `/admin1` challenge with cheats disabled in either game mode. Wrong answers reset the challenge. Challenge answers are never echoed or sent, including stray retries outside a challenge. Access and pending answers reset when leaving/reloading a world; no admin fields are serialized. Existing name-only mob immunity has been replaced by the explicit unlock.

Admin controls: fresh double-tap Space within 300 ms toggles flight; Space rises, either Shift descends, WASD moves, and releasing controls hovers. The current mode remains unchanged. Every combat mob family receives lethal melee/arrow damage, including armored guards and sleeping/settling mimics. PvP attack damage stays at its ordinary value. Admin health stays full through the main damage function and direct poison, fire, trash, fatal-fall and remote-death paths.

## Evidence

- `01-fruit-challenge.png`, `02-password-challenge.png`: private challenge prompts.
- `03-admin-unlocked.png`: confirmation and admin status.
- `04-admin-flight.png`: flight enabled above the terrain.
- `05-one-hit-and-immunity.png`: staged zombie killed by one normal click, health remains full.
- `admin-demo.webm`: 63-second browser recording of the challenge and powers.
- `browser-results.json`, `browser-output.txt`: observed browser results.
- `multiplayer-results.json`, `multiplayer-output.txt`: real local WebRTC data channel between two isolated Chromium pages. Guest IsaacT unlocks privately with cheats disabled and kills the host's armored guard in one hit; host stays non-admin; a remote hit leaves guest health at 100. PeerJS signaling/broker discovery and cross-device connectivity were bypassed for this deterministic transport check.
- `tests.txt`: 190 tests passed across 12 files; full Vitest run, including case-sensitive rejection, wrong-answer reset, privacy, ordinary chat, non-admin damage, all mob families, lethal arrows, immunity, flight, session reset, saved-state inspection, and guest-to-host packet processing.
- `typecheck.txt`: `npx tsc --noEmit` passed; TypeScript check (successful command produces no diagnostics).
- `build.txt`: production build passed.

## Reproduce

From the worktree root:

```sh
npm install --include=dev
npm test -- --reporter=dot
npx tsc --noEmit
NODE_ENV=production npm run build
NODE_ENV=development npm run dev -- --hostname 127.0.0.1 --port 3117
```

The browser helpers use Playwright installed outside the project to avoid adding a runtime dependency. Set `NODE_PATH` to that installation's `node_modules`, and optionally set `CHROMIUM_PATH` to an existing Chromium executable and `GAME_URL` to the running app URL. Run `node artifacts/admin-controls/demo.cjs` or `node artifacts/admin-controls/multiplayer.cjs` from the worktree root.

The demo uses the actual chat UI and attack input. It stages one 800-HP zombie through the existing game test API, injects deterministic damage to exercise immunity, and dispatches the pair of Space events together so software-rendering delays cannot push the double tap outside the 300 ms window. The flight, movement and health code is the game implementation. The multiplayer helper exercises the existing packet sender/receiver through a real WebRTC channel while bypassing PeerJS signaling.
