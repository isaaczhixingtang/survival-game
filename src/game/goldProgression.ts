/** Each completed rocky-ground action samples a fresh 5–7% chance, then rolls independently. */
export function rollRockyGold(random: () => number = Math.random): { type: string; count: number } | null {
    const chance = 0.05 + random() * 0.02;
    if (random() >= chance) return null;
    const reward = random();
    return { type: reward < 0.96 ? 'gold_nugget' : reward < 0.999 ? 'raw_gold' : 'gold_lump', count: 1 };
}

export const METAL_RECIPES = [
    { id: 'iron_block', name: 'Iron Block', requiresBench: true, inputs: [{ type: 'iron_ingot', count: 9 }], outputs: [{ type: 'iron_block', count: 1 }] },
    { id: 'gold_ingot', name: 'Gold Ingot', requiresBench: true, inputs: [{ type: 'gold_nugget', count: 9 }], outputs: [{ type: 'gold_ingot', count: 1 }] },
    { id: 'gold_block', name: 'Gold Block', requiresBench: true, inputs: [{ type: 'gold_ingot', count: 9 }], outputs: [{ type: 'gold_block', count: 1 }] },
];

export function goldSmeltRecipe(type: string) {
    if (type === 'gold_lump') return { type: 'raw_gold', count: 5 };
    if (type === 'raw_gold') return { type: 'gold_ingot', count: 1 };
    return null;
}
