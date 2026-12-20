export const QUANTOM_STAGES = ['sprout', 'sapling', 'adult', 'dead'] as const;
export type QuantomStage = typeof QUANTOM_STAGES[number];

const FLICKER_DURATION = .24;

function nextShiftDelay(random: () => number) {
    // Favor quick changes and mix in occasional longer holds.
    return .75 + 3 * random() ** 2;
}

export function createQuantomPlantState(stage: QuantomStage, random = Math.random) {
    return { stage, untilShift: nextShiftDelay(random), flicker: 0 };
}

export function advanceQuantomPlant(state: ReturnType<typeof createQuantomPlantState>, delta: number, random = Math.random) {
    state.untilShift -= delta;
    state.flicker = Math.max(0, state.flicker - delta);
    if (state.untilShift <= 0) {
        const current = QUANTOM_STAGES.indexOf(state.stage);
        const offset = 1 + Math.floor(random() * (QUANTOM_STAGES.length - 1));
        state.stage = QUANTOM_STAGES[(current + offset) % QUANTOM_STAGES.length];
        state.untilShift = nextShiftDelay(random);
        state.flicker = FLICKER_DURATION;
    }
    return {
        stage: state.stage,
        visible: state.flicker === 0 || Math.floor((FLICKER_DURATION - state.flicker) / .06) % 2 === 0,
        flashing: state.flicker > 0
    };
}
