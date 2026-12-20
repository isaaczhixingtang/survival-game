export const QUANTOM_STAGES = ['sprout', 'sapling', 'adult', 'dead'] as const;
export type QuantomStage = typeof QUANTOM_STAGES[number];

const FLICKER_DURATION = .24;

export function createQuantomPlantState(stage: QuantomStage, random = Math.random) {
    return { stage, untilShift: 2.5 + random() * 9, flicker: 0 };
}

export function advanceQuantomPlant(state: ReturnType<typeof createQuantomPlantState>, delta: number, random = Math.random) {
    state.untilShift -= delta;
    state.flicker = Math.max(0, state.flicker - delta);
    if (state.untilShift <= 0) {
        const current = QUANTOM_STAGES.indexOf(state.stage);
        const offset = 1 + Math.floor(random() * (QUANTOM_STAGES.length - 1));
        state.stage = QUANTOM_STAGES[(current + offset) % QUANTOM_STAGES.length];
        state.untilShift = 3.5 + random() * 7;
        state.flicker = FLICKER_DURATION;
    }
    return {
        stage: state.stage,
        visible: state.flicker === 0 || Math.floor((FLICKER_DURATION - state.flicker) / .06) % 2 === 0,
        flashing: state.flicker > 0
    };
}
