export const STRONGHOLD_SECOND_FLOOR_CHEST_ID = 'stronghold_second_floor_chest';
export const STRONGHOLD_CHEST_ID = 'stronghold_third_floor_chest';
export const STONE_TOOLS = ['stone_axe', 'stone_pickaxe', 'stone_shovel', 'stone_sword'] as const;

/** Separate, independent rolls; upper thresholds are exclusive. */
export function rollStrongholdRewards(random: () => number = Math.random) {
    const loot: { type: string; count: number }[] = [];
    if (random() < 0.02) loot.push({ type: 'iron_sword', count: 1 });
    if (random() < 0.12) loot.push({ type: STONE_TOOLS[Math.floor(random() * 4)], count: 1 });
    if (random() < 0.25) loot.push({ type: 'bricks', count: 10 + Math.floor(random() * 3) });
    if (random() < 0.10) loot.push({ type: 'shield', count: 1 });
    if (random() < 0.19) loot.push({ type: 'iron_ingot', count: 7 + Math.floor(random() * 3) });
    if (random() < 0.001) loot.push({ type: 'elementium_ore', count: 1 });
    return loot;
}

/** Keep the rarity rolls unchanged, then fill separate slots with common rewards. */
export function rollStrongholdLoot(random: () => number = Math.random) {
    const loot = rollStrongholdRewards(random);
    while (loot.length < 5) {
        loot.push({ type: 'bricks', count: 10 + Math.floor(random() * 3) });
    }
    return loot;
}
