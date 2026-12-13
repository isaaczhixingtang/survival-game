/** A bite applies ten independent one-second poison ticks. */
export type CactusPoison = { elapsed: number; ticks: number };

export function advanceCactusPoison(poison: CactusPoison, delta: number): number {
  poison.elapsed += Math.max(0, delta);
  const due = Math.min(10, Math.floor(poison.elapsed)) - poison.ticks;
  poison.ticks += due;
  return due;
}

export type CactusAttack = { extension: number; cooldown: number; mouthOpen: number };

/** Advance the ambush and return whether the head has reached a bite target. */
export function advanceCactusAttack(state: CactusAttack, distance: number, delta: number, targetAlive: boolean) {
  const active = targetAlive && distance <= 15;
  state.cooldown = Math.max(0, state.cooldown - delta);
  const desired = active ? Math.max(0, distance - 0.6) : 0;
  // Finish closing before moving back. A newly acquired target can interrupt closing.
  state.mouthOpen = Math.max(0, Math.min(1, state.mouthOpen + (active ? 1 : -1) * Math.max(0, delta) * 4));
  if (active || state.mouthOpen === 0) {
    state.extension += (desired - state.extension) * Math.min(1, Math.max(0, delta) * (active ? 3 : 4));
  }
  if (!active && state.extension < 0.02) state.extension = 0;
  const bite = active && state.extension >= desired - 0.35 && state.cooldown <= 0;
  if (bite) state.cooldown = 3;
  return { active, bite };
}
