/** Forward and backward remain vertical controls while gripping a ladder. */
export function ladderClimbInput(forward: boolean, backward: boolean): number {
    return Number(forward) - Number(backward);
}

/** The facing dot product compares the current view to the original grip direction. */
export function shouldReleaseLadder(ladderStillPresent: boolean, movingSideways: boolean, facingDot: number): boolean {
    return !ladderStillPresent || movingSideways || facingDot < 0.35;
}
