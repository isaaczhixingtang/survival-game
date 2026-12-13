import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { animateZombieRagdoll, ZOMBIE_CORPSE_LIFETIME } from '../src/game/zombieRagdoll';

function zombie() {
  const group = new THREE.Group();
  for (let i = 0; i < 6; i++) group.add(new THREE.Object3D());
  return group;
}

describe('zombie death pose', () => {
  it('collapses into a settled pose with independently angled limbs', () => {
    const mesh = zombie();
    animateZombieRagdoll(mesh, 0);
    const initialHeight = mesh.children[0].position.y;
    animateZombieRagdoll(mesh, 1.1);
    expect(mesh.children[0].position.y).toBeLessThan(initialHeight);
    expect(mesh.children[2].quaternion.equals(mesh.children[3].quaternion)).toBe(false);
    const settled = mesh.children.map(part => part.position.toArray());
    animateZombieRagdoll(mesh, 3);
    expect(mesh.children.map(part => part.position.toArray())).toEqual(settled);
  });

  it('produces identical host and client poses and fades before cleanup', () => {
    const host = zombie();
    const client = zombie();
    animateZombieRagdoll(host, 0.6);
    animateZombieRagdoll(client, 0.6);
    expect(client.children.map(part => [part.position.toArray(), part.quaternion.toArray()]))
      .toEqual(host.children.map(part => [part.position.toArray(), part.quaternion.toArray()]));
    animateZombieRagdoll(host, ZOMBIE_CORPSE_LIFETIME);
    expect(host.scale.x).toBe(0);
  });
});
