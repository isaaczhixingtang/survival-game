# Gameplay performance

Baseline build from `main` at `4f9c29e`. The candidate uses a 600-unit camera far plane, where the existing world fog obscures scenery, and divides the starter terrain into sixteen render tiles. The tiles share the original terrain data and normals, including after mining or loading a legacy terrain edit. Each fence post and rail now draws once per material while preserving its finish, shadows, connections and collision.

## Results

| Route | Median frame time | 95th percentile | Frames over 50 ms |
| --- | ---: | ---: | ---: |
| Ordinary solo | 33.3 → 33.3 ms | 33.4 → 33.4 ms | 0 → 0 |
| Chunk crossings | 33.3 → 33.3 ms | 33.4 → 33.4 ms | 0 → 0 |
| Capital Stronghold | 33.4 → 33.3 ms | 66.7 → 49.9 ms | 135 → 7 |

Rendering accounted for 92% of active main-thread CPU samples during the baseline Capital walk. The median number of main-pass draw calls fell from 9,949 to 1,188, and median CPU time inside the renderer fell from 40.4 to 11.9 ms. The scene and shadow passes were both drawing the horse-pen fence boards face by face, and the scene pass also submitted distant scenery already obscured by fog.

The longest baseline animation callback within 100 ms of a chunk boundary was 20.4 ms. Both builds completed all six measured crossings with zero frames over 50 ms. Median main-pass triangle submission fell from 257,276 to 133,988 in ordinary solo and from 216,112 to 100,912 during the crossings.

The recorded measurements include pooled results, per-run data and route endpoints. [Measurements](measurements.json)

The archived traces show the second Capital run on each build. [Baseline trace](capital-before.trace.json.gz) · [Fixed trace](capital-after.trace.json.gz)

Verification logs cover the full test suite and production build. [Tests](tests.txt) · [Build](build.txt)

## Reproduce the measurement

Build and serve each revision with `npm ci`, `npm run build` and `npm exec -- next start --hostname 127.0.0.1 --port 3186`. Use a separate port or stop the first server when testing the second revision. Keep the profiler from this branch for both builds.

```sh
PROFILE_DEPS="$(mktemp -d)"
npm install --prefix "$PROFILE_DEPS" playwright@1.66.1
NODE_PATH="$PROFILE_DEPS/node_modules" SCENARIOS=solo,crossings,capital DIAGNOSTICS=1 \
  node artifacts/game-lag/profile.cjs http://127.0.0.1:3186 /tmp/survival-lag-baseline-results
NODE_PATH="$PROFILE_DEPS/node_modules" SCENARIOS=solo,crossings,capital DIAGNOSTICS=1 \
  node artifacts/game-lag/profile.cjs http://127.0.0.1:3188 /tmp/survival-lag-fixed-results
```

Set `CHROME` if Chrome is installed elsewhere. The runs used Chrome 159.0.8154.112 in headless mode on an Apple M2 MacBook Air with 8 GB RAM, macOS 26.5, and the hardware ANGLE Metal renderer. Both builds used a 1280×800 viewport at DPR 1, clear daytime in solo survival, first-person view, and default shadows. The profiler seeds randomness and starts a fresh world for each repetition.

| Route | Input |
| --- | --- |
| Ordinary solo | Start at the usual plains spawn, facing north, and hold W. |
| Chunk crossings | Start at (593, 610), face northeast, and hold W across chunks (1, 2), (2, 2), and (2, 1). |
| Capital Stronghold | Use `/tp capital` to reach the entrance, hold W through the gate, then turn right during the walk into the courtyard. |

Each route warms up for 2.2 seconds before recording approximately 7.2 seconds of continuous movement. The Capital measurement starts after the teleport has loaded the entrance. It uses 1,000 starting health so guard encounters do not end the timed walk. Three runs per build are pooled. Frame time is the interval between consecutive browser animation frame callbacks, and a long frame is an interval greater than 50 ms. The profiler also writes Chrome timeline traces and V8 CPU profiles for each run.
