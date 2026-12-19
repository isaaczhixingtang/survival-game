# Gold progression and metal blocks

Implemented on `bro-gold-and-metal-blocks`.

- Each six-hit rocky-ground mining completion samples a uniform discovery probability in [5%, 7%), then independently rolls for one bonus gold item alongside existing drops. Conditional rewards: 96% gold nugget, 3.9% raw gold, 0.1% gold lump.
- Crafting-table recipes: 9 iron ingots → 1 iron block; 9 gold nuggets → 1 gold ingot; 9 gold ingots → 1 gold block. Nine colored pieces appear on the table; costs are consumed only when crafting finishes.
- Furnace recipes: 1 gold lump → 5 raw gold; 1 raw gold → 1 gold ingot. Existing 15-second input timing, ignition, coal consumption, pause/resume, batching, and collection behavior are retained.
- All six items have inventory names and drawn icons, plus 3D item visuals. Silver iron and yellow gold blocks can be placed, saved, loaded, and mined back into blocks. Their meshes also stay aligned when falling in moon/bouncy physics.

## Evidence

- [Inventory and all three recipes](items-and-recipes.png)
- [Nine-piece gold crafting animation](nine-nugget-crafting.png)
- [Gold furnace recipes](gold-furnace-recipes.png)
- [Gold lump in the furnace](gold-lump-smelting.png)
- [Placed silver/yellow blocks](placed-metal-blocks.png)
- [Recovered block drops](recovered-metal-blocks.png)
- [15.44-second interaction recording](gold-progression.webm)
- [Browser verification](browser-verification.json): no page errors; successful hotbar placement; full page reload retains both blocks and their colors; mining produces one matching drop per block. Furnace inventory goes from 3 to 8 raw gold after one lump, then from 8 to 7 raw gold and 11 to 12 ingots after smelting one raw gold.

The recording uses a seeded inventory fixture and steps the real animation/smelting update functions at accelerated speed. Crafting and smelting begin through actual UI clicks; placement and mining call the normal game actions through the existing test API. Reload verification uses browser localStorage and a full page reload. Random drops are verified through deterministic probability boundary tests, rather than waiting for rare drops during recording. Multiplayer was not separately exercised.

## Validation and reproduction

- `NODE_OPTIONS=--max-old-space-size=8192 npm test` — see [test output](tests.txt).
- `npx tsc --noEmit` — exit 0, no diagnostics; [output](type-check.txt).
- `NODE_ENV=production npm run build` — exit 0; [build output](build.txt). Next.js emits its existing multiple-lockfile workspace-root warning.
- `git diff --check` — passes.

Tests cover exclusive discovery thresholds, all conditional reward boundaries and single-item quantities, crafting-table requirements and nine-item costs, delayed consumption, two-input furnace batches with fuel exhaustion/resume, hotbar placement and consumption, material colors, save/load, mining drops, removal persistence, and moon/bouncy block alignment.

Run `NODE_ENV=development npm run dev -- --port 3120`, then `NODE_PATH=/path/to/playwright/node_modules node artifacts/gold-and-metal-blocks/capture.cjs` to regenerate browser evidence. The helper uses installed Google Chrome at `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`; `CAPTURE_URL` overrides the preview URL. Playwright is kept outside the project dependencies.
