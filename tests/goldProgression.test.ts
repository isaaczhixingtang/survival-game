import { describe, it, expect } from 'vitest';
import { rollRockyGold } from '../src/game/goldProgression';
const rolls = (...values: number[]) => () => { if (!values.length) throw Error('Extra roll'); return values.shift()!; };
describe('rocky ground gold probabilities', () => {
    it.each([0, 0.5, 0.999999])('samples discovery chance independently at %s', sample => {
        const threshold = 0.05 + sample * 0.02;
        expect(rollRockyGold(rolls(sample, threshold))).toBeNull();
        expect(rollRockyGold(rolls(sample, threshold - 1e-10, 0))).toEqual({type:'gold_nugget',count:1});
    });
    it.each([[0,'gold_nugget'],[0.96-1e-10,'gold_nugget'],[0.96,'raw_gold'],[0.999-1e-10,'raw_gold'],[0.999,'gold_lump'],[1-1e-10,'gold_lump']] as const)('selects one %s reward at %s', (roll,type) => {
        expect(rollRockyGold(rolls(0,0,roll))).toEqual({type,count:1});
    });
});
