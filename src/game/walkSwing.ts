export type WalkSwingState = { phase: number; strength: number };

/** Smoothly blend a stride in and out, independent of frame rate. */
export function advanceWalkSwing(state: WalkSwingState, delta: number, moving: boolean): WalkSwingState {
    const dt = Math.max(0, Math.min(delta, 0.1));
    const strength = state.strength + ((moving ? 1 : 0) - state.strength) * (1 - Math.exp(-10 * dt));
    return {
        phase: moving ? (state.phase + dt * 10) % (Math.PI * 2) : state.phase,
        strength: strength < 0.001 ? 0 : strength,
    };
}

export function walkSwingOffset(state: WalkSwingState) {
    const stride = Math.sin(state.phase) * state.strength;
    return { y: stride * 0.075, z: stride * 0.12 };
}
