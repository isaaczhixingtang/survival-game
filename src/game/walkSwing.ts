export type WalkSwingState = { phase: number; strength: number };

/** Smoothly blend a stride in and out, independent of frame rate. */
export function advanceWalkSwing(state: WalkSwingState, delta: number, moving: boolean): WalkSwingState {
    const dt = Math.max(0, Math.min(delta, 0.1));
    const strength = state.strength + ((moving ? 1 : 0) - state.strength) * (1 - Math.exp(-10 * dt));
    return {
        phase: moving ? (state.phase + dt * 6.5) % (Math.PI * 2) : state.phase,
        strength: strength < 0.001 ? 0 : strength,
    };
}

/** Rotate a fixed-length arm about the shoulder, blending from the idle pose. */
export function walkSwingOffset(state: WalkSwingState, side: 1 | -1 = 1) {
    if (state.strength === 0) return { y: 0, z: 0, rotationX: 0 };
    const strideAngle = Math.sin(state.phase) * side * 0.8;
    // At rest the arm points forward; walking lowers it into a pendulum swing.
    const angle = Math.PI / 2 + (strideAngle - Math.PI / 2) * state.strength;
    return {
        y: -0.6 * Math.cos(angle),
        z: 0.6 - 0.6 * Math.sin(angle),
        rotationX: angle - Math.PI / 2,
    };
}
