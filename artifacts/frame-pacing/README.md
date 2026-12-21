# Gameplay frame pacing

Baseline is the production build of `main` at `bd633a7`, including the Capital's fourth floor and roof. The candidate skips lighting work for Capital torches whose range cannot reach the view and uses a compact shader loop for scenes with many unshadowed point lights. Off-screen tree groups are culled against the camera and sun's shadow frusta, with burning tiles kept in the render traversal to keep their point lights registered. Plains flowers, hay strands, and ladder parts share draw calls using their existing geometry and materials.

## Results

| Route | Median frame time | 95th percentile | 99th percentile | Frames over 25 ms | Frames over 50 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ordinary solo | 16.7 → 16.7 ms | 16.7 → 16.7 ms | 16.8 → 16.8 ms | 0 → 0 | 0 → 0 |
| Chunk crossings | 16.7 → 16.7 ms | 16.8 → 16.8 ms | 16.8 → 16.8 ms | 0 → 0 | 0 → 0 |
| Capital gate | 16.8 → 16.7 ms | 33.4 → 33.4 ms | 50.0 → 33.4 ms | 416 → 165 | 3 → 0 |
| Capital upper floors | 16.7 → 16.7 ms | 33.4 → 33.4 ms | 33.4 → 33.4 ms | 1,429 → 615 | 2 → 0 |

The gate recorded 129, 152 and 135 frames over 25 ms on the baseline, versus 11, 26 and 128 on the candidate. The upper route recorded 470, 489 and 470, versus 21, 259 and 335. The improvement varied between runs. Both Capital routes still produced some 33 ms frames.

An exploratory upper-floor CPU profile spent about 87% of active JavaScript sampling time inside Three.js rendering, with scene traversal, world-matrix updates, and shadow rendering prominent. In the matched runs, median time inside the renderer at the gate fell from 18.4 to 10.9 ms. Upper-route renderer CPU p95 fell from 21.0 to 11.2 ms. Each run crossed both chunk boundaries and finished the upper route at the same fourth-floor elevation.

Fixed-camera captures also compared the plains, Capital gate, horse pen, bed room, third floor and fourth floor. This check seeded Three.js object IDs independently so renderer allocation changes could not shift the scenery. At most 17 of 1,024,000 pixels differed in any capture. [Visual comparison](visual-comparison.json)

[Pooled and per-run measurements](measurements.json) · [Raw frame timings, renderer calls, and route poses](frame-times.json.gz)

[Test output](tests.txt) · [TypeScript output](typecheck.txt) · [Production build output](build.txt)

## Reproduce

Build each revision with `npm run build` and serve it with `npm exec -- next start --hostname 127.0.0.1 --port <port>`. Use [the same profiler](../game-lag/profile.cjs) for both builds.

```sh
PROFILE_DEPS="$(mktemp -d)"
npm install --prefix "$PROFILE_DEPS" playwright@1.66.1
NODE_PATH="$PROFILE_DEPS/node_modules" \
  VIEWPORT_WIDTH=1440 VIEWPORT_HEIGHT=900 DEVICE_SCALE_FACTOR=2 \
  node artifacts/game-lag/profile.cjs http://127.0.0.1:3186 /tmp/frame-pacing-before
NODE_PATH="$PROFILE_DEPS/node_modules" \
  VIEWPORT_WIDTH=1440 VIEWPORT_HEIGHT=900 DEVICE_SCALE_FACTOR=2 \
  node artifacts/game-lag/profile.cjs http://127.0.0.1:3188 /tmp/frame-pacing-after
```

The runs used hardware-accelerated headless Chrome 159.0.8154.112 (ANGLE Metal) on an 8 GB Apple M2 MacBook Air running macOS 26.5. The viewport was 1440 × 900 at DPR 2, with the game's 1.25 render pixel ratio cap. Each build ran three repetitions with the same random seed, clear daytime, first-person survival and default shadows. The four routes used one fresh solo world per repetition, with a 2.2-second warm-up per route. Capital warm-up paused gameplay at the same starting pose in both builds and resumed it when the walk began.

| Route | Input |
| --- | --- |
| Ordinary solo | Walk north from the plains spawn for 7.2 seconds. |
| Chunk crossings | Walk northeast from (593, 610) for 7.2 seconds through chunks (1, 2), (2, 2) and (2, 1). |
| Capital gate | Teleport to the Capital, walk through the gate and turn into the courtyard over 7.2 seconds. |
| Capital upper floors | Walk up the west tower stairs, step onto the second-, third- and fourth-floor landings, then cross the fourth floor. The route takes about 26 seconds and checks each landing height. |

The two Capital routes start with extra health so guards and knockback can run during the walk. Frame time is the interval between browser animation callbacks. At 60 Hz, an interval above 25 ms misses the normal cadence. The profiler records raw intervals, renderer CPU timings and route progress. Set `DIAGNOSTICS=1` for separate Chrome traces and V8 CPU profiles.
