# Mountain base correction

Blackout previously began after 1.1 seconds of slow contact anywhere, including a shelf halfway up Mountain Peak. The tumble now stays active until it reaches the low shore (at least 165 blocks from the peak, ground height at most 3), then settles. Slow contact above the base keeps the body rolling toward a downhill route. The normal landing handler also routes eligible mountain falls into tumbling, preventing immediate blackout on the first landing. Impacts jolt camera rotation, and the first-person arms flop during the descent.

## Gameplay evidence

[Updated recording](mountain-tumble.webm) shows a jump from two stone blocks on a deliberately broad shelf halfway up the mountain, crossing the shelf, repeated bumps and rolling downhill, and blackout/recovery only at the shore. The recording uses the existing debug API for setup and normal movement/jump input for the jump. It runs against the production build in headless Chrome.

The player starts at (300, 350), roughly 56 blocks above sea level; takes five distinct damaging impacts; and reaches the shore at (431.12, 346.61), 181.16 blocks from the peak. Health at blackout and after recovery is 65 HP. Existing regeneration remains active between impacts. All recorded recovery samples are on low ground at the base; none are on the mountain slope. [Telemetry](gameplay-telemetry.json).

Screenshots: [tower on shelf](tower.png), [crossing the shelf](rolling-across-shelf.png), [tumbling downhill](tumbling.png), [impact damage](impact-health-loss.png), [blackout](blackout.png), [recovery](recovery.png), [standing at shore](standing.png). The tumbling screenshot is an unmodified frame from 24 seconds into the recording.

## Checks

- [Actual pre-push hook](tests.txt): 97 tests passed, with Alpha Bro Node 26 and a 2 GB heap.
- New coverage: a stationary body on a mid-mountain ledge keeps rolling; successive terraces cannot trigger early recovery; the summit and all four sides reach low ground before recovery; mountain landings bypass the former immediate blackout; first-person arms flop and restore after respawn.
- [Production build](build.txt): passed.
- [Type-check](typecheck.txt): passed.
- `git diff --check`: passed.
