export type Vec3 = { x: number; y: number; z: number };
export type TumbleState = {
  position: Vec3; velocity: Vec3; time: number; roll: number; pitch: number;
  quietTime: number; airborneTime: number; impactCooldown: number; impacts: number;
  mustReachBase: boolean; guideTime: number; downhillX: number; downhillZ: number;
  pitchKick: number; rollKick: number;
};
export const TUMBLE_RADIUS = 0.45;

/** The lower shore band, beyond the steep mountain face. A ledge is not the bottom. */
export function isMountainBottom(x: number, z: number, ground: number) {
  return Math.hypot(x - 250, z - 350) >= 165 && ground <= 3;
}

export function shouldStartMountainTumble(distance: number, x: number, z: number, eligible: boolean) {
  return eligible && distance >= 2 && Math.hypot(x - 250, z - 350) < 180;
}

/** Mountain Peak's bottom is the low shore, not a flat patch on its slope. */
export function isAtMountainBase(x: number, z: number, groundHeight: number) {
  return Math.hypot(x - 250, z - 350) >= 165 && groundHeight <= 3;
}

export function createMountainTumble(position: Vec3, velocity: Vec3, mustReachBase = false): TumbleState {
  return { position: { ...position }, velocity: { ...velocity }, time: 0, roll: 0, pitch: 0,
    quietTime: 0, airborneTime: 1, impactCooldown: 0, impacts: 0,
    mustReachBase, guideTime: 0, downhillX: 1, downhillZ: 0, pitchKick: 0, rollKick: 0 };
}

/** Find a route over a shelf or around a bump, always making progress off the mountain. */
function guideDownhill(state: TumbleState, heightAt: (x: number, z: number) => number) {
  const p = state.position;
  const radius = Math.hypot(p.x - 250, p.z - 350);
  const outwardX = radius > 0.1 ? (p.x - 250) / radius : 1;
  const outwardZ = radius > 0.1 ? (p.z - 350) / radius : 0;
  const here = heightAt(p.x, p.z);
  let best = -Infinity;
  for (const turn of [0, -Math.PI / 4, Math.PI / 4, -Math.PI / 3, Math.PI / 3]) {
    const dx = outwardX * Math.cos(turn) - outwardZ * Math.sin(turn);
    const dz = outwardX * Math.sin(turn) + outwardZ * Math.cos(turn);
    const score = (here - heightAt(p.x + dx * 3, p.z + dz * 3)) / 3 + Math.cos(turn) * 0.25;
    if (score > best) {
      best = score; state.downhillX = dx; state.downhillZ = dz;
    }
  }
  state.guideTime = state.time + 0.25;
}

/** Normal closing speed determines injury; resting contact never repeatedly damages. */
export function tumbleImpactDamage(speed: number) {
  return speed < 2.5 ? 0 : Math.max(1, Math.round((speed - 2) ** 1.35 * 0.65));
}

/** A small sphere represents the curled body. Substeps prevent tunnelling through bumps. */
export function stepMountainTumble(state: TumbleState, delta: number,
  heightAt: (x: number, z: number) => number,
  onImpact: (damage: number, speed: number) => void, waterLevel = -Infinity) {
  const steps = Math.max(1, Math.ceil(delta / (1 / 120)));
  const dt = delta / steps;
  for (let i = 0; i < steps; i++) {
    const p = state.position, v = state.velocity;
    state.time += dt;
    state.impactCooldown = Math.max(0, state.impactCooldown - dt);
    v.y -= 21.56 * dt;
    p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt;
    const terrain = heightAt(p.x, p.z);
    const inWater = terrain < waterLevel && p.y < waterLevel + TUMBLE_RADIUS;
    // Water cushions the fall and arrests rolling at the shore, with the body afloat.
    const ground = inWater ? waterLevel : terrain;
    if (inWater) {
      const drag = Math.exp(-8 * dt);
      v.x *= drag; v.y *= drag; v.z *= drag;
    }
    if (p.y <= ground + TUMBLE_RADIUS) {
      // A body-width sample smooths voxel edges into a collision normal.
      const sx = inWater ? 0 : (heightAt(p.x + 0.8, p.z) - heightAt(p.x - 0.8, p.z)) / 1.6;
      const sz = inWater ? 0 : (heightAt(p.x, p.z + 0.8) - heightAt(p.x, p.z - 0.8)) / 1.6;
      const length = Math.hypot(sx, 1, sz);
      const nx = -sx / length, ny = 1 / length, nz = -sz / length;
      const closing = Math.max(0, -(v.x * nx + v.y * ny + v.z * nz));
      const distinct = !inWater && state.impactCooldown === 0 && (state.airborneTime > 0.06 || closing > 3);
      const bounce = distinct && closing > 2.5 ? 0.32 : 0;
      p.y = ground + TUMBLE_RADIUS;
      v.x += (1 + bounce) * closing * nx;
      v.y += (1 + bounce) * closing * ny;
      v.z += (1 + bounce) * closing * nz;
      if (distinct && closing >= 2.5) {
        // Impacts jolt the body's rotation as well as bouncing its position.
        state.pitchKick += closing * 0.22;
        state.rollKick += (nx + nz >= 0 ? 1 : -1) * closing * 0.15;
        state.impacts++;
        state.impactCooldown = 0.18;
        onImpact(tumbleImpactDamage(closing), closing);
      }
      state.airborneTime = 0;
      const atBottom = !state.mustReachBase || isAtMountainBase(p.x, p.z, terrain);
      if (!atBottom && !inWater && Math.hypot(v.x, v.z) < 3) {
        if (state.time >= state.guideTime) guideDownhill(state, heightAt);
        // A ragdoll's shifting weight keeps it rolling over small flat ledges.
        v.x += state.downhillX * 12 * dt;
        v.z += state.downhillZ * 12 * dt;
      }
      // Mountain tumbles only lose momentum at the low shore, not on shelves.
      const drag = Math.exp(-((state.mustReachBase ? atBottom : Math.hypot(sx, sz) <= 0.12) ? 3.8 : 0.12) * dt);
      v.x *= drag; v.z *= drag;
      state.quietTime = atBottom && Math.hypot(v.x, v.y, v.z) < 0.85 ? state.quietTime + dt : 0;
    } else {
      state.airborneTime += dt;
      state.quietTime = 0;
    }
    const speed = Math.hypot(v.x, v.z);
    state.roll += (speed * 0.42 + Math.abs(v.y) * 0.08 + state.rollKick) * dt;
    state.pitch += (speed * 0.28 + Math.abs(v.y) * 0.16 + state.pitchKick) * dt;
    state.rollKick *= Math.exp(-3 * dt);
    state.pitchKick *= Math.exp(-3 * dt);
  }
  return state.quietTime >= 1.1;
}
