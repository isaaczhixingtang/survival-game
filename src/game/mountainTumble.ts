export type Vec3 = { x: number; y: number; z: number };
export type TumbleState = {
  position: Vec3; velocity: Vec3; time: number; roll: number; pitch: number;
  quietTime: number; airborneTime: number; impactCooldown: number; impacts: number;
};
export const TUMBLE_RADIUS = 0.45;

export function shouldStartMountainTumble(distance: number, x: number, z: number, eligible: boolean) {
  return eligible && distance >= 2 && Math.hypot(x - 250, z - 350) < 180;
}

export function createMountainTumble(position: Vec3, velocity: Vec3): TumbleState {
  return { position: { ...position }, velocity: { ...velocity }, time: 0, roll: 0, pitch: 0,
    quietTime: 0, airborneTime: 1, impactCooldown: 0, impacts: 0 };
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
        state.impacts++;
        state.impactCooldown = 0.18;
        onImpact(tumbleImpactDamage(closing), closing);
      }
      state.airborneTime = 0;
      // Roll freely on slopes; dissipate momentum on the flat shore.
      const drag = Math.exp(-(Math.hypot(sx, sz) > 0.12 ? 0.12 : 3.8) * dt);
      v.x *= drag; v.z *= drag;
      state.quietTime = Math.hypot(v.x, v.y, v.z) < 0.85 ? state.quietTime + dt : 0;
    } else {
      state.airborneTime += dt;
      state.quietTime = 0;
    }
    const speed = Math.hypot(v.x, v.z);
    state.roll += (speed * 0.19 + Math.abs(v.y) * 0.08) * dt;
    state.pitch += (speed * 0.11 + Math.abs(v.y) * 0.16) * dt;
  }
  return state.quietTime >= 1.1;
}
