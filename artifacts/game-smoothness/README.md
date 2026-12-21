# Frame pacing follow-up

The baseline is the previous lag fix at `d5ca524`. The candidate keeps the same lights and shadow settings. The point-light shader rejects fragments outside a light's cutoff before doing lighting work. Capital torch lights are also excluded when their entire area is beyond the camera's reach. Grass and the cherry biome's decorative flowers share spatially batched draw calls.

## Results

| Route | Median frame time | 95th percentile | Frames over 25 ms | Frames over 50 ms |
| --- | ---: | ---: | ---: | ---: |
| Ordinary solo | 16.7 → 16.7 ms | 16.8 → 16.7 ms | 1 → 0 | 1 → 0 |
| Chunk crossings | 16.7 → 16.7 ms | 16.7 → 16.8 ms | 0 → 0 | 0 → 0 |
| Capital Stronghold | 66.7 → 16.7 ms | 83.3 → 16.7 ms | 329 → 0 | 280 → 0 |

A stationary camera sweep at the Capital gate reached a 16.8 ms 95th percentile with point lights temporarily disabled, compared with 50.0 ms under stock lighting. Disabling shadows alone reached 33.4 ms. On the walking route, 95th-percentile main-thread time inside the renderer fell from 74.5 to 12.7 ms. The ordinary solo route submitted 1,482 median draw calls, down from 1,717.

The courtyard and third-floor lighting checks rendered the static Stronghold with all 28 torch lights active on both builds. At 960 × 600, the largest before-and-after color-channel difference was one 8-bit level in each view. Temporarily disabling the candidate's torch lights changed 70,001 courtyard pixels and 190,472 third-floor pixels by more than eight levels.

Pooled and per-run results are recorded together. The archived Chrome traces contain the second Capital walk from each build. [Measurements](measurements.json) · [Before trace](capital-before.trace.json.gz) · [After trace](capital-after.trace.json.gz)

Build and test output are recorded separately. [Build](build.txt) · [Tests](tests.txt)

## Reproduce

Use the same [profiler](../game-lag/profile.cjs) for both production builds. The tests ran in hardware-accelerated headless Chrome 159 on an Apple M2 MacBook Air. The viewport was 1440 × 900 CSS pixels at DPR 2. Both builds used the game's existing 1.25 render pixel ratio cap, default shadows, and clear daytime. Each build ran the same 7.2-second solo, chunk-crossing and Capital walks three times. The Capital walk used extra health to keep the active guards from ending the run.

Serve each revision locally with `npm run build` and `npm exec -- next start --hostname 127.0.0.1 --port <port>`. Use one hardware-accelerated Chrome session at a time to measure the routes.

```sh
PROFILE_DEPS="$(mktemp -d)"
npm install --prefix "$PROFILE_DEPS" playwright@1.66.1
NODE_PATH="$PROFILE_DEPS/node_modules" SCENARIOS=solo,crossings,capital DIAGNOSTICS=1 \
  VIEWPORT_WIDTH=1440 VIEWPORT_HEIGHT=900 DEVICE_SCALE_FACTOR=2 \
  node artifacts/game-lag/profile.cjs http://127.0.0.1:3191 /tmp/survival-smooth-before
NODE_PATH="$PROFILE_DEPS/node_modules" SCENARIOS=solo,crossings,capital DIAGNOSTICS=1 \
  VIEWPORT_WIDTH=1440 VIEWPORT_HEIGHT=900 DEVICE_SCALE_FACTOR=2 \
  node artifacts/game-lag/profile.cjs http://127.0.0.1:3192 /tmp/survival-smooth-after
```

Frame time is the interval between animation frame callbacks in Chrome. An interval above 25 ms misses the 60 Hz cadence on this test machine. An interval above 50 ms is counted separately. The profiler writes raw timing, timeline traces and CPU profiles into each result directory.
