# Summit-to-bottom ragdoll verification

[Gameplay recording](mountain-tumble.webm): jump from a two-block tower at (251, 350), near Mountain Peak's summit. The ragdoll crosses a placed flat shelf, rolls and bumps down the mountain, blacks out at the shore, and finishes recovery with 57 HP. The test API sets up the world and blocks; normal jump/movement input starts the fall. Recorded using the production build in headless Chrome.

[Telemetry](gameplay-telemetry.json) confirms no recovery while above the mountain's foot. Screenshots: [tower](tower.png), [tumbling](tumbling.png), [impacts](impact-health-loss.png), [blackout](blackout.png), [recovery](recovery.png), [standing](standing.png).

[Validation logs and implementation notes](../mountain-bottom-fix/README.md): 99 tests passed; type-check and production build passed. Regression checks cover seven routes, including both sides of the summit, plus flat ledges and the two-block trigger.
