# Any-height mountain ragdoll

Removed the two-block drop minimum: any descending mountain jump or drop starts ragdoll in normal survival mode. Ordinary Space jumps rise less than one block and previously could land before reaching the trigger threshold.

[Recording](mountain-tumble.webm) shows a normal Space + forward jump directly from the summit terrain at (251, 350), with no tower and no artificial fall distance or falling velocity. Production build in headless Chrome; test API only starts and positions the world. The player tumbles downhill, takes repeated impacts, blacks out at the low shore, and recovers with 84 HP. [Telemetry](gameplay-telemetry.json) confirms no recovery above the base.

Screenshots: [before jump](before-jump.png), [tumbling](tumbling.png), [upper slope](upper-slope.png), [impacts](impact-health-loss.png), [blackout](blackout.png), [recovery](recovery.png), [standing](standing.png).

Validation: [109 tests passed](tests.txt), [type-check passed](typecheck.txt), [build passed](build.txt), and git diff --check passed. Input-driven regression cases use ordinary Space jumps at four mountain positions and on a two-block tower, plus a tiny drop. Existing mode exclusions, impact damage, death, and base-only recovery remain covered.

The updated test build runs at http://localhost:3011. The production service at port 3000 is a separate main-branch release (597a404); it has not been redeployed by this change.
