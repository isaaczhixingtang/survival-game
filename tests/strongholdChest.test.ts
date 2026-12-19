import { describe, expect, it } from 'vitest';
import { rollStrongholdRewards as rollStrongholdLoot, rollStrongholdLoot as filledLoot, STONE_TOOLS } from '../src/game/strongholdChest';

function rolls(...values: number[]) {
    let i = 0;
    return () => {
        if (i >= values.length) throw new Error('Unexpected extra roll');
        return values[i++];
    };
}

describe('independent stronghold chest loot', () => {
    const thresholds = [0.02, 0.12, 0.25, 0.10, 0.19, 0.001];
    const types = ['iron_sword', 'stone_axe', 'bricks', 'shield', 'iron_ingot', 'elementium_ore'];
    it('allows an empty chest at every exact exclusive threshold', () => {
        expect(rollStrongholdLoot(rolls(...thresholds))).toEqual([]);
    });
    it.each(types)('awards %s just below its threshold independently', type => {
        const index = types.indexOf(type);
        const values = [...thresholds];
        values[index] -= 0.0000001;
        if ([1, 2, 4].includes(index)) values.splice(index + 1, 0, 0);
        expect(rollStrongholdLoot(rolls(...values))).toEqual([{ type, count: index === 2 ? 10 : index === 4 ? 7 : 1 }]);
    });
    it('allows all six rewards in one chest', () => {
        expect(rollStrongholdLoot(() => 0)).toEqual([
            { type: 'iron_sword', count: 1 }, { type: 'stone_axe', count: 1 },
            { type: 'bricks', count: 10 }, { type: 'shield', count: 1 },
            { type: 'iron_ingot', count: 7 }, { type: 'elementium_ore', count: 1 }
        ]);
    });
    it.each(STONE_TOOLS)('gives %s an equal quarter of the stone-tool pool', type => {
        const i = STONE_TOOLS.indexOf(type);
        for (const value of [i / 4, (i + 1) / 4 - 0.0000001]) {
            expect(rollStrongholdLoot(rolls(1, 0, value, 1, 1, 1, 1))).toEqual([{ type, count: 1 }]);
        }
    });
    it.each([0, 1, 2])('includes quantity bucket %s for bricks and ingots', bucket => {
        for (const value of [bucket / 3, (bucket + 1) / 3 - 0.0000001]) {
            expect(rollStrongholdLoot(rolls(1, 1, 0, value, 1, 0, value, 1))).toEqual([
                { type: 'bricks', count: 10 + bucket }, { type: 'iron_ingot', count: 7 + bucket }
            ]);
        }
    });
});

describe('minimum occupied stronghold loot slots', () => {
    it('fills failed rolls with five separate brick stacks using the original quantity range', () => {
        expect(filledLoot(rolls(1, 1, 1, 1, 1, 1, 0, 0.34, 0.99, 0, 0.99))).toEqual([
            { type: 'bricks', count: 10 }, { type: 'bricks', count: 11 },
            { type: 'bricks', count: 12 }, { type: 'bricks', count: 10 },
            { type: 'bricks', count: 12 }
        ]);
    });
    it('preserves all six successful rewards without extra rolls', () => {
        expect(filledLoot(rolls(...new Array(9).fill(0)))).toEqual(rollStrongholdLoot(() => 0));
    });
    it('fills around successful rare rewards without rolling them again', () => {
        const loot = filledLoot(rolls(0, 1, 1, 1, 1, 0, 0, 0, 0));
        expect(loot).toHaveLength(5);
        expect(loot.map(s => s.type)).toEqual(['iron_sword', 'elementium_ore', 'bricks', 'bricks', 'bricks']);
    });
});
