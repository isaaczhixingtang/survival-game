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

/** A backward stride passes behind the camera; the forward stride stays in reach. */
export function walkSwingOffset(state: WalkSwingState, side: 1 | -1 = 1) {
    if (state.strength === 0) return { y: 0, z: 0 };
    const stride = Math.sin(state.phase) * side * state.strength;
    return {
        y: stride >= 0 ? -stride * 0.18 : -stride * 0.08,
        z: stride >= 0 ? stride * 0.9 : stride * 0.24,
    };
}
