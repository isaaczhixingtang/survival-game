# Capital Stronghold island

Implemented at **(-3480, 3930)**. Stronghold 1 stays at (520, 930):
`sqrt((-3480 - 520)^2 + (3930 - 930)^2) = 5000` horizontal blocks.
With cheats enabled, `/tp capital` or `/tp capitalstronghold` visits the entrance.

The first level follows the supplied drawing: a rectangular courtyard, two round walk-in front towers, a central five-block-wide front opening, a rear room with a three-block-wide partition doorway, rear-left bench and furnace, two rear chests, six beds in two groups of three, three gold blocks and seven iron blocks on the left, and two entrance guards. All walls end at Y=8 above the level floor at Y=3, a five-block height. All three ladders run only from Y=3 to Y=8. No upper floors or roof were added.

The central site is flat. Deterministic pine-tree positions surround the clearing, using existing harvesting and persistence. A seabed zone extends to radius 850 and blends back into procedural terrain by radius 1100. Existing named island terrain lies outside this override. The westward placement avoids the existing Quantum Lands rule at x > 1400.

Distant overworld chunk meshes now use their actual chunk translations; sunlight and moonlight targets follow the player. Meshes and castle wall collision share the same blueprint. Generated furniture uses existing placement, crafting, smelting, bed, chest, mining, save, and network paths. A saved host generation flag prevents removed furniture or stockpile blocks from respawning; existing saves migrate once. Generating/loading capital beds does not overwrite the chosen respawn point. Chopped-tree coordinates restore harvested trees correctly.

## Visual evidence

- [Island and surrounding ocean](island-isolation.png)
- [Complete overhead layout](overhead.png)
- [Entrance, guards and towers](entrance-and-towers.png)
- [Rear room](furnished-rear-room.png)
- [Inside entrance](inside-entrance.png)
- [Tower interior](tower-interior.png)
- [Chest interaction](chest-interaction.png)
- [Furnace interaction](furnace-interaction.png)
- [Crafting interaction](crafting-interaction.png)
- [Short walkthrough](walkthrough-short.webm)
- [Walkthrough position and error checks](walkthrough-checks.json)

Capture uses real Three.js rendering with software WebGL, reduced rendering resolution and shadows disabled. The walkthrough uses scripted input through the existing test API, real movement/collision and ladder physics, with camera cuts between stations and unrelated mob AI paused. The short export removes startup and plays at 1.5×. Screenshots retain normal game fog. No product camera controls or capture overlays were added to the game source.

## Validation

- `npm test`: **14 files passed; 220 tests passed** — [output](tests.txt).
- `npx tsc --noEmit`: **exit 0** — [output](typecheck.txt).
- `NODE_ENV=production npm run build`: **passed** — [output](build.txt).
- Blueprint and engine tests cover exact distance, old-island preservation, flat terrain, full ocean ring, five-block wall and ladder limits, entrances, tower passage, wall collision, climbing all three ladders, furnishing counts, stable IDs, migration, looted chests, removed stockpile blocks, furnace state, bed orientation, respawn preservation, harvested-tree reload, world-space chunk geometry, and repeated guest snapshots.
- [Real two-browser WebRTC results](multiplayer-results.json): replayed snapshots retained 19 unique capital objects after removing a gold block; guests did not regenerate it; three ingots transferred from the capital chest to the guest; the host persisted an empty source slot. Browser contexts were isolated and connected through a real local WebRTC data channel. Public PeerJS signaling was bypassed and was not validated by this check.
- An earlier full run timed out in an existing house-mimic test during heavy capture; the final rerun passed all 220 tests. An abandoned capture also encountered an existing public PeerJS reconnect warning; the delivered walkthrough reports no page errors.
