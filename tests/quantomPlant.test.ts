import { describe, expect, it } from 'vitest';
import { advanceQuantomPlant, createQuantomPlantState, QUANTOM_STAGES } from '../src/game/quantomPlant';

describe('Quantom Plant stages', () => {
    it('can jump directly from any stage to any of the other three stages', () => {
        for (const stage of QUANTOM_STAGES) {
            const results = [0, .5, .99].map(randomValue => {
                const state = createQuantomPlantState(stage, () => 0);
                expect(advanceQuantomPlant(state, .74).stage).toBe(stage);
                return advanceQuantomPlant(state, .02, () => randomValue).stage;
            });
            expect(new Set(results)).toEqual(new Set(QUANTOM_STAGES.filter(next => next !== stage)));
        }
    });

    it('flashes and flickers briefly during an abrupt dead-to-sprout jump', () => {
        const state = createQuantomPlantState('dead', () => 0);
        expect(advanceQuantomPlant(state, .75, () => 0)).toEqual({ stage: 'sprout', visible: true, flashing: true });
        expect(advanceQuantomPlant(state, .07)).toMatchObject({ stage: 'sprout', visible: false });
        expect(advanceQuantomPlant(state, .06)).toMatchObject({ stage: 'sprout', visible: true });
        expect(advanceQuantomPlant(state, .06)).toMatchObject({ stage: 'sprout', visible: false });
        expect(advanceQuantomPlant(state, .06)).toEqual({ stage: 'sprout', visible: true, flashing: false });
    });

    it('varies the delay independently at startup and after every change', () => {
        const early = createQuantomPlantState('dead', () => 0);
        const late = createQuantomPlantState('dead', () => .9);
        expect(advanceQuantomPlant(early, .75, () => .5).stage).toBe('sapling');
        expect(advanceQuantomPlant(late, .75).stage).toBe('dead');
        expect(early.untilShift).toBe(1.5);
        expect(late.untilShift).toBeCloseTo(2.43);
        expect(advanceQuantomPlant(early, 1.5, () => 0)).toMatchObject({ stage: 'adult', flashing: true });
        expect(early.untilShift).toBe(.75);
    });
});
