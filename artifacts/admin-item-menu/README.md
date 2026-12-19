# Admin item menu verification

Implementation: E inventory → admin-only Item Menu → live search → click an item to grant it → Back to Inventory.

The catalog combines the complete item-name and icon tables, all recipe ingredients and outputs (including metal recipes), and the fishing rod/string gameplay items. This includes recipe-only stone/iron tools and leather/turtle/iron armor that were missing from the name table. Drop handlers, animal loot, stronghold loot, furnace inputs/outputs, starting inventory and both placeable-item lists were audited against it. Ore meshes use the game's existing raw-ore inventory items. Mobs and terrain decorations are not inventory items.

Grants use the existing `addFoodToInventory` function: matching stacks first, then empty hotbar/inventory slots, maximum 64 per stack, and full durability for tools. A click adds only what fits. No remainder is dropped and existing slots are not overwritten. Cursor-held items return through the existing inventory behavior before opening the catalog. The existing admin challenge and session-reset calls govern access. Session reset also dismisses the inventory overlay so it cannot cover the lobby after leaving the world.

Validation:
- `npm test -- --reporter=dot`: 13 files, 210 tests passed (including three new catalog integration tests).
- `npx tsc --noEmit`: passed with no diagnostics.
- `npm run build`: passed. Next.js reported the existing multiple-lockfile workspace-root warning.
- `browser-check.cjs`: isolated Playwright checks against the production build. See browser-results.json and browser-output.txt for the result.

The initial development server inherited a nonstandard NODE_ENV and returned a CSS loader error. Browser verification uses `NODE_ENV=production npm exec next start -- --hostname 127.0.0.1 --port 3101` against the successful build.

Screenshots: admin inventory, unfiltered scrollable catalog, mixed-case search results, granted inventory, empty search, full-inventory feedback, and a narrow viewport. The recording shows opening E inventory, entering Item Menu, searching, taking an iron block stack, and returning to the inventory.

## Proof files

- [Admin inventory button](01-admin-inventory.png)
- [Full catalog](02-full-catalog.png)
- [Search results](03-search-results.png)
- [Granted stack in inventory](04-granted-inventory.png)
- [Empty results](05-empty-results.png)
- [Inventory full](06-inventory-full.png)
- [Narrow viewport](07-mobile-catalog.png)
- [Bottom of catalog](08-catalog-bottom.png)
- [Interaction recording](admin-item-menu-demo.webm)
- [Automated tests](tests.txt), [type check](typecheck.txt), [production build](build.txt)
- [Browser results](browser-results.json)

The exported recording was visually checked at inventory, search, grant feedback, and returned-inventory frames, then trimmed to 19.8 seconds. Raw capture intermediates were removed.
