import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { animateSkeletonBones, SKELETON_BONE_LIFETIME } from '../src/game/skeletonBones';

function skeleton() {
  const group = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const part = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    part.position.set(i * 0.05, 1, 0);
    group.add(part);
  }
  group.children[2].add(new THREE.Group());
  return group;
}

describe('skeleton bone death visual', () => {
  it('scatters farther than the compact pile and hides the bow', () => {
    const pile = skeleton();
    const scatter = skeleton();
    animateSkeletonBones(pile, 1.15, 0.2);
    animateSkeletonBones(scatter, 1.15, 0.7);
    const radius = (mesh: THREE.Group) => Math.max(...mesh.children.map(p => Math.hypot(p.position.x, p.position.z)));
    expect(radius(pile)).toBeLessThan(0.4);
    expect(radius(scatter)).toBeGreaterThan(1);
    expect(scatter.children[2].children[0].visible).toBe(false);
    expect(scatter.children.every(p => p.position.y < 0.2)).toBe(true);
  });

  it('reproduces the same poses for the same host seed and fades away', () => {
    const host = skeleton();
    const client = skeleton();
    animateSkeletonBones(host, 0.6, 0.73);
    animateSkeletonBones(client, 0.6, 0.73);
    expect(client.children.map(p => p.position.toArray())).toEqual(host.children.map(p => p.position.toArray()));
    animateSkeletonBones(host, SKELETON_BONE_LIFETIME, 0.73);
    expect(host.children.every(p => p.scale.x === 0)).toBe(true);
  });
});
