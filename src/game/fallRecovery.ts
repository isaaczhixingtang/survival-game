/** Landing policy is independent of the game's existing fall-damage exemptions. */
export function fallOutcome(distance: number, physicsMode: string): 'none' | 'recover' | 'die' {
  if (physicsMode === 'bouncy' || distance < 8) return 'none';
  return distance > 20 ? 'die' : 'recover';
}

/** Visual pose, in seconds since impact. Opening is the visible fraction between eyelids. */
export function recoveryPose(time: number) {
  const mix = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t));
  if (time < 2.8) return { opening: 0, height: 0.25, pitch: -1.3, done: false };
  if (time < 3.4) return { opening: mix(0, 0.25, (time - 2.8) / 0.6), height: 0.25, pitch: -1.3, done: false };
  if (time < 4.1) return { opening: mix(0.25, 0, (time - 3.4) / 0.7), height: 0.25, pitch: -1.3, done: false };
  if (time < 4.9) return { opening: mix(0, 1, (time - 4.1) / 0.8), height: 0.25, pitch: -1.3, done: false };
  if (time < 6.2) return { opening: 1, height: mix(0.25, 0.85, (time - 4.9) / 1.3), pitch: mix(-1.3, -0.9, (time - 4.9) / 1.3), done: false };
  if (time < 7.6) return { opening: 1, height: mix(0.85, 1.6, (time - 6.2) / 1.4), pitch: mix(-0.9, 0, (time - 6.2) / 1.4), done: false };
  return { opening: 1, height: 1.6, pitch: 0, done: true };
}
