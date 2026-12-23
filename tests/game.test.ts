import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { initNeonBruiser } from '@/game/neonBruiser';
import { captureRemainsPose } from '../src/game/pushableRagdoll';
import { gameShellHtml } from '@/game/gameShell';
import * as strongholdLoot from '@/game/strongholdChest';
import { brickTiles } from '@/game/strongholdBricks';
import { benchCraftLayout } from '@/game/benchCraftLayout';
import { CAPITAL_ELEMENTIUM_ESSENCE } from '@/game/capitalStronghold';
import { CAPITAL_TOWER_ROOFS, capitalTowerRoofSurface } from '@/game/capitalStronghold';
import { CAPITAL_ROOF, CAPITAL_ROOF_Y, CAPITAL_HORSE_PEN, CAPITAL_LEGACY_HORSE_PEN, CAPITAL_PREVIOUS_COURTYARD_PEN, CAPITAL_PEN_BOUNDS, CAPITAL_PEN_OBJECTS, CAPITAL_METALS } from '@/game/capitalStronghold';
import { CAPITAL_THIRD_FLOOR, CAPITAL_THIRD_FLOOR_Y, CAPITAL_THIRD_HATCH, CAPITAL_THIRD_LADDER, CAPITAL_THIRD_PILLARS, CAPITAL_THIRD_ROOF, CAPITAL_THIRD_ROOF_Y, CAPITAL_THIRD_TORCHES, CAPITAL_THIRD_WALLS, CAPITAL_MAIN_LADDER, CAPITAL_FOURTH_ROOF, CAPITAL_FOURTH_ROOF_Y, CAPITAL_FOURTH_PILLARS, CAPITAL_FOURTH_TORCHES, CAPITAL_FOURTH_WALLS, CAPITAL_TOWER_STAIRS, CAPITAL_TOWER_TORCHES } from '@/game/capitalStronghold';

// Mock WebRTC APIs to prevent PeerJS from throwing browser incompatibility errors
global.RTCPeerConnection = class MockRTCPeerConnection {
  close() {}
  createDataChannel() { return {}; }
} as any;
global.RTCSessionDescription = class {} as any;
global.RTCIceCandidate = class {} as any;

// Mock Pointer Lock APIs missing in jsdom
document.exitPointerLock = (() => {}) as any;
HTMLDivElement.prototype.requestPointerLock = (() => {}) as any;

// Mock WebGLRenderer to bypass missing WebGL context in jsdom
vi.mock('three', async (importActual) => {
  const actual = await importActual<typeof import('three')>();
  return {
    ...actual,
    WebGLRenderer: class MockWebGLRenderer {
      setSize() {}
      setPixelRatio() {}
      shadowMap = { enabled: false, type: 0 };
      toneMapping = 0;
      domElement = document.createElement('canvas');
      render() {}
      setClearColor() {}
      dispose() {}
    }
  };
});

import * as THREE from 'three';

// Mock Web Audio API classes for sound synthesizers
class MockAudioNode {
  connect() {}
  disconnect() {}
}
class MockAudioParam {
  value = 0;
  setValueAtTime() { return this; }
  linearRampToValueAtTime() { return this; }
  exponentialRampToValueAtTime() { return this; }
  setTargetAtTime() { return this; }
  setValueCurveAtTime() { return this; }
  cancelScheduledValues() { return this; }
}
class MockOscillator extends MockAudioNode {
  frequency = new MockAudioParam();
  detune = new MockAudioParam();
  type = 'sine';
  start() {}
  stop() {}
}
class MockGain extends MockAudioNode {
  gain = new MockAudioParam();
}

class MockBiquadFilterNode extends MockAudioNode {
  type = 'lowpass';
  frequency = new MockAudioParam();
  Q = new MockAudioParam();
  gain = new MockAudioParam();
}

class MockAudioBuffer {
  length = 0;
  sampleRate = 44100;
  numberOfChannels = 1;
  constructor(channels: number, length: number, sampleRate: number) {
    this.length = length;
    this.sampleRate = sampleRate;
    this.numberOfChannels = channels;
  }
  getChannelData() { return new Float32Array(this.length); }
}

class MockAudioContext {
  currentTime = 0;
  sampleRate = 44100;
  destination = new MockAudioNode();
  createOscillator() { return new MockOscillator(); }
  createGain() { return new MockGain(); }
  createBiquadFilter() { return new MockBiquadFilterNode(); }
  createBuffer(channels: number, length: number, sampleRate: number) {
    return new MockAudioBuffer(channels, length, sampleRate);
  }
  createBufferSource() {
    return {
      buffer: null,
      connect() {},
      start() {},
      stop() {},
    };
  }
}
global.AudioContext = MockAudioContext as any;
(global as any).webkitAudioContext = MockAudioContext as any;

// Polyfill innerText for jsdom
Object.defineProperty(HTMLElement.prototype, 'innerText', {
  get() { return this.textContent; },
  set(value) { this.textContent = value; },
  configurable: true,
});

// Mock HTMLCanvasElement context to avoid needing canvas package in jsdom
HTMLCanvasElement.prototype.getContext = (() => {
  const dummyContext = {
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    createImageData: () => ({ data: new Uint8ClampedArray(4) }),
  };
  return new Proxy(dummyContext, {
    get(target, prop) {
      if (prop in target) {
        return (target as any)[prop];
      }
      return () => {}; // fallback for any drawing API call
    }
  });
}) as any;

HTMLCanvasElement.prototype.toDataURL = (() => {
  return 'data:image/png;base64,mock';
}) as any;

// Mock peerjs dependency for multiplayer
vi.mock('peerjs', () => {
  const MockPeer = class {
    on(event: string, callback: Function) {
      if (event === 'open') {
        setTimeout(() => callback('mock-peer-id'), 0);
      }
    }
    destroy() {}
  };
  return {
    default: MockPeer,
    Peer: MockPeer,
  };
});

// Mock requestAnimationFrame to prevent tests from hanging
let animationCallbacks: Array<FrameRequestCallback> = [];
vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
  animationCallbacks.push(cb);
  return animationCallbacks.length;
});
vi.stubGlobal('cancelAnimationFrame', (id: number) => {});

describe('Survivalism Game Tests', () => {
  let api: any;
  let cleanup: () => void;

  beforeEach(() => {
    // Each world schedules respawn, feedback and network timers. Keep callbacks
    // from retaining entire Three.js scenes after their test has finished.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    vi.spyOn(window, 'focus').mockImplementation(() => {});

    // 1. Setup DOM Elements
    document.body.innerHTML = gameShellHtml;

    // 2. Stub localStorage
    const localStore: Record<string, string> = {};
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => localStore[key] || null,
      setItem: (key: string, val: string) => { localStore[key] = val; },
      removeItem: (key: string) => { delete localStore[key]; },
      clear: () => { Object.keys(localStore).forEach(k => delete localStore[k]); }
    });

    // 3. Initialize Game
    cleanup = initNeonBruiser();
    api = (window as any).__gameTestAPI;
  });

  afterEach(() => {
    cleanup?.();
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    animationCallbacks = [];
    document.body.innerHTML = '';
  });

  it('persists and restores a synchronized rocky ground hole', () => {
    api.startNewWorld();
    const id = api.getSavedWorlds()[0].id;
    const before = api.getTerrainHeight(420, 50);
    api.handleNetworkMessage(JSON.stringify({ type: 'dig-rocky-hole', key: '420,50' }));
    expect(api.getTerrainHeight(420, 50)).toBeCloseTo(before - 0.8);
    expect(api.getSavedWorlds()[0].minedRockyHoles).toContain('420,50');
    api.loadWorld(id);
    expect(api.getTerrainHeight(420, 50)).toBeCloseTo(before - 0.8);
    api.startNewWorld();
    expect(api.getTerrainHeight(420, 50)).toBeCloseTo(before);
  });

  it('synchronizes and persists absolute rocky excavation depth out of order', () => {
    api.startNewWorld();
    const id = api.getSavedWorlds()[0].id;
    const before = api.getTerrainHeight(420, 50);
    api.handleNetworkMessage(JSON.stringify({ type: 'dig-rocky-hole', key: '420,50,45' }));
    api.handleNetworkMessage(JSON.stringify({ type: 'dig-rocky-hole', key: '420,50,2' }));
    expect(api.getTerrainHeight(420, 50)).toBeCloseTo(before - 36);
    expect(api.getSavedWorlds()[0].minedRockyHoles).toContain('420,50,45');
    api.loadWorld(id);
    expect(api.getTerrainHeight(420, 50)).toBeCloseTo(before - 36);
  });

  it('mines granite from a deep seam and collects it in inventory', async () => {
    const { graniteDepositAt, graniteLayer } = await import('../src/game/rockyGround');
    api.startNewWorld();
    const x = Array.from({ length: 60 }, (_, i) => 345 + i * 2.5).find(x => graniteDepositAt(x, 50))!;
    const base = api.getTerrainHeight(x, 50);
    const layer = Array.from({ length: 60 }, (_, i) => i + 1).find(i => graniteLayer(base, i, x, 50))!;
    api.handleNetworkMessage(JSON.stringify({ type: 'dig-rocky-hole', key: `${x},50,${layer - 1}` }));
    api.camera.position.set(x, api.getTerrainHeight(x, 50) + 1.6, 50);
    api.camera.lookAt(x, api.camera.position.y - 2, 50);
    api.hotbarItems[0] = 'copper_pickaxe';
    api.hotbarCounts[0] = 1;
    api.isLocked = true;
    api.onKeyDown({ code: 'Digit1' });
    let time = Date.now();
    vi.spyOn(Date, 'now').mockImplementation(() => time);
    api.onWindowMouseDown(new MouseEvent('mousedown', { button: 0 }));
    for (let i = 0; i < 3; i++) {
      time += 500;
      api.updateContinuousMining(0.5);
    }
    api.onWindowMouseUp(new MouseEvent('mouseup', { button: 0 }));
    expect(api.droppedFoods.filter((drop: any) => drop.type === 'granite')).toHaveLength(2);
    api.camera.position.y = api.getTerrainHeight(x, 50) + 1.6;
    api.updateDroppedFoods(0.1);
    expect(api.countItem('granite')).toBe(2);
    const id = api.getSavedWorlds()[0].id;
    api.saveWorld(false);
    api.loadWorld(id);
    expect(api.countItem('granite')).toBe(2);
  });

  describe('Buckets', () => {
    const lake = new THREE.Vector3(-45, -.5, 60);
    const essence = CAPITAL_ELEMENTIUM_ESSENCE[0];
    const garden = new THREE.Vector3((essence.minX + essence.maxX) / 2, essence.maxY,
      (essence.minZ + essence.maxZ) / 2);

    function aimAt(point: THREE.Vector3, height = 2) {
      api.camera.position.copy(point).add(new THREE.Vector3(0, height, 0));
      api.camera.lookAt(point);
    }

    function click() {
      window.dispatchEvent(new MouseEvent('mousedown', { button: 0 }));
      window.dispatchEvent(new MouseEvent('mouseup', { button: 0 }));
    }

    function equip(count: number) {
      api.hotbarItems[0] = 'empty_bucket';
      api.hotbarCounts[0] = count;
      api.isLocked = true;
      api.onKeyDown({ code: 'Digit1' });
    }

    it('shows the recipe, requires three Iron Ingots, and crafts exactly one Empty Bucket', () => {
      api.startNewWorld();
      api.addFoodToInventory('iron_ingot');
      api.addFoodToInventory('iron_ingot');
      api.toggleInventoryOverlay();
      const button = document.querySelector<HTMLButtonElement>('[onclick="craftItem(\'empty_bucket\')"]')!;
      expect(button.parentElement?.textContent).toContain('3x Iron Ingot (Have 2)');
      api.craftItem('empty_bucket');
      expect(api.countItem('iron_ingot')).toBe(2);
      expect(api.countItem('empty_bucket')).toBe(0);
      api.addFoodToInventory('iron_ingot');
      api.craftItem('empty_bucket');
      expect(api.countItem('iron_ingot')).toBe(0);
      expect(api.countItem('empty_bucket')).toBe(1);
      expect(document.querySelector('#inventory-hotbar-row [title="Empty Bucket"] img')).toBeTruthy();
    });

    it('fills from reusable lake and garden surfaces and restores all three states on reload', () => {
      api.startNewWorld();
      equip(4);
      aimAt(lake);
      click();
      click();
      expect(api.countItem('water_bucket')).toBe(2);
      expect(api.hotbarCounts[0]).toBe(2);
      aimAt(garden);
      click();
      expect(api.countItem('elementium_essence_bucket')).toBe(1);
      expect(api.hotbarCounts[0]).toBe(1);
      const save = api.getSavedWorlds()[0];
      api.loadWorld(save.id);
      expect(api.countItem('water_bucket')).toBe(2);
      expect(api.countItem('elementium_essence_bucket')).toBe(1);
      expect(api.countItem('empty_bucket')).toBe(1);
      for (const title of ['Empty Bucket', 'Water Bucket', 'Elementium Essence Bucket']) {
        expect(document.querySelector(`#minecraft-hotbar [title="${title}"] img`)).toBeTruthy();
      }
    });

    it('preserves inventory on misses, out-of-range or obstructed targets, and filled bucket clicks', () => {
      api.startNewWorld();
      equip(1);
      aimAt(lake, 7);
      click();
      expect(api.hotbarItems[0]).toBe('empty_bucket');
      api.camera.lookAt(lake.clone().add(new THREE.Vector3(0, 20, 0)));
      click();
      expect(api.hotbarItems[0]).toBe('empty_bucket');
      aimAt(lake);
      const block = api.spawnPlacedObject('iron_block', lake.clone().add(new THREE.Vector3(0, .35, 0)), false);
      click();
      expect(api.hotbarItems[0]).toBe('empty_bucket');
      api.minePlacedObject(block);
      aimAt(garden, -1);
      click();
      expect(api.hotbarItems[0]).toBe('empty_bucket');
      aimAt(lake.clone().add(new THREE.Vector3(2, 0, 0)));
      click();
      expect(api.hotbarItems[0]).toBe('water_bucket');
      aimAt(garden);
      click();
      expect(api.hotbarItems[0]).toBe('water_bucket');
      expect(api.countItem('elementium_essence_bucket')).toBe(0);
    });

    it('fills in place or stacks with matching contents when full and rejects a fill with no destination', () => {
      api.startNewWorld();
      api.hotbarItems.fill('stone');
      api.hotbarCounts.fill(64);
      api.inventoryItems.fill('stone');
      api.inventoryCounts.fill(64);
      equip(2);
      aimAt(lake);
      click();
      expect(api.hotbarCounts[0]).toBe(2);
      expect(api.countItem('water_bucket')).toBe(0);
      api.inventoryItems[0] = 'water_bucket';
      api.inventoryCounts[0] = 63;
      click();
      expect(api.inventoryCounts[0]).toBe(64);
      expect(api.hotbarCounts[0]).toBe(1);
      click();
      expect(api.hotbarItems[0]).toBe('water_bucket');
      expect(api.countItem('water_bucket')).toBe(65);
    });

    it('keeps ingots when the crafting output cannot fit and can use the space freed by the recipe', () => {
      api.startNewWorld();
      api.hotbarItems.fill('stone');
      api.hotbarCounts.fill(64);
      api.inventoryItems.fill('stone');
      api.inventoryCounts.fill(64);
      api.inventoryItems[0] = 'iron_ingot';
      api.inventoryCounts[0] = 4;
      api.craftItem('empty_bucket');
      expect(api.countItem('iron_ingot')).toBe(4);
      expect(api.countItem('empty_bucket')).toBe(0);
      api.inventoryCounts[0] = 3;
      api.craftItem('empty_bucket');
      expect(api.countItem('iron_ingot')).toBe(0);
      expect(api.inventoryItems[0]).toBe('empty_bucket');
    });
  });

  function expectBrickInstances(name: string, boxes: Parameters<typeof brickTiles>[0][]) {
    const mesh = api.scene.getObjectByName(name) as THREE.InstancedMesh;
    expect(mesh).toBeInstanceOf(THREE.InstancedMesh);
    const tiles = boxes.flatMap(brickTiles);
    expect(mesh.count).toBe(tiles.length);
    const matrix = new THREE.Matrix4();
    const cube = new THREE.Box3(new THREE.Vector3(-.5, -.5, -.5), new THREE.Vector3(.5, .5, .5));
    tiles.forEach((tile, i) => {
      mesh.getMatrixAt(i, matrix);
      const bounds = cube.clone().applyMatrix4(matrix);
      expect(bounds.min.toArray()).toEqual([tile.minX, tile.minY, tile.minZ].map(v => expect.closeTo(v, 3)));
      expect(bounds.max.toArray()).toEqual([tile.maxX, tile.maxY, tile.maxZ].map(v => expect.closeTo(v, 3)));
    });
  }

  it('mines individual masonry, synchronizes the removal once, and restores openings in old and new saves', () => {
    api.startNewWorld();
    const save = api.getSavedWorlds()[0];
    delete save.removedStrongholdBricks;
    api.saveWorldsList([save]);
    api.loadWorld(save.id);
    expect(api.strongholdBricks.removedIds()).toEqual([]);

    const { x, z, baseY } = api.CAPITAL;
    const targets = [
      { x: 515.5, y: api.strongholdBaseY + 1.75, z: 940, face: 938 },
      { x: x + 7, y: baseY + 1.75, z: z + 23, face: z + 20.5 }
    ];
    const sent: any[] = [];
    api.isConnected = true;
    api.connection = { open: true, send: (text: string) => sent.push(JSON.parse(text)), close() {} };
    const ids = targets.map(target => {
      api.camera.position.set(target.x, target.y, target.z);
      api.camera.lookAt(target.x, target.y, target.face);
      const tile = api.getPlacedObjectAimTarget();
      expect(tile.type).toBe('brick_block');
      const adjacent = () => api.strongholdBricks.aim(new THREE.Ray(
        new THREE.Vector3(target.x + 1, target.y, target.z), new THREE.Vector3(0, 0, -1)), 3)?.tile;
      const neighbor = adjacent();
      expect(neighbor?.id).not.toBe(tile.id);
      const initialDrops = api.droppedFoods.length;
      api.minePlacedObject(tile);
      api.minePlacedObject(tile);
      expect(api.droppedFoods.length).toBe(initialDrops + 1);
      expect(api.droppedFoods.at(-1).type).toBe('brick_block');
      expect(adjacent()).toBe(neighbor);
      expect(api.strongholdBricks.nearby(tile.pos.x, tile.pos.z, .4)).not.toContain(tile);
      const matrix = new THREE.Matrix4();
      tile.batch.getMatrixAt(tile.index, matrix);
      expect(new THREE.Vector3().setFromMatrixScale(matrix).toArray()).toEqual([0, 0, 0]);
      return tile.id;
    });
    expect(sent.filter(packet => packet.type === 'stronghold-brick-broken').map(packet => packet.id)).toEqual(ids);
    api.sendMapToPeer();
    const snapshot = sent.find(packet => packet.type === 'init-map');
    expect(snapshot.removedStrongholdBricks).toEqual(ids);
    api.loadWorld(save.id);
    expect(api.strongholdBricks.removedIds()).toEqual(ids);

    api.startNewWorld();
    expect(api.strongholdBricks.removedIds()).toEqual([]);
    api.isHost = false;
    api.handleNetworkMessage(JSON.stringify({ type: 'init-map', removedStrongholdBricks: ids }));
    expect(api.strongholdBricks.removedIds()).toEqual(ids);
    api.handleNetworkMessage(JSON.stringify({ type: 'stronghold-brick-broken', id: ids[0], minedByGuest: true }));
    expect(api.droppedFoods.filter((drop: { type: string }) => drop.type === 'brick_block')).toHaveLength(0);
  });

  it('targets a placed Brick Block before a crafting bench behind it', () => {
    api.startNewWorld();
    api.camera.position.set(100, 10, 100);
    api.camera.lookAt(100, 10, 98);
    api.spawnPlacedObject('crafting_bench', new THREE.Vector3(100, 9.5, 96));
    const brick = api.spawnPlacedObject('brick_block', new THREE.Vector3(100, 9.75, 98));
    api.hotbarItems[0] = null;
    api.isLocked = true;

    expect(api.getPlacedObjectAimTarget()).toBe(brick);
    const click = new MouseEvent('mousedown', { button: 0 });
    const overlay = document.getElementById('large-inventory-overlay')!;
    api.onWindowMouseDown(click);
    expect(overlay.style.display).not.toBe('flex');
    api.onWindowMouseUp(new MouseEvent('mouseup', { button: 0 }));
    api.minePlacedObject(brick);
    api.onWindowMouseDown(click);
    expect(overlay.style.display).toBe('flex');
  });

  it('retires loose Bricks and converts old inventory and chest stacks only once', () => {
    api.startNewWorld();
    const save = api.getSavedWorlds()[0];
    save.hotbarItems[4] = 'bricks';
    save.hotbarCounts[4] = 1;
    save.inventoryItems[0] = 'bricks';
    save.inventoryCounts[0] = 18;
    save.inventoryItems[1] = 'brick_block';
    save.inventoryCounts[1] = 7;
    const chestId = 'stronghold_third_floor_chest';
    const savedChest = save.placedObjects.find((obj: { id: string }) => obj.id === chestId);
    savedChest.chestInventoryItems[0] = 'bricks';
    savedChest.chestInventoryCounts[0] = 10;
    save.obtainedItems.push('bricks');
    api.saveWorldsList([save]);

    for (let i = 0; i < 2; i++) {
      api.loadWorld(save.id);
      const chest = api.placedObjects.find((obj: { id: string }) => obj.id === chestId);
      expect(api.hotbarItems[4]).toBe('brick_block');
      expect(api.hotbarCounts[4]).toBe(10);
      expect(api.countItem('brick_block')).toBe(10);
      expect(api.inventoryItems).not.toContain('bricks');
      expect(chest.chestInventoryItems[0]).toBe('brick_block');
      expect(chest.chestInventoryCounts[0]).toBe(2);
    }
    expect(api.getSavedWorlds()[0].obtainedItems).not.toContain('bricks');
    expect(api.adminItemTypes).toContain('brick_block');
    expect(api.adminItemTypes).not.toContain('bricks');
    expect(api.recipes.some((recipe: { id: string }) => recipe.id === 'brick_block')).toBe(false);
  });

  it('matches all eight gold recipes to their iron counterparts', () => {
    api.startNewWorld();
    type Stack = { type: string; count: number };
    const find = (id: string) => (api.recipes as { id: string; requiresBench?: boolean; inputs: Stack[]; outputs: Stack[] }[])
      .find(recipe => recipe.id === id)!;
    for (const part of ['sword', 'pickaxe', 'axe', 'shovel', 'helmet', 'chestplate', 'leggings', 'boots']) {
      const gold = find(`gold_${part}`);
      const iron = find(`iron_${part}`);
      const pieces = benchCraftLayout(gold.id);
      expect(gold.requiresBench).toBe(true);
      expect(gold.inputs).toEqual(iron.inputs.map(({ type, count }) => ({
        type: type === 'iron_ingot' ? 'gold_ingot' : type, count
      })));
      expect(gold.outputs).toEqual([{ type: gold.id, count: 1 }]);
      expect(pieces.filter(piece => piece.material === 'gold')).toHaveLength(gold.inputs.find(input => input.type === 'gold_ingot')!.count);
      expect(pieces.filter(piece => piece.material === 'stick')).toHaveLength(gold.inputs.find(input => input.type === 'sticks')?.count ?? 0);
    }
  });

  it('keeps both sides of a starter terrain seam aligned when loading a legacy saved hole', () => {
    api.startNewWorld();
    const x = 200;
    const z = -350;
    const terrain = api.scene.getObjectByName('staticTerrain') as THREE.Group;
    const readSeam = () => terrain.children.flatMap(child => {
      const { position, normal, color } = (child as THREE.Mesh).geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        if (position.getX(i) === x && position.getZ(i) === z) {
          return [{
            height: position.getY(i),
            normal: [normal.getX(i), normal.getY(i), normal.getZ(i)],
            color: [color.getX(i), color.getY(i), color.getZ(i)],
          }];
        }
      }
      return [];
    });
    const before = readSeam();
    expect(before).toHaveLength(2);
    expect(before[0]).toEqual(before[1]);

    const save = api.getSavedWorlds()[0];
    save.minedDesertHoles = ['200.0,-350.0'];
    api.saveWorldsList([save]);
    api.loadWorld(save.id);

    const after = readSeam();
    expect(after).toHaveLength(2);
    expect(after[0]).toEqual(after[1]);
    expect(after[0].height).toBeLessThan(before[0].height);
    expect(after[0].height).toBeCloseTo(api.getTerrainHeight(x, z));
  });

  it('extinguishes exposed torches in rain while shelter and caves protect them, and persists their state', () => {
    api.startNewWorld();
    const exposed = api.spawnPlacedObject('torch', new THREE.Vector3(1000, 40, 1000), false, 'torch_exposed');
    const sheltered = api.spawnPlacedObject('torch', new THREE.Vector3(1003, 40, 1000), false, 'torch_sheltered', {x: 1, y: 0, z: 0});
    api.spawnPlacedObject('stone', new THREE.Vector3(1003, 42, 1000));
    const cave = api.spawnPlacedObject('torch', new THREE.Vector3(1006, 40, 1000), false, 'torch_cave');
    cave.inCave = true;
    expect(sheltered.mesh.rotation.z).toBeCloseTo(-0.45);
    expect(exposed.mesh.getObjectByName('torchFlame').visible).toBe(true);
    api.setWeather('rain'); api.updatePlacedTorches();
    expect(exposed.torchLit).toBe(false);
    expect(exposed.mesh.getObjectByName('torchFlame').visible).toBe(false);
    expect(sheltered.torchLit).toBe(true);
    expect(cave.torchLit).toBe(true);
    api.setWeather('clear'); api.setTorchLit(exposed, true, true);
    expect(exposed.mesh.getObjectByName('torchFlame').visible).toBe(true);
    api.setTorchLit(sheltered, false, true);
    api.saveWorld(false);
    const saved = api.getSavedWorlds().at(-1).placedObjects.find((o: any) => o.id === 'torch_sheltered');
    expect(saved.torchLit).toBe(false);
    expect(saved.torchNormal).toEqual({x: 1, y: 0, z: 0});
  });

  it('aims at a wall torch, relights it on right click, and accepts peer flame updates', () => {
    api.startNewWorld();
    const wall = api.spawnPlacedObject('stone', new THREE.Vector3(0, 1000, -4));
    api.hotbarItems[0] = 'torch'; api.hotbarCounts[0] = 2;
    api.camera.position.set(0, 1000.3, 0);
    api.camera.rotation.set(0, 0, 0);
    api.camera.updateMatrixWorld(true);
    const placement = api.getTorchPlacement();
    expect(placement.normal).toEqual({x: 0, y: 0, z: 1});
    const torch = api.spawnPlacedObject('torch', placement.pos, false, 'wall_torch', placement.normal, false);
    api.camera.lookAt(torch.pos.clone().add(new THREE.Vector3(0, 0.25, 0)));
    api.camera.updateMatrixWorld(true);
    expect(api.getTorchAimTarget()).toBe(torch);
    api.hotbarItems[0] = 'torch'; api.hotbarCounts[0] = 2;
    api.isLocked = true;
    window.dispatchEvent(new MouseEvent('mousedown', {button: 2}));
    expect(torch.torchLit).toBe(true);
    expect(api.hotbarCounts[0]).toBe(2);
    api.handleNetworkMessage(JSON.stringify({type: 'torch-state', id: torch.id, lit: false}));
    expect(torch.torchLit).toBe(false);
    expect(wall).toBeDefined();
  });

  it('does not restart network timers after cleanup during the lazy PeerJS import', async () => {
    cleanup();
    vi.clearAllTimers();
    await vi.dynamicImportSettled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('renders camera-mounted hands in the scene while gripping a ladder', () => {
    api.startNewWorld();
    const camera = api.camera;
    expect(camera.parent).toBeInstanceOf(THREE.Scene);
    const hands = camera.children[0];
    expect(hands).toBeDefined();
    const feet = camera.position.y - 1.6;
    api.placedObjects.push({ type: 'ladder', pos: new THREE.Vector3(camera.position.x, feet, camera.position.z - 0.6) });
    camera.rotation.y = 0;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    api.updatePlayerPhysics(0.01);
    api.updateFirstPersonAnimations(0.01);
    const rightHand = hands.children[1];
    const leftHand = hands.children[3];
    expect(rightHand.visible && leftHand.visible).toBe(true);
    expect(rightHand.position.y).toBeGreaterThan(-0.25);
    expect(rightHand.material.depthTest).toBe(false);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA' }));
    api.updatePlayerPhysics(0.01);
    api.updateFirstPersonAnimations(0.01);
    expect(rightHand.material.depthTest).toBe(true);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyA' }));
  });

  it.each([[250, 350, 0], [300, 350, 0], [250, 400, 0], [390, 350, 0], [300, 350, 2]])(
    'a normal Space jump starts ragdoll at any mountain height (%s, %s; tower %s)', (x, z, blocks) => {
      api.startNewWorld();
      const ground = api.getTerrainHeight(x, z, false);
      for (let i = 0; i < blocks; i++) api.spawnPlacedObject('stone', new THREE.Vector3(x, ground + i * 0.9, z));
      api.camera.position.set(x, ground + blocks * 0.9 + 1.6, z);
      api.highestYSinceGrounded = api.camera.position.y;
      api.isGrounded = true;
      api.velocity.set(0, 0, 0);
      const startY = api.camera.position.y;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
      expect(api.isGrounded).toBe(false);
      expect(api.velocity.y).toBeGreaterThan(0);
      let apex = startY;
      for (let i = 0; i < 90 && !api.mountainTumble; i++) {
        api.updatePlayerPhysics(1 / 60);
        apex = Math.max(apex, api.camera.position.y);
      }
      expect(apex - startY).toBeLessThan(2); // Ordinary jump, no artificial fall distance.
      expect(api.mountainTumble).not.toBeNull();
      expect(api.recoveryTime).toBeNull();
      const startRadius = Math.hypot(x - 250, z - 350);
      for (let i = 0; i < 300 && api.mountainTumble; i++) api.updatePlayerPhysics(1 / 60);
      expect(Math.hypot(api.camera.position.x - 250, api.camera.position.z - 350)).toBeGreaterThan(startRadius + 5);
    });

  it('starts ragdoll from even a tiny mountain drop', () => {
    api.startNewWorld();
    const ground = api.getTerrainHeight(300, 350, false);
    api.camera.position.set(300, ground + 1.61, 350);
    api.highestYSinceGrounded = api.camera.position.y;
    api.isGrounded = false;
    api.velocity.set(0, -0.1, 0);
    api.updatePlayerPhysics(1 / 60);
    expect(api.mountainTumble).not.toBeNull();
    expect(api.recoveryTime).toBeNull();
  });

  it('flops the first-person arms during a tumble and restores them after respawn', () => {
    api.startNewWorld();
    api.camera.position.set(300, api.getTerrainHeight(300, 350, false) + 1.6, 350);
    api.handleFallLanding(3, true);
    api.updateFirstPersonAnimations(1 / 60);
    const hands = api.camera.children[0];
    const rightHand = hands.children[1];
    const before = rightHand.position.clone();
    expect(Math.abs(rightHand.rotation.z)).toBeGreaterThan(0.1);
    api.updatePlayerPhysics(0.1);
    api.updateFirstPersonAnimations(1 / 60);
    expect(rightHand.position.equals(before)).toBe(false);
    api.respawnPlayer(false);
    api.updateFirstPersonAnimations(1 / 60);
    expect(rightHand.rotation.z).toBe(0);
  });

  it('routes a mountain landing into tumbling instead of the old immediate blackout', () => {
    api.startNewWorld();
    api.camera.position.set(300, api.getTerrainHeight(300, 350, false) + 1.6, 350);
    api.handleFallLanding(8, true);
    expect(api.recoveryTime).toBeNull();
    expect(api.mountainTumble).not.toBeNull();
    expect(api.myHealth).toBe(100);
    for (let i = 0; i < 120; i++) api.updatePlayerPhysics(1 / 60);
    expect(api.recoveryTime).toBeNull();
    expect(api.mountainTumble).not.toBeNull();
  });

  it('never blacks out above the base from the summit or any side of the mountain', () => {
    api.startNewWorld();
    for (const [x, z] of [[250, 350], [300, 350], [200, 350], [250, 300], [250, 400]]) {
      api.respawnPlayer(false);
      api.myHealth = 10000; // Exercise the whole route independently of lethal impact damage.
      const ground = api.getTerrainHeight(x, z, false);
      api.camera.position.set(x, ground + 4.6, z);
      api.highestYSinceGrounded = ground + 7;
      api.isGrounded = false; api.velocity.set(0, -4, 0);
      let frames = 0;
      while (api.recoveryTime === null && frames++ < 12000) api.updatePlayerPhysics(1 / 60);
      expect(api.recoveryTime).not.toBeNull();
      expect(Math.hypot(api.camera.position.x - 250, api.camera.position.z - 350)).toBeGreaterThanOrEqual(165);
      expect(api.camera.position.y - 1.6).toBeLessThanOrEqual(3);
      expect(api.mountainTumble).toBeNull();
    }
  });

  it.each([[0, 70], [Math.PI / 4, 70], [Math.PI / 2, 70], [Math.PI, 70], [-Math.PI / 2, 70], [0, 1], [Math.PI, 1]])('mountain falls reach the bottom before recovery (direction %s, start radius %s)', (angle, radius) => {
    api.startNewWorld();
    const x = 250 + Math.cos(angle) * radius, z = 350 + Math.sin(angle) * radius;
    const ground = api.getTerrainHeight(x, z, false);
    api.camera.position.set(x, ground + 4.6, z);
    api.highestYSinceGrounded = ground + 7;
    api.isGrounded = false;
    api.velocity.set(0, -4, 0);
    api.updatePlayerPhysics(1 / 60);
    expect(api.mountainTumble).not.toBeNull();
    expect(api.recoveryTime).toBeNull();
    let maxImpacts = 0, minHealth = 100;
    for (let i = 0; i < 9000 && api.recoveryTime === null && api.myHealth > 0; i++) {
      api.updatePlayerPhysics(1 / 60);
      if (Math.hypot(api.camera.position.x - 250, api.camera.position.z - 350) < 165 ||
          api.getTerrainHeight(api.camera.position.x, api.camera.position.z, false) > 3) {
        expect(api.recoveryTime).toBeNull();
      }
      maxImpacts = Math.max(maxImpacts, api.mountainTumble?.impacts || 0);
      minHealth = Math.min(minHealth, api.myHealth);
    }
    expect(maxImpacts).toBeGreaterThan(1);
    expect(minHealth).toBeLessThan(100);
    expect(api.myHealth).toBeGreaterThan(0);
    expect(Math.hypot(api.camera.position.x - 250, api.camera.position.z - 350)).toBeGreaterThanOrEqual(165);
    expect(api.getTerrainHeight(api.camera.position.x, api.camera.position.z, false)).toBeLessThanOrEqual(3);
    expect(api.mountainTumble).toBeNull();
    expect(api.recoveryTime).toBe(0);
    api.updatePlayerPhysics(8);
    expect(api.recoveryTime).toBeNull();
  });

  it('mountain tumbling dies from impact health loss and resets on respawn', () => {
    api.startNewWorld();
    const ground = api.getTerrainHeight(320, 350, false);
    api.myHealth = 1;
    api.camera.position.set(320, ground + 4.6, 350);
    api.highestYSinceGrounded = ground + 30;
    api.isGrounded = false;
    api.velocity.set(0, -4, 0);
    api.updatePlayerPhysics(1 / 60);
    expect(api.myHealth).toBe(1); // A tall drop alone no longer kills.
    for (let i = 0; i < 180 && api.myHealth > 0; i++) api.updatePlayerPhysics(1 / 60);
    expect(api.myHealth).toBe(0);
    expect(api.mountainTumble).toBeNull();
    expect(api.recoveryTime).toBeNull();
    api.respawnPlayer(false);
    expect(api.myHealth).toBe(100);
    expect(api.mountainTumble).toBeNull();
  });

  it('does not tumble in moon, bouncy, freedom, caves or outside Mountain Peak', () => {
    api.startNewWorld();
    for (const [physics, mode, cave, x, z] of [
      ['moon', 'survival', false, 320, 350], ['bouncy', 'survival', false, 320, 350],
      ['normal', 'freedom', false, 320, 350], ['normal', 'survival', true, 320, 350],
      ['normal', 'survival', false, 0, 0]
    ]) {
      api.physicsMode = physics; api.currentGameMode = mode; api.playerInCave = cave;
      const ground = api.getTerrainHeight(x, z, cave);
      api.camera.position.set(x, ground + 10, z);
      api.highestYSinceGrounded = ground + 13;
      api.isGrounded = false; api.velocity.set(0, -3, 0);
      api.updatePlayerPhysics(1 / 60);
      expect(api.mountainTumble).toBeNull();
    }
  });

  it('applies fall damage before recovery and restores movement after standing', () => {
    api.startNewWorld();
    api.myHealth = 100;
    api.handleFallLanding(8, true);
    expect(api.myHealth).toBe(25);
    expect(api.recoveryTime).toBe(0);
    const initialPosition = api.camera.position.clone();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    api.updatePlayerPhysics(2);
    expect(api.camera.position.equals(initialPosition)).toBe(true);
    api.updatePlayerPhysics(6);
    expect(api.recoveryTime).toBeNull();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    api.updatePlayerPhysics(0.1);
    expect(Math.hypot(api.camera.position.x - initialPosition.x, api.camera.position.z - initialPosition.z)).toBeGreaterThan(0);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
  });

  it('honors damage exemptions independently of recovery and fatal falls', () => {
    api.startNewWorld();
    api.handleFallLanding(20, false);
    expect(api.myHealth).toBe(100);
    expect(api.recoveryTime).toBe(0);
    api.respawnPlayer(false);
    api.handleFallLanding(20.01, false);
    expect(api.myHealth).toBe(0);
    expect(document.getElementById('death-screen')!.style.display).toBe('flex');
  });

  it('does not start recovery when fall damage kills, and bouncy mode is exempt', () => {
    api.startNewWorld();
    api.handleFallLanding(10, true);
    expect(api.myHealth).toBe(0);
    expect(api.recoveryTime).toBeNull();
    api.respawnPlayer(false);
    api.physicsMode = 'bouncy';
    api.handleFallLanding(21, false);
    expect(api.myHealth).toBe(100);
    expect(api.recoveryTime).toBeNull();
  });

  it('removes a regular zombie after its corpse lifetime', () => {
    api.startNewWorld();
    api.isHost = true;
    api.gameActive = true;
    const mesh = new THREE.Group();
    for (let i = 0; i < 6; i++) mesh.add(new THREE.Object3D());
    const zombie = { id: 'corpse', type: 'zombie', mesh, isDead: true, deathTime: 0, inCave: false };
    api.zombies.push(zombie);
    api.updateZombies(29);
    expect(api.zombies).toContain(zombie);
    expect(mesh.scale.x).toBe(1);
    api.updateZombies(1);
    expect(api.zombies).not.toContain(zombie);
  });

  it('keeps every passive death for 30 seconds, then removes it from the scene and entity list', () => {
    api.startNewWorld();
    const types = ['pig', 'cow', 'sheep', 'chicken', 'turtle', 'horse'];
    const remains = types.map(type => {
      const mesh = api['create' + type[0].toUpperCase() + type.slice(1) + 'Mesh']();
      mesh.position.set(70, api.getTerrainHeight(70, 40), 40);
      api.scene.add(mesh);
      const mob = { type, mesh, isDead: true, deathTime: 0 };
      api.animals.push(mob);
      return mob;
    });
    const villager = { mesh: api.createVillagerMesh(), isDead: true, deathTime: 0 };
    api.villagers.push(villager);
    api.scene.add(villager.mesh);
    api.updateAnimals(1);
    api.updateVillagers(1);
    for (const mob of remains) {
      expect(mob.mesh.userData.pushableRagdoll).toBeDefined();
      expect(Math.abs(mob.mesh.rotation.z)).toBeGreaterThan(1);
    }
    api.updateAnimals(28);
    api.updateVillagers(28);
    expect(remains.every(mob => api.animals.includes(mob))).toBe(true);
    expect(api.villagers).toContain(villager);
    api.updateAnimals(1);
    api.updateVillagers(1);
    expect(remains.every(mob => !api.animals.includes(mob) && mob.mesh.parent === null)).toBe(true);
    expect(api.villagers).not.toContain(villager);
    expect(villager.mesh.parent).toBeNull();
  });

  it('keeps existing animal loot on actual lethal hits without duplicating drops', () => {
    api.startNewWorld();
    api.zombies.splice(0);
    api.villagers.splice(0);
    api.animals.splice(0);
    api.camera.position.set(60, 1.6, 20);
    api.camera.rotation.set(0, 0, 0);
    const cases = [
      ['pig', ['porkchop']], ['cow', ['beef', 'leather']],
      ['sheep', ['mutton', 'wool']], ['chicken', ['chicken']],
      ['turtle', ['raw_fish', 'turtle_shell']], ['horse', ['leather', 'leather', 'saddle']],
    ] as const;
    for (const [type, drops] of cases) {
      const mesh = api['create' + type[0].toUpperCase() + type.slice(1) + 'Mesh']();
      mesh.position.set(60, api.getTerrainHeight(60, 19), 19);
      const mob = { type, mesh, health: 1, isDead: false, deathTime: 0, hasSaddle: true };
      api.animals.push(mob);
      const before = api.droppedFoods.length;
      api.checkHit(2, 100, 0);
      expect(mob.isDead).toBe(true);
      expect(api.droppedFoods.slice(before).map((d: any) => d.type).sort()).toEqual([...drops].sort());
      api.updateAnimals(1 / 60);
      expect(mesh.userData.pushableRagdoll).toBeDefined();
      const after = api.droppedFoods.length;
      api.checkHit(2, 100, 0);
      expect(api.droppedFoods.length).toBe(after);
    }
  });

  it('kills mushroom mimics while retaining the crawling tree settle behavior', () => {
    api.startNewWorld();
    api.isHost = true;
    api.gameActive = true;
    const mushroom = { type: 'mimic_mushroom', mesh: api.createMimicMushroomMesh(0xd93838), health: 0, isDead: false };
    api.zombies.push(mushroom);
    api.handleMimicSettle(mushroom);
    expect(mushroom.isDead).toBe(true);
    api.updateZombies(29);
    expect(api.zombies).toContain(mushroom);
    expect(mushroom.mesh.userData.pushableRagdoll).toBeDefined();
    api.updateZombies(1);
    expect(api.zombies).not.toContain(mushroom);
    const tree = { type: 'crawling_tree', mesh: new THREE.Group(), health: 0, isDead: false };
    api.handleMimicSettle(tree);
    expect(tree.isDead).toBe(false);
    expect(tree.health).toBe(50);
  });

  it('routes every remaining hostile through pushable remains, preserves lethal-hit loot and cleans up', () => {
    api.startNewWorld(); api.isHost = true; api.gameActive = true;
    api.zombies.splice(0); api.animals.splice(0); api.villagers.splice(0);
    api.camera.position.set(100, 20, 100);
    const types = ['creeper', 'stronghold_guard', 'house_mimic'];
    const makers = ['createCreeperMesh', 'createStrongholdGuardMesh', 'createHouseMimicMesh'];
    const mobs = types.map((type, i) => {
      const mesh = api[makers[i]]();
      mesh.position.set(60 + i * 10, api.getTerrainHeight(60 + i * 10, 20), 20);
      api.scene.add(mesh);
      const mob = { id: type, type, mesh, health: 1, isDead: false, ry: 0 };
      api.zombies.push(mob);
      return mob;
    });
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.8);
    const before = api.droppedFoods.length;
    mobs.forEach(mob => api.handleNetworkMessage(JSON.stringify({ type: 'damage-zombie', id: mob.id, damage: 100, kx: 0, kz: 0 })));
    expect(api.droppedFoods.slice(before).map((d: any) => d.type)).toEqual(['gunpowder', 'gunpowder']);
    random.mockRestore();
    expect(mobs.every(m => m.isDead)).toBe(true);
    for (let i = 0; i < 120; i++) api.updateZombies(1 / 60);
    for (const mob of mobs) {
      expect(mob.mesh.userData.pushableRagdoll).toBeDefined();
      expect(new THREE.Box3().setFromObject(mob.mesh).min.y).toBeGreaterThanOrEqual(api.getTerrainHeight(mob.mesh.position.x, mob.mesh.position.z) - 0.1);
    }
    api.clearZombies();
    expect(mobs.every(m => api.zombies.includes(m))).toBe(true);
    api.updateZombies(27);
    expect(mobs.every(m => api.zombies.includes(m))).toBe(true);
    api.updateZombies(1.01);
    expect(mobs.every(m => !api.zombies.includes(m) && !m.mesh.parent)).toBe(true);
  });

  it('leaves a pushable creeper body after its explosion without duplicating combat loot', () => {
    api.startNewWorld(); api.isHost = true; api.gameActive = true;
    api.zombies.splice(0); api.animals.splice(0); api.villagers.splice(0);
    const mesh = api.createCreeperMesh(); mesh.position.set(60, api.getTerrainHeight(60, 20), 20); api.scene.add(mesh);
    const creeper = { id: 'exploding', type: 'creeper', mesh, health: 20, isDead: false, ry: 0,
      isHissing: true, hissStartTime: Date.now() - 2100, burnTime: 0 };
    api.zombies.push(creeper); api.camera.position.copy(mesh.position).add(new THREE.Vector3(0, 1.6, 1.5));
    api.myHealth = 1000;
    const before = api.droppedFoods.filter((d: any) => d.type === 'gunpowder').length;
    api.updateZombies(1 / 60);
    expect(creeper.isDead).toBe(true); expect(api.zombies).toContain(creeper);
    api.updateZombies(1 / 60);
    expect(mesh.userData.pushableRagdoll).toBeDefined(); expect(mesh.scale.x).toBe(1);
    expect(api.droppedFoods.filter((d: any) => d.type === 'gunpowder')).toHaveLength(before);
    api.updateZombies(30);
    expect(mesh.parent).toBeNull(); expect(api.zombies).not.toContain(creeper);
  });

  it('keeps bee, cactus snake and chunk mimic bodies for 30 seconds and cleans all scene roots', () => {
    api.startNewWorld(); api.isHost = true; api.gameActive = true;
    api.bees.splice(0); api.cactusSnakes.splice(0); api.animals.splice(0);
    api.camera.position.set(100, 20, 100);
    const bee = { id: 'dead-bee', mesh: api.createBeeMesh(), hp: 0, pos: new THREE.Vector3(60, 4, 20) };
    bee.mesh.position.copy(bee.pos); api.scene.add(bee.mesh); api.bees.push(bee);
    const cactus = new THREE.Group(); cactus.position.set(65, api.getTerrainHeight(65, 20), 20);
    api.createCactusSnake(cactus, new THREE.MeshStandardMaterial());
    const snake = api.cactusSnakes[0]; api.hurtCactusSnake(snake, 100);
    const mimic = api.createChunkMimic({ id: 'dead-chunk', x: 70, y: 3, z: 20, width: 3, depth: 4, color: 0x558750, phase: 'standing', extension: 1 });
    mimic.isDead = true; mimic.health = 0;
    const tick = (dt: number) => { api.updateBees(dt); api.updateCactusSnakes(dt); api.updateAnimals(dt); };
    for (let i = 0; i < 120; i++) tick(1 / 60);
    for (const mesh of [bee.mesh, snake.mesh, mimic.mesh]) expect(mesh.userData.pushableRagdoll).toBeDefined();
    expect(snake.neck.parent).toBeNull();
    expect(api.serializeChunkMimics()).toHaveLength(0); // Saves still exclude dead mobs.
    expect(api.serializeChunkMimics(true)[0].remains).toBeDefined();
    tick(27);
    expect([bee.mesh, snake.mesh, mimic.mesh].every(m => m.parent === api.scene)).toBe(true);
    tick(1.01);
    expect([bee.mesh, snake.mesh, mimic.mesh].every(m => m.parent === null)).toBe(true);
    expect(api.bees).not.toContain(bee); expect(api.cactusSnakes).not.toContain(snake); expect(api.animals).not.toContain(mimic);
  });

  it('preserves the leviathan fall and crash before its full-size pushable 30-second body', () => {
    api.startNewWorld(); api.gameActive = true; api.isHost = true;
    const lev = api.crystalLeviathans[0];
    lev.pos.set(60, api.getTerrainHeight(60, 20) + 9, 20); lev.mesh.position.copy(lev.pos);
    api.killCrystalLeviathan(lev);
    expect(lev.state).toBe('falling');
    for (let i = 0; i < 120 && lev.state === 'falling'; i++) api.updateCrystalLeviathans(1 / 60);
    expect(lev.state).toBe('crashed');
    expect(lev.mesh.userData.pushableRagdoll).toBeUndefined();
    for (let i = 0; i < 74; i++) api.updateCrystalLeviathans(1 / 60);
    expect(lev.state).toBe('dead');
    expect(lev.mesh.userData.pushableRagdoll).toBeDefined();
    expect(lev.mesh.scale.toArray()).toEqual([2.5, 2.5, 2.5]);
    api.updateCrystalLeviathans(28);
    expect(lev.mesh.parent).toBe(api.scene);
    api.updateCrystalLeviathans(2);
    expect(lev.mesh.parent).toBeNull(); expect(api.crystalLeviathans).not.toContain(lev);
  });

  it.each([0, 4, 8])('guard joints, dropped equipment and cleanup settle on stronghold floor +%s', (height) => {
    api.startNewWorld(); api.gameActive = true; api.isHost = true;
    api.zombies.splice(0); api.camera.position.set(550, 30, 950);
    const floor = api.getTerrainHeight(520, 930) + height;
    const mesh = api.createStrongholdGuardMesh(); mesh.position.set(520, floor, 930);
    // Exercise sword selection as well as the normal spear selection.
    mesh.userData.spearGroup.visible = height !== 4;
    mesh.userData.swordGroup.visible = height === 4;
    const mob = { id: 'floor-guard', type: 'stronghold_guard', mesh, health: 1, isDead: false, deathTime: 0, ry: 0, levelY: floor };
    api.zombies.push(mob); api.scene.add(mesh);
    api.handleNetworkMessage(JSON.stringify({ type: 'damage-zombie', id: mob.id, damage: 100, kx: 0, kz: 0 }));
    expect(mob.isDead).toBe(true);
    for (let i = 0; i < 300; i++) api.updateZombies(1 / 60);
    const state = mesh.userData.guardRagdoll;
    expect(state).toBeDefined();
    expect(mesh.children.filter((p: any) => p.name === 'guard-lower-limb')).toHaveLength(4);
    const body = mesh.children.slice(0, 6);
    const bounds = (objects: any[]) => {
      const box = new THREE.Box3();
      mesh.updateWorldMatrix(true, true);
      objects.forEach(o => box.union(new THREE.Box3().setFromObject(o)));
      return box;
    };
    const b = bounds(body);
    expect(b.min.y).toBeGreaterThanOrEqual(floor - 0.015);
    expect(b.min.y).toBeLessThan(floor + 0.1);
    expect(b.max.y).toBeLessThan(floor + 0.9);
    for (const name of ['shield', height === 4 ? 'swordGroup' : 'spearGroup']) {
      const equipment = mesh.userData[name];
      expect(equipment.parent).toBe(mesh);
      const e = bounds([equipment]);
      expect(e.min.y).toBeGreaterThanOrEqual(floor - 0.015);
      expect(e.min.y).toBeLessThan(floor + 0.1);
      expect(e.max.y).toBeLessThan(floor + 0.65);
    }
    for (const link of state.links.filter((l: any) => !l.minimum)) {
      expect(Math.abs(state.points[link.a].p.distanceTo(state.points[link.b].p) - link.length)).toBeLessThan(0.06);
    }
    const settled = state.points.map((p: any) => p.p.clone());
    for (let i = 0; i < 60; i++) api.updateZombies(1 / 60);
    expect(Math.max(...state.points.map((p: any, i: number) => p.p.distanceTo(settled[i])))).toBeLessThan(0.08);
    const rootBefore = mesh.position.clone();
    api.camera.position.set(mesh.position.x - 0.3, floor - 4 + 1.6, mesh.position.z);
    for (let i = 0; i < 30; i++) api.updateZombies(1 / 60);
    expect(mesh.position.distanceTo(rootBefore)).toBeLessThan(0.08);
    mob.deathTime = 29.99;
    api.updateZombies(0.02);
    expect(mesh.parent).toBeNull(); expect(api.zombies).not.toContain(mob);
    expect(mesh.userData.shield.parent).toBe(mesh);
  });

  it('replicates hostile and bee body transforms, including guest contact and removal', () => {
    api.startNewWorld(); api.gameActive = true; api.isHost = true;
    api.zombies.splice(0); api.bees.splice(0);
    const mesh = api.createStrongholdGuardMesh(); mesh.position.set(60, api.getTerrainHeight(60, 20), 20); api.scene.add(mesh);
    const mob = { id: 'sync-guard', type: 'stronghold_guard', mesh, isDead: true, health: 0, ry: 0 };
    api.zombies.push(mob);
    for (let i = 0; i < 120; i++) api.updateZombies(1 / 60);
    const bodyBounds = new THREE.Box3().setFromPoints(mesh.userData.guardRagdoll.points.slice(0, 13).map((p: any) => p.p));
    const center = bodyBounds.getCenter(new THREE.Vector3());
    const guest = new THREE.Group(); guest.position.set(center.x - 0.2, api.getTerrainHeight(center.x, center.z), center.z);
    api.opponentGroup = guest; api.isConnected = true;
    api.camera.position.set(100, 20, 100);
    const before = mesh.position.x;
    const packets: any[] = []; api.connection = { open: true, send: (packet: string) => packets.push(JSON.parse(packet)) };
    for (let i = 0; i < 30; i++) api.updateZombies(1 / 60);
    expect(mesh.position.x).toBeGreaterThan(before + 0.1);
    // Force a fresh host packet after contact.
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 1000);
    api.updateZombies(0);
    const packet = packets.filter(p => p.type === 'zombies-sync').at(-1);
    api.isHost = false; api.handleNetworkMessage(JSON.stringify(packet));
    const remote = api.clientZombies.get(mob.id);
    expect(remote.position.toArray()).toEqual(mesh.position.toArray());
    expect(remote.rotation.toArray()).toEqual(mesh.rotation.toArray());
    expect(captureRemainsPose(remote)).toEqual(captureRemainsPose(mesh));
    expect(remote.userData.shield.parent).toBe(remote);
    expect(remote.userData.spearGroup.parent).toBe(remote);
    api.handleNetworkMessage(JSON.stringify({ type: 'zombies-clear' }));
    expect(api.clientZombies.get(mob.id)).toBe(remote);
    api.handleNetworkMessage(JSON.stringify({ type: 'zombies-sync', zombies: [] }));
    expect(remote.parent).toBeNull();
    const beeMesh = api.createBeeMesh(); beeMesh.position.set(60, 2, 20); api.scene.add(beeMesh);
    api.bees.push({ id: 'sync-bee', mesh: beeMesh, pos: beeMesh.position.clone(), hp: 0 });
    api.isHost = true; api.updateBees(0.2);
    const beePacket = packets.filter(p => p.type === 'bees-sync').at(-1);
    api.isHost = false; api.handleNetworkMessage(JSON.stringify(beePacket));
    expect(captureRemainsPose(api.clientBees.get('sync-bee'))).toEqual(captureRemainsPose(beeMesh));
    api.handleNetworkMessage(JSON.stringify({ type: 'bees-sync', bees: [] }));
    expect(api.clientBees.size).toBe(0);
  });

  it('replicates special nested poses and tombstones without client-side re-simulation', () => {
    api.startNewWorld(); api.gameActive = true; api.isHost = true;
    const snake = api.cactusSnakes[0];
    api.updateCactusSnakes(1 / 60); // A retracted neck has hidden segments with zero length.
    api.hurtCactusSnake(snake, 100); api.updateCactusSnakes(0.2);
    snake.mesh.traverse((part: any) => expect([...part.position.toArray(), ...part.quaternion.toArray(), ...part.scale.toArray()].every(Number.isFinite)).toBe(true));
    const lev = api.crystalLeviathans[0]; lev.state = 'dead'; lev.hp = 0; lev.type = 'crystal_leviathan';
    api.updateCrystalLeviathans(0.2);
    const mimic = api.animals.find((a: any) => a.type === 'chunk_mimic'); mimic.isDead = true;
    api.updateAnimals(0.2);
    const chunkPacket = { type: 'chunk-sync', mimics: api.serializeChunkMimics(true) };
    const packets: any[] = []; api.connection = { open: true, send: (p: string) => packets.push(JSON.parse(p)) }; api.isConnected = true;
    api.syncSpecialRemains();
    const packet = packets.find(p => p.type === 'special-remains-sync');
    const levPose = JSON.parse(JSON.stringify(captureRemainsPose(lev.mesh))), snakePose = JSON.parse(JSON.stringify(captureRemainsPose(snake.mesh))), mimicPose = JSON.parse(JSON.stringify(captureRemainsPose(mimic.mesh)));
    lev.mesh.position.y += 50; snake.mesh.position.y += 50; mimic.mesh.position.y += 50;
    api.isHost = false;
    api.handleNetworkMessage(JSON.stringify(packet)); api.handleNetworkMessage(JSON.stringify(chunkPacket));
    expect(captureRemainsPose(lev.mesh)).toEqual(levPose); expect(captureRemainsPose(snake.mesh)).toEqual(snakePose); expect(captureRemainsPose(mimic.mesh)).toEqual(mimicPose);
    api.updateCrystalLeviathans(1); api.updateCactusSnakes(1); api.updateAnimals(1);
    expect(captureRemainsPose(lev.mesh)).toEqual(levPose); expect(captureRemainsPose(snake.mesh)).toEqual(snakePose); expect(captureRemainsPose(mimic.mesh)).toEqual(mimicPose);
    api.isHost = true; api.updateCrystalLeviathans(30); api.updateCactusSnakes(30); api.updateAnimals(30);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 1000); api.syncSpecialRemains();
    const removed = packets.at(-1);
    expect(removed.snakes).toContainEqual({ id: snake.id, removed: true });
    expect(removed.leviathans).toContainEqual({ id: lev.id, removed: true });
    // Recreate client entities to exercise the actual removal handler.
    api.createCactusSnake(new THREE.Group(), new THREE.MeshStandardMaterial());
    const clientSnake = api.cactusSnakes.at(-1); clientSnake.id = snake.id;
    api.crystalLeviathans.push(lev); api.scene.add(lev.mesh);
    api.isHost = false; api.handleNetworkMessage(JSON.stringify(removed));
    expect(clientSnake.head.parent).toBeNull(); expect(clientSnake.neck.parent).toBeNull();
    expect(api.crystalLeviathans).not.toContain(lev); expect(api.cactusSnakes).not.toContain(clientSnake);
  });

  it('requires a separate confirmation and deletes only the selected world', () => {
    api.saveWorldsList([
      { id: 'first', worldName: 'First World', mpCode: 'FIRST' },
      { id: 'second', worldName: 'Second World', mpCode: 'SECOND' },
    ]);
    document.getElementById('btn-open-lobby')!.click();
    const deleteButton = document.querySelector<HTMLButtonElement>('.btn-save-delete')!;
    const dialog = document.getElementById('delete-world-confirmation')!;
    const yes = document.getElementById('delete-world-yes')!;
    deleteButton.click();
    deleteButton.click();
    expect(dialog.style.display).toBe('flex');
    expect(document.getElementById('delete-world-name')!.textContent).toBe('First World');
    yes.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }));
    expect(api.getSavedWorlds()).toHaveLength(2);
    document.getElementById('delete-world-no')!.click();
    expect(dialog.style.display).toBe('none');
    expect(api.getSavedWorlds()).toHaveLength(2);
    deleteButton.click();
    yes.click();
    yes.click();
    expect(dialog.style.display).toBe('none');
    expect(api.getSavedWorlds().map((save: any) => save.id)).toEqual(['second']);
    expect(document.querySelectorAll('.save-item')).toHaveLength(1);
  });

  it('renames a selected saved world without changing its other data', () => {
    const original = { id: 'first', worldName: 'First', mpCode: 'FIRST', inventoryCounts: [7], placedObjects: [{ type: 'chest', x: 4 }], date: 'yesterday' };
    const other = { id: 'second', worldName: 'Second', mpCode: 'SECOND' };
    api.saveWorldsList([original, other]);
    document.getElementById('btn-open-lobby')!.click();
    document.querySelector<HTMLButtonElement>('.btn-save-rename')!.click();
    const input = document.getElementById('rename-world-input') as HTMLInputElement;
    input.value = '   ';
    document.getElementById('rename-world-form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(document.getElementById('rename-world-error')!.textContent).toBe('Enter a world name.');
    expect(api.getSavedWorlds()).toEqual([original, other]);
    input.value = '  New Name  ';
    document.getElementById('rename-world-form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(api.getSavedWorlds()).toEqual([{ ...original, worldName: 'New Name' }, other]);
    expect(document.querySelector('.save-name')!.textContent).toBe('New Name');
    api.loadWorld('first');
    expect(api.currentWorldName).toBe('New Name');
  });

  it('persists an in-game rename through a later save and reload', () => {
    api.startNewWorld();
    const before = api.getSavedWorlds()[0];
    document.getElementById('btn-pause-settings')!.click();
    document.getElementById('btn-ingame-rename-world')!.click();
    (document.getElementById('rename-world-input') as HTMLInputElement).value = 'Home Base';
    document.getElementById('rename-world-form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(api.currentWorldName).toBe('Home Base');
    expect(api.getSavedWorlds()[0]).toEqual({ ...before, worldName: 'Home Base' });
    api.saveWorld(false);
    api.loadWorld(before.id);
    expect(api.currentWorldName).toBe('Home Base');
    expect(api.getSavedWorlds()[0].id).toBe(before.id);
    expect(api.getSavedWorlds()[0].mpCode).toBe(before.mpCode);
  });

  it('cancels a rename without changing the world', () => {
    api.saveWorldsList([{ id: 'first', worldName: 'First', mpCode: 'FIRST' }]);
    document.getElementById('btn-open-lobby')!.click();
    document.querySelector<HTMLButtonElement>('.btn-save-rename')!.click();
    (document.getElementById('rename-world-input') as HTMLInputElement).value = 'Discarded';
    document.getElementById('rename-world-cancel')!.click();
    expect(api.getSavedWorlds()[0].worldName).toBe('First');
  });

  it('builds the same lit wall torches in new, legacy, and guest worlds', () => {
    const checkTorches = () => {
      const building = api.scene.getObjectByName('stronghold');
      const torches = building.children.filter((child: any) => child.name.startsWith('strongholdWallTorch_'));
      expect(torches).toHaveLength(6);
      for (const [index, torch] of torches.entries()) {
        expect(torch.position.toArray()).toEqual([index % 2 ? 524 : 516, api.strongholdBaseY + Math.floor(index / 2) * 4 + 1.7, 923.02]);
        const flame = torch.getObjectByName('torchFlame');
        expect(flame.visible).toBe(true);
        expect(flame.children.some((child: any) => child.isPointLight && child.color.getHex() === 0xffa23b)).toBe(true);
      }
    };
    api.startNewWorld();
    checkTorches();
    api.saveWorldsList([{ id: 'legacy-torches', worldName: 'Old world', mpCode: 'OLD', placedObjects: [] }]);
    api.loadWorld('legacy-torches');
    checkTorches();
    api.isHost = false;
    api.loadWorld('legacy-torches');
    api.setWeather('rain');
    api.updatePlacedTorches();
    checkTorches();
  });

  describe('two-floor stronghold chest generation', () => {
    it('rolls each new chest independently and fills at least five occupied slots', () => {
      const lootRoll = vi.spyOn(strongholdLoot, 'rollStrongholdLoot');
      api.startNewWorld();
      expect(lootRoll).toHaveBeenCalledTimes(4); // Two regular and two capital chests.
      const chests = api.placedObjects.filter((o: any) => o.id.startsWith('stronghold_'));
      expect(chests).toHaveLength(2);
      for (const chest of chests) {
        expect(chest.chestInventoryItems.filter(Boolean).length).toBeGreaterThanOrEqual(5);
        expect(chest.chestInventoryCounts.filter((n: number) => n > 0).length).toBeGreaterThanOrEqual(5);
      }
      expect(chests[0].chestInventoryItems).not.toBe(chests[1].chestInventoryItems);
      api.ensureStrongholdChest();
      api.loadWorld(api.getSavedWorlds()[0].id);
      expect(lootRoll).toHaveBeenCalledTimes(4);
    });

    it.each([true, false])('preserves legacy third-floor contents with generation flag %s', generated => {
      const items = new Array(27).fill(null); items[8] = 'iron_ingot';
      const counts = new Array(27).fill(0); counts[8] = 3;
      const durability = new Array(27).fill(null);
      api.saveWorldsList([{
        id: 'legacy', worldName: 'Old world', mpCode: 'OLD', strongholdChestGenerated: generated,
        placedObjects: [{ id: 'stronghold_third_floor_chest', type: 'chest', x: 524,
          y: api.strongholdBaseY + 8, z: 934, chestInventoryItems: items,
          chestInventoryCounts: counts, chestInventoryDurability: durability }]
      }]);
      const lootRoll = vi.spyOn(strongholdLoot, 'rollStrongholdLoot');
      api.loadWorld('legacy');
      api.loadWorld('legacy');
      expect(lootRoll).toHaveBeenCalledTimes(3); // The second-floor chest and two capital chests.
      const saved = api.getSavedWorlds()[0];
      const third = saved.placedObjects.find((o: any) => o.id === 'stronghold_third_floor_chest');
      expect(third.chestInventoryItems).toEqual(items);
      expect(third.chestInventoryCounts).toEqual(counts);
      expect(third.chestInventoryDurability).toEqual(durability);
      const second = saved.placedObjects.filter((o: any) => o.id === 'stronghold_second_floor_chest');
      expect(second).toHaveLength(1);
      expect(second[0].chestInventoryItems.filter(Boolean).length).toBeGreaterThanOrEqual(5);
    });

    it('keeps an empty legacy third-floor chest empty during migration', () => {
      api.saveWorldsList([{ id: 'legacy', worldName: 'Old world', mpCode: 'OLD',
        strongholdChestGenerated: true, placedObjects: [{ id: 'stronghold_third_floor_chest',
          type: 'chest', x: 524, y: api.strongholdBaseY + 8, z: 934,
          chestInventoryItems: new Array(27).fill(null), chestInventoryCounts: new Array(27).fill(0) }]
      }]);
      api.loadWorld('legacy');
      api.loadWorld('legacy');
      const third = api.placedObjects.find((o: any) => o.id === 'stronghold_third_floor_chest');
      expect(third.chestInventoryItems.every((item: any) => item === null)).toBe(true);
      expect(api.placedObjects.filter((o: any) => o.id === 'stronghold_second_floor_chest')).toHaveLength(1);
    });

    it('adds only the second-floor chest when the legacy third-floor chest was removed', () => {
      api.saveWorldsList([{ id: 'legacy', worldName: 'Old world', mpCode: 'OLD',
        strongholdChestGenerated: true, placedObjects: [] }]);
      api.loadWorld('legacy');
      expect(api.placedObjects.some((o: any) => o.id === 'stronghold_third_floor_chest')).toBe(false);
      expect(api.placedObjects.filter((o: any) => o.id === 'stronghold_second_floor_chest')).toHaveLength(1);
    });
  });

  describe.each([2, 3])('stronghold floor %s chest', floor => {
    const chestId = floor === 3 ? 'stronghold_third_floor_chest' : 'stronghold_second_floor_chest';
    const getChest = () => api.placedObjects.find((o: any) => o.id === chestId);

    it('places one accessible chest with initialized loot and durability', () => {
      vi.spyOn(strongholdLoot, 'rollStrongholdLoot').mockReturnValue([
        { type: 'iron_sword', count: 1 }, { type: 'stone_axe', count: 1 },
        { type: 'brick_block', count: 1 }, { type: 'shield', count: 1 },
        { type: 'iron_ingot', count: 7 }, { type: 'elementium_ore', count: 1 }
      ]);
      api.startNewWorld();
      const chest = getChest();
      expect(chest.pos.toArray()).toEqual([524, api.strongholdBaseY + (floor - 1) * 4, 934]);
      expect(chest.inCave).toBe(false);
      expect(chest.chestInventoryItems.slice(0, 6)).toEqual(['iron_sword', 'stone_axe', 'brick_block', 'shield', 'iron_ingot', 'elementium_ore']);
      expect(chest.chestInventoryCounts.slice(0, 6)).toEqual([1, 1, 1, 1, 7, 1]);
      expect(chest.chestInventoryDurability[0]).toBeGreaterThan(0);
      expect(chest.chestInventoryDurability[1]).toBeGreaterThan(0);
      api.camera.position.set(524, chest.pos.y + 1.6, 936.5);
      api.camera.lookAt(524, chest.pos.y + 0.45, 934);
      expect(api.getChestAimTarget()).toBe(chest);
      api.ensureStrongholdChest();
      expect(api.placedObjects.filter((o: any) => o.id === chestId)).toHaveLength(1);
      api.physicsMode = 'moon';
      api.updateFloatingBlocks(1);
      expect(chest.pos.y).toBe(api.strongholdBaseY + (floor - 1) * 4);
    });

    it('migrates an old world once and immediately persists the rolled contents', () => {
      api.saveWorldsList([{ id: 'legacy', worldName: 'Old world', mpCode: 'OLD' }]);
      api.loadWorld('legacy');
      const saved = api.getSavedWorlds()[0];
      expect(saved.strongholdChestGenerated).toBe(true);
      expect(saved.strongholdSecondFloorChestGenerated).toBe(true);
      const contents = JSON.stringify(getChest().chestInventoryItems);
      api.loadWorld('legacy');
      expect(JSON.stringify(getChest().chestInventoryItems)).toBe(contents);
      expect(api.placedObjects.filter((o: any) => o.id === chestId)).toHaveLength(1);
    });

    it('transfers loot both ways and preserves partially looted and empty contents on reload', () => {
      vi.spyOn(strongholdLoot, 'rollStrongholdLoot').mockReturnValue([
        { type: 'iron_sword', count: 1 }, { type: 'stone_axe', count: 1 },
        { type: 'brick_block', count: 1 }, { type: 'shield', count: 1 },
        { type: 'iron_ingot', count: 7 }, { type: 'elementium_ore', count: 1 }
      ]);
      api.startNewWorld();
      const id = api.getSavedWorlds()[0].id;
      api.openChestUI(getChest());
      api.onChestSlotClick(2);
      api.onChestInventoryClick('inventory', 0);
      expect(api.inventoryItems[0]).toBe('brick_block');
      expect(api.inventoryCounts[0]).toBe(1);
      api.closeChestUI();
      api.loadWorld(id);
      expect(getChest().chestInventoryItems[2]).toBe(null);
      expect(api.inventoryItems[0]).toBe('brick_block');
      api.openChestUI(getChest());
      api.onChestInventoryClick('inventory', 0);
      api.onChestSlotClick(2);
      expect(getChest().chestInventoryCounts[2]).toBe(1);
      for (let i = 0; i < 6; i++) {
        api.onChestSlotClick(i);
        api.onChestInventoryClick('inventory', i);
      }
      api.closeChestUI();
      api.loadWorld(id);
      expect(getChest().chestInventoryItems.every((x: any) => x === null)).toBe(true);
      expect(api.inventoryItems.slice(0, 6)).toEqual(['iron_sword', 'stone_axe', 'brick_block', 'shield', 'iron_ingot', 'elementium_ore']);
      // Breaking/removing the chest must not regenerate it.
      api.placedObjects.splice(api.placedObjects.indexOf(getChest()), 1);
      api.saveWorld(false);
      api.loadWorld(id);
      expect(getChest()).toBeUndefined();
      expect(api.ensureStrongholdChest()).toBe(false);
    });

    it('saves loot held on the cursor when leaving with the chest open', () => {
      vi.spyOn(strongholdLoot, 'rollStrongholdLoot').mockReturnValue([{ type: 'elementium_ore', count: 1 }]);
      api.startNewWorld();
      const id = api.getSavedWorlds()[0].id;
      api.openChestUI(getChest());
      api.onChestSlotClick(0);
      api.autoSaveAndExit(true);
      api.loadWorld(id);
      expect(getChest().chestInventoryItems[0]).toBe(null);
      expect(api.countItem('elementium_ore')).toBe(1);
    });

    it('denies simultaneous access while another player holds the chest', () => {
      api.startNewWorld();
      const send = vi.fn();
      api.connection = { open: true, send, close() {} };
      api.isConnected = true;
      api.openChestUI(getChest());
      api.handleNetworkMessage(JSON.stringify({ type: 'chest-open-request', id: chestId }));
      expect(JSON.parse(send.mock.calls.at(-1)![0]).type).toBe('chest-open-denied');
      api.closeChestUI();
      api.handleNetworkMessage(JSON.stringify({ type: 'chest-open-request', id: chestId }));
      expect(JSON.parse(send.mock.calls.at(-1)![0]).type).toBe('chest-open-granted');
      api.openChestUI(getChest());
      expect(document.getElementById('chest-overlay')!.style.display).toBe('none');
      api.handleNetworkMessage(JSON.stringify({ type: 'chest-close', id: chestId }));
      api.openChestUI(getChest());
      expect(document.getElementById('chest-overlay')!.style.display).toBe('flex');
    });

    it('never rerolls an initially empty chest and rolls separately for a new world', () => {
      const lootRoll = vi.spyOn(strongholdLoot, 'rollStrongholdLoot').mockReturnValue([]);
      api.startNewWorld();
      const id = api.getSavedWorlds()[0].id;
      expect(getChest().chestInventoryItems.every((x: any) => x === null)).toBe(true);
      lootRoll.mockReturnValue([{ type: 'iron_sword', count: 1 }]);
      api.loadWorld(id);
      expect(getChest().chestInventoryItems.every((x: any) => x === null)).toBe(true);
      api.startNewWorld();
      expect(getChest().chestInventoryItems[0]).toBe('iron_sword');
    });

    it('sends stable chest IDs and contents in the map and synchronizes slot changes', () => {
      vi.spyOn(strongholdLoot, 'rollStrongholdLoot').mockReturnValue([
        { type: 'iron_sword', count: 1 }, { type: 'stone_axe', count: 1 },
        { type: 'brick_block', count: 1 }, { type: 'shield', count: 1 },
        { type: 'iron_ingot', count: 7 }, { type: 'elementium_ore', count: 1 }
      ]);
      api.startNewWorld();
      const send = vi.fn();
      api.connection = { open: true, send, close() {} };
      api.isConnected = true;
      api.sendMapToPeer(-78, -78, []);
      const snapshot = send.mock.calls.map((call: any) => JSON.parse(call[0])).find((msg: any) => msg.type === 'init-map');
      expect(snapshot.strongholdChestGenerated).toBe(true);
      expect(snapshot.strongholdSecondFloorChestGenerated).toBe(true);
      expect(snapshot.placedObjects.find((o: any) => o.id === chestId).chestInventoryItems[5]).toBe('elementium_ore');
      api.isHost = false;
      api.handleNetworkMessage(JSON.stringify(snapshot));
      expect(api.ensureStrongholdChest()).toBe(false);
      api.isHost = true;
      api.handleNetworkMessage(JSON.stringify({ type: 'chest-open-request', id: chestId }));
      const grant = send.mock.calls.map((call: any) => JSON.parse(call[0])).find((msg: any) => msg.type === 'chest-open-granted');
      api.isHost = false;
      api.openChestUI(getChest());
      api.handleNetworkMessage(JSON.stringify(grant));
      api.onChestSlotClick(5);
      api.onChestInventoryClick('inventory', 0);
      const update = send.mock.calls.map((call: any) => JSON.parse(call[0])).find((msg: any) => msg.type === 'chest-contents');
      expect(update.id).toBe(chestId);
      expect(update.items[5]).toBe(null);
      api.closeChestUI();
      api.isHost = true;
      api.handleNetworkMessage(JSON.stringify(update));
      expect(getChest().chestInventoryItems[5]).toBe(null);
      expect(api.getSavedWorlds()[0].placedObjects.find((o: any) => o.id === chestId).chestInventoryItems[5]).toBe(null);
    });
  });

  // ----------------------------------------------------
  // Feature Group 1: Initialization & World Creation
  // ----------------------------------------------------
  describe('Game Initialization & Starting World', () => {
    it('keeps new worlds independent when created in the same millisecond', () => {
      const now = vi.spyOn(Date, 'now').mockReturnValue(123456789);
      try {
        api.startNewWorld();
        const first = api.getSavedWorlds()[0];
        first.armorItems = { helmet: 'iron_helmet', chestplate: null, leggings: null, gauntlets: null, boots: null };
        first.minedStoneCoords = ['1.0,2.0'];
        api.saveWorldsList([first]);
        api.loadWorld(first.id);
        api.startNewWorld();
        const saves = api.getSavedWorlds();
        expect(saves).toHaveLength(2);
        expect(saves[1].id).not.toBe(first.id);
        expect(saves[1].armorItems.helmet).toBeNull();
        expect(saves[1].minedStoneCoords).toEqual([]);
        api.loadWorld(first.id);
        api.saveWorld(false);
        expect(api.getSavedWorlds().find((world: any) => world.id === first.id).armorItems.helmet).toBe('iron_helmet');
      } finally {
        now.mockRestore();
      }
    });
    it('should initialize with correct default state', () => {
      expect(api).toBeDefined();
      expect(api.myHealth).toBe(100);
      expect(api.hunger).toBe(100);
      expect(api.gameActive).toBe(false);
    });

    it('should successfully start a new world with settings', () => {
      const nameInput = document.getElementById('setting-world-name') as HTMLInputElement;
      if (nameInput) nameInput.value = 'My Voxel Haven';

      api.startNewWorld();

      expect(api.gameActive).toBe(true);
      expect(api.currentWorldName).toBe('My Voxel Haven');
      expect(api.myHealth).toBe(100);
    });

    it('should start game directly when clicking enter game button on title screen', () => {
      const btnEnterGame = document.getElementById('btn-enter-game');
      expect(btnEnterGame).toBeDefined();
      
      btnEnterGame?.click();

      expect(api.gameActive).toBe(true);
      const hud = document.getElementById('hud');
      expect(hud?.style.display).toBe('flex');
    });

    it('should start game directly when clicking quick play button on lobby screen', () => {
      const btnQuickPlay = document.getElementById('btn-quick-play');
      expect(btnQuickPlay).toBeDefined();
      
      btnQuickPlay?.click();

      expect(api.gameActive).toBe(true);
      const hud = document.getElementById('hud');
      expect(hud?.style.display).toBe('flex');
    });
  });

  describe('Chunk mimics', () => {
    it('spawns concealed with a fitted opening and a flush top', () => {
      api.startNewWorld();
      const mimics = api.animals.filter((a: any) => a.type === 'chunk_mimic');
      expect(mimics).toHaveLength(7);
      expect(api.mimicBurrows).toHaveLength(7);
      for (const mimic of mimics) {
        const hole = api.mimicBurrows.find((h: any) => h.x === mimic.mesh.position.x && h.z === mimic.mesh.position.z);
        expect(mimic.health).toBe(800);
        expect(mimic.phase).toBe('buried');
        expect(mimic.mesh.position.y + 1.18).toBeCloseTo(hole.y);
        expect(hole.width - mimic.width).toBeCloseTo(0.16);
        expect(hole.depth - mimic.depth).toBeCloseTo(0.16);
        expect(api.getTerrainHeight(hole.x, hole.z)).toBeCloseTo(hole.y - 1.18);
      }
    });

    it('keeps the ground at the corners outside the round burrow', () => {
      api.startNewWorld();
      const hole = api.mimicBurrows[0];
      const x = hole.x + hole.width * 0.47, z = hole.z + hole.depth * 0.47;
      expect(api.getTerrainHeight(x, z)).toBeCloseTo(api.getTerrainHeight(x, z, false, false, undefined, true));
      expect(api.getTerrainHeight(hole.x, hole.z)).toBeCloseTo(hole.y - 1.18);
    });

    it('adapts underside growth to sand and swings vines only while moving', () => {
      api.startNewWorld();
      const mimics = api.animals.filter((a: any) => a.type === 'chunk_mimic');
      const grass = mimics.find((a: any) => a.food === 'stone');
      const sand = mimics.find((a: any) => a.food === 'sand');
      expect(grass.mesh.userData.vines).toHaveLength(6);
      expect(sand.mesh.userData.vines).toHaveLength(3);
      api.camera.position.set(grass.mesh.position.x + 5, grass.mesh.position.y + 3, grass.mesh.position.z);
      api.updateChunkMimic(grass, 1.2, 1000);
      expect(grass.walking).toBe(true);
      const vine = grass.mesh.userData.vines[0];
      const angle = vine.rotation.z;
      api.updateChunkMimic(grass, 0.05, 1200);
      expect(vine.rotation.z).not.toBeCloseTo(angle);
      grass.tamed = true;
      api.camera.position.set(grass.mesh.position.x + 50, grass.mesh.position.y, grass.mesh.position.z);
      api.updateChunkMimic(grass, 0.05, 1300);
      expect(grass.walking).toBe(false);
      expect(vine.rotation.z).toBe(0);
    });

    it('rises, flees, leaves its original hole, digs and lowers into a new one', () => {
      api.startNewWorld();
      const mimic = api.animals.find((a: any) => a.type === 'chunk_mimic');
      const x = mimic.mesh.position.x, z = mimic.mesh.position.z;
      const originalHole = api.mimicBurrows.find((h: any) => h.x === x && h.z === z);
      api.hotbarItems[0] = null;
      api.camera.position.set(x + 5, originalHole.y + 1.6, z);
      api.updateChunkMimic(mimic, 0.6, 1000);
      expect(mimic.phase).toBe('rising');
      expect(mimic.extension).toBeCloseTo(0.5);
      expect(mimic.mesh.position.x).toBe(x);
      api.updateChunkMimic(mimic, 0.6, 1600);
      expect(mimic.phase).toBe('standing');
      expect(mimic.mesh.userData.legs[0].scale.y).toBeCloseTo(1);
      expect(mimic.mesh.position.y).toBeGreaterThan(originalHole.y + 3);
      expect(mimic.mesh.position.x).toBeLessThan(x);
      expect(api.mimicBurrows).toContain(originalHole);
      api.updateChunkMimic(mimic, 2, 1650);
      api.camera.position.set(mimic.mesh.position.x + 13.1, originalHole.y + 1.6, mimic.mesh.position.z);
      api.updateChunkMimic(mimic, 0.1, 1700);
      expect(mimic.phase).toBe('digging');
      api.updateChunkMimic(mimic, 1.5, 3200);
      expect(mimic.phase).toBe('lowering');
      expect(api.mimicBurrows).toHaveLength(8);
      const newHole = api.mimicBurrows[7];
      api.updateChunkMimic(mimic, 0.6, 3800);
      expect(mimic.extension).toBeCloseTo(0.5);
      api.updateChunkMimic(mimic, 0.6, 4400);
      expect(mimic.phase).toBe('buried');
      expect(mimic.mesh.position.y + 1.18).toBeCloseTo(newHole.y);
      expect(api.getTerrainHeight(x,z)).toBeCloseTo(originalHole.y - 1.18);
      expect(api.getTerrainHeight(newHole.x,newHole.z)).toBeCloseTo(newHole.y - 1.18);
    });

    it('clears previous burrows when starting another world', () => {
      api.startNewWorld();
      api.setMimicBurrows([...api.mimicBurrows, {x:900, z:900, y:3, width:2.16, depth:2.16}]);
      api.startNewWorld();
      expect(api.mimicBurrows).toHaveLength(7);
      expect(api.mimicBurrows.some((h: any) => h.x === 900 && h.z === 900)).toBe(false);
    });

    it('saves and reloads empty holes and a partially raised mimic', () => {
      api.startNewWorld();
      const mimic = api.animals.find((a: any) => a.type === 'chunk_mimic');
      api.hotbarItems[0] = null;
      api.camera.position.set(mimic.mesh.position.x + 5, mimic.mesh.position.y + 3, mimic.mesh.position.z);
      api.updateChunkMimic(mimic, 0.6, 1000);
      const holes = JSON.parse(JSON.stringify(api.mimicBurrows));
      const id = mimic.id;
      api.saveWorld(false);
      const save = api.getSavedWorlds().find((world: any) => world.chunkMimics?.some((m: any) => m.id === id));
      api.loadWorld(save.id);
      const restored = api.animals.find((a: any) => a.id === id);
      expect(api.mimicBurrows).toEqual(holes);
      expect(restored.phase).toBe('rising');
      expect(restored.extension).toBeCloseTo(0.5);
    });

    it('applies host burrows and animation state on a multiplayer guest', () => {
      api.startNewWorld();
      const mimic = api.animals.find((a: any) => a.type === 'chunk_mimic');
      const hostMimics = api.serializeChunkMimics();
      const hostMimic = hostMimics.find((a: any) => a.id === mimic.id);
      hostMimic.phase = 'rising'; hostMimic.extension = 0.5; hostMimic.y += 2.19;
      const holes = [...api.mimicBurrows, {x: 900, z: 900, y: 3, width: 2.16, depth: 2.16}];
      api.isHost = false;
      api.handleNetworkMessage(JSON.stringify({type:'chunk-sync', mimics:hostMimics, burrows:holes}));
      expect(api.mimicBurrows).toEqual(holes);
      expect(mimic.phase).toBe('rising');
      expect(mimic.mesh.position.y).toBeCloseTo(hostMimic.y);
      expect(mimic.mesh.userData.legs[0].scale.y).toBeCloseTo(0.5);
    });

    it('approaches food after rising and preserves state across serialization', () => {
      api.startNewWorld();
      const mimic = api.animals.find((a: any) => a.type === 'chunk_mimic');
      const x = mimic.mesh.position.x, z = mimic.mesh.position.z;
      api.camera.position.set(x + 5, mimic.mesh.position.y + 2.78, z);
      api.hotbarItems[0] = mimic.food;
      api.updateChunkMimic(mimic, 0.6, 1000);
      expect(mimic.mesh.userData.mouth.visible).toBe(true);
      const saved = api.serializeChunkMimics();
      api.restoreChunkMimics(saved);
      const restored = api.animals.find((a: any) => a.id === mimic.id);
      expect(restored.phase).toBe('rising');
      expect(restored.extension).toBeCloseTo(0.5);
      api.updateChunkMimic(restored, 0.6, 1600);
      expect(restored.mesh.position.x).toBeGreaterThan(x);
      restored.tamed = true; restored.owner = 'host'; restored.hasSaddle = true; restored.health = 725;
      api.restoreChunkMimics(api.serializeChunkMimics());
      const loaded = api.animals.find((a: any) => a.id === mimic.id);
      expect(loaded.tamed).toBe(true);
      expect(loaded.owner).toBe('host');
      expect(loaded.health).toBe(725);
      expect(loaded.mesh.userData.saddle.visible).toBe(true);
    });
  });

  // ----------------------------------------------------
  // Feature Group 2: Player Health, Damage, and Death
  // ----------------------------------------------------
  describe('Player Health & Damage Dynamics', () => {
    it('should reduce player health when taking damage', () => {
      api.startNewWorld();
      expect(api.myHealth).toBe(100);

      api.takeDamage(30);

      // Note: If armor/defense reduces damage, it should still be less than 100
      expect(api.myHealth).toBeLessThan(100);
    });

    it('should trigger death screen when health falls to 0', () => {
      api.startNewWorld();
      expect(api.myHealth).toBe(100);

      // Take massive damage to ensure zero/negative health
      api.takeDamage(200);

      expect(api.myHealth).toBe(0);
      const deathScreen = document.getElementById('death-screen');
      expect(deathScreen?.style.display).toBe('flex');
    });
  });

  // ----------------------------------------------------
  // Feature Group 3: Player Respawning
  // ----------------------------------------------------
  describe('Player Respawn System', () => {
    it('should respawn player at spawn position when bed is absent', () => {
      api.startNewWorld();
      api.takeDamage(200); // Die

      api.respawnPlayer(false);

      expect(api.myHealth).toBe(100);
      expect(api.camera.position.x).toBe(60);
      expect(api.camera.position.z).toBe(12);
    });

    it('should respawn player at bed position when bed is active', () => {
      api.startNewWorld();
      
      // Manually set a bed respawn point and place a bed object at that position
      api.respawnPoint = { x: 150, y: 10, z: -250, inCave: false };
      api.placedObjects.push({
        type: 'bed',
        pos: { x: 150, y: 10, z: -250 },
        inCave: false,
        mesh: new THREE.Group()
      });
      api.takeDamage(200); // Die

      api.respawnPlayer(true);

      expect(api.myHealth).toBe(100);
      expect(api.camera.position.x).toBe(150);
      expect(api.camera.position.z).toBe(-250);
    });
  });

  // ----------------------------------------------------
  // Feature Group 4: Inventory & Crafting System
  // ----------------------------------------------------
  describe('World mob deaths', () => {
    const damageMob = (type: string, id: string) =>
      api.handleNetworkMessage(JSON.stringify({ type, id, damage: 1000, kx: 0, kz: 0 }));
    const findMob = (id: string) =>
      [...api.zombies, ...api.animals].find((mob: any) => mob.id === id);

    it('keeps a generated cave mob dead when a player respawns and re-enters its chunk', () => {
      api.startNewWorld();
      api.currentGameMode = 'survival';
      const enterCave = () => {
        api.camera.position.set(0, -22, 800);
        api.playerInCave = true;
        api.updateChunks();
      };
      enterCave();
      const caveMob = api.zombies.find((mob: any) => mob.id.startsWith('cave_mob_'));
      expect(caveMob).toBeDefined();
      damageMob('damage-zombie', caveMob.id);
      expect(caveMob.isDead).toBe(true);

      api.takeDamage(1000, 0, 0, 'Persistence test');
      expect(api.myHealth).toBe(0);
      document.getElementById('btn-respawn-spawn')!.click();
      expect(api.myHealth).toBe(100);
      expect(api.playerInCave).toBe(false);
      enterCave();
      expect(findMob(caveMob.id)).toBeUndefined();
      expect(api.getSavedWorlds()[0].killedMobIds).toContain(caveMob.id);
    });

    it('keeps fixed and generated mobs dead after Save and Quit in a legacy world and isolates their deaths', () => {
      api.saveWorldsList([{ id: 'legacy-mobs', mode: 'survival', mpCode: 'OLD', placedObjects: [] }]);
      api.loadWorld('legacy-mobs');
      const sheep = api.animals.find((mob: any) => mob.type === 'sheep');
      const guard = 'capital_guard_1';
      const horse = 'capital_pen_horse_1';
      const mimic = api.animals.find((mob: any) => mob.type === 'chunk_mimic');
      const ids = [guard, horse, sheep.id, mimic.id];
      expect(ids.every(id => findMob(id) && !findMob(id).isDead)).toBe(true);

      // The host handles guest damage, and retains the ordinary drops/remains.
      damageMob('damage-zombie', guard);
      for (const id of ids.slice(1)) damageMob('damage-animal', id);
      expect(ids.every(id => findMob(id)?.isDead)).toBe(true);
      expect(api.droppedFoods.length).toBeGreaterThan(0);
      document.getElementById('btn-save-quit')!.click();
      const saved = api.getSavedWorlds().find((save: any) => save.id === 'legacy-mobs');
      expect(saved.killedMobIds).toEqual(expect.arrayContaining(ids));
      document.querySelector<HTMLButtonElement>('.btn-save-play')!.click();
      expect(api.gameActive).toBe(true);
      expect(ids.every(id => findMob(id) === undefined)).toBe(true);
      expect(findMob('capital_guard_2')).toBeDefined();
      expect(findMob('capital_pen_horse_2')).toBeDefined();
      expect(api.animals.some((mob: any) => mob.type === 'sheep')).toBe(true);

      api.startNewWorld();
      for (const id of [guard, horse, mimic.id]) expect(findMob(id)).toBeDefined();
      api.loadWorld('legacy-mobs');
      expect(ids.every(id => findMob(id) === undefined)).toBe(true);
    });

    it('accepts animal deaths from the host and ignores a guest attempt to declare a death', () => {
      api.startNewWorld();
      const id = 'capital_pen_horse_1';
      damageMob('animal-killed', id);
      expect(findMob(id).isDead).toBe(false);
      api.isHost = false;
      damageMob('damage-animal', id);
      expect(findMob(id).isDead).toBe(false);
      damageMob('animal-killed', id);
      expect(findMob(id).isDead).toBe(true);
    });

    it('preserves special mob deaths and still spawns a fresh night wave after reopening', () => {
      vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
      api.startNewWorld();
      const snake = api.cactusSnakes[0];
      const leviathan = api.crystalLeviathans[0];
      api.hurtCactusSnake(snake, 1000);
      api.hurtCrystalLeviathan(leviathan, 1000);
      api.handleNetworkMessage(JSON.stringify({ type: 'time-sync', offset: 600_000 - (Date.now() % 810_000) }));
      api.updateDayNightCycle();
      const firstWave = api.zombies.filter((mob: any) => mob.id.startsWith('night_mob_'));
      expect(firstWave).toHaveLength(8);
      damageMob('damage-zombie', firstWave[0].id);

      api.saveWorld(false);
      const save = api.getSavedWorlds()[0];
      expect(save.killedMobIds).toEqual(expect.arrayContaining([snake.id, leviathan.id, firstWave[0].id]));
      api.loadWorld(save.id);
      api.updateDayNightCycle();
      expect(api.cactusSnakes.some((mob: any) => mob.id === snake.id)).toBe(false);
      expect(api.crystalLeviathans.some((mob: any) => mob.id === leviathan.id)).toBe(false);
      expect(findMob(firstWave[0].id)).toBeUndefined();
      expect(api.zombies.filter((mob: any) => mob.id.startsWith('night_mob_'))).toHaveLength(8);
    });
  });

  describe('Occasional wildlife spawns', () => {
    const newcomers = () => api.animals.filter((animal: any) => animal.id.startsWith('wild_animal_'));
    const clearWildlife = () => {
      for (const animal of api.animals.splice(0)) api.scene.remove(animal.mesh);
    };

    it('waits two minutes and adds at most one animal per interval on dry ground', () => {
      api.startNewWorld();
      clearWildlife();
      api.camera.position.set(350, 7, 650);
      const random = vi.spyOn(Math, 'random').mockReturnValue(0);

      api.updateWildAnimalSpawns(119);
      expect(newcomers()).toHaveLength(0);
      api.updateWildAnimalSpawns(1);
      expect(newcomers()).toHaveLength(1);
      const [animal] = newcomers();
      expect(animal.type).toBe('sheep');
      expect(animal.mesh.position.x).toBe(380);
      expect(animal.mesh.position.y).toBe(api.getTerrainHeight(380, 650));
      expect(animal.mesh.position.y).toBeGreaterThan(0);

      api.camera.position.set(365, 7, 676);
      api.updateWildAnimalSpawns(119);
      expect(newcomers()).toHaveLength(1);
      api.updateWildAnimalSpawns(1000);
      expect(newcomers()).toHaveLength(2);
      random.mockRestore();
    });

    it('skips crowded habitats, caves, open ocean and guest-side spawning', () => {
      api.startNewWorld();
      clearWildlife();
      api.camera.position.set(350, 7, 650);
      const position = new THREE.Vector3(380, 0, 650);
      for (let i = 0; i < 6; i++) {
        api.animals.push({ id: `resident-${i}`, type: 'cow', mesh: { position: position.clone().addScalar(8 + i) } });
      }
      vi.spyOn(Math, 'random').mockReturnValue(0);
      api.updateWildAnimalSpawns(120);
      expect(newcomers()).toHaveLength(0);
      api.animals.length = 0;

      api.playerInCave = true;
      api.updateWildAnimalSpawns(180);
      api.playerInCave = false;
      api.camera.position.set(200, 2, -195);
      api.updateWildAnimalSpawns(180);
      api.isHost = false;
      api.camera.position.set(350, 7, 650);
      api.updateWildAnimalSpawns(180);
      expect(newcomers()).toHaveLength(0);
    });

    it('restores living newcomers and gives future animals fresh IDs after a death', () => {
      api.startNewWorld();
      clearWildlife();
      api.camera.position.set(350, 7, 650);
      const random = vi.spyOn(Math, 'random').mockReturnValue(0);
      api.updateWildAnimalSpawns(120);
      random.mockRestore();
      const [{ id }] = newcomers();

      api.saveWorld(false);
      const worldId = api.getSavedWorlds()[0].id;
      api.loadWorld(worldId);
      expect(newcomers().map((animal: any) => animal.id)).toEqual([id]);
      api.handleNetworkMessage(JSON.stringify({ type: 'damage-animal', id, damage: 100 }));
      expect(newcomers()[0].isDead).toBe(true);

      document.getElementById('btn-save-quit')!.click();
      document.querySelector<HTMLButtonElement>('.btn-save-play')!.click();
      expect(newcomers()).toHaveLength(0);
      expect(api.getSavedWorlds()[0].killedMobIds).toContain(id);
      clearWildlife();
      api.camera.position.set(350, 7, 650);
      vi.spyOn(Math, 'random').mockReturnValue(0);
      api.updateWildAnimalSpawns(120);
      expect(newcomers()).toHaveLength(1);
      expect(newcomers()[0].id).not.toBe(id);
    });

    it('continues the spawn countdown after reopening and adds turtles in the reef', () => {
      api.startNewWorld();
      api.camera.position.set(0, 2, -480);
      api.updateWildAnimalSpawns(90);
      api.saveWorld(false);
      api.loadWorld(api.getSavedWorlds()[0].id);
      clearWildlife();
      vi.spyOn(Math, 'random').mockReturnValue(0);

      api.updateWildAnimalSpawns(29);
      expect(newcomers()).toHaveLength(0);
      api.updateWildAnimalSpawns(1);
      expect(newcomers().map((animal: any) => animal.type)).toEqual(['turtle']);
      expect(newcomers()[0].mesh.position.y).toBeLessThan(-0.5);
    });

    it('keeps the population capped while allowing wildlife in newly explored areas', () => {
      api.startNewWorld();
      clearWildlife();
      for (let i = 0; i < 24; i++) {
        const mesh = new THREE.Group();
        mesh.position.set(-300 - i * 10, 3, 250);
        api.scene.add(mesh);
        api.animals.push({ id: `wild_animal_example_${i}`, type: i === 0 ? 'horse' : 'cow', mesh });
      }
      api.camera.position.set(350, 7, 650);
      vi.spyOn(Math, 'random').mockReturnValue(0);
      api.updateWildAnimalSpawns(120);

      expect(newcomers()).toHaveLength(24);
      expect(newcomers().some((animal: any) => animal.id === 'wild_animal_example_0')).toBe(true);
      expect(newcomers().some((animal: any) => animal.id === 'wild_animal_example_1')).toBe(false);
      expect(newcomers().at(-1).type).toBe('sheep');
    });

    it('shares new animals with guests and ignores duplicate spawn messages and dead IDs', () => {
      api.startNewWorld();
      clearWildlife();
      api.camera.position.set(350, 7, 650);
      const messages: any[] = [];
      api.connection = { open: true, send: (message: string) => messages.push(JSON.parse(message)) };
      vi.spyOn(Math, 'random').mockReturnValue(0);
      api.updateWildAnimalSpawns(120);
      const spawn = messages.find(message => message.type === 'wild-animal-spawn');
      expect(spawn.animal.id).toBe(newcomers()[0].id);
      api.isConnected = true;
      api.sendMapToPeer(0, 0, []);
      expect(messages.find(message => message.type === 'init-map').wildAnimals).toEqual([spawn.animal]);

      clearWildlife();
      api.handleNetworkMessage(JSON.stringify(spawn));
      expect(newcomers()).toHaveLength(0);
      api.isHost = false;
      api.handleNetworkMessage(JSON.stringify(spawn));
      api.handleNetworkMessage(JSON.stringify(spawn));
      expect(newcomers()).toHaveLength(1);
      api.handleNetworkMessage(JSON.stringify({ type: 'animal-killed', id: spawn.animal.id }));
      api.updateAnimals(30);
      api.handleNetworkMessage(JSON.stringify(spawn));
      expect(newcomers()).toHaveLength(0);
    });
  });

  describe('Capital horse pen', () => {
    const penObjects = (api: any) => api.placedObjects.filter((o: any) => o.id.startsWith('capital_pen_'));
    const horses = (api: any) => api.animals.filter((animal: any) => animal.id.startsWith('capital_pen_horse_'));
    const aimAt = (x: number, y: number, z: number) => {
      api.camera.position.set(x + 1.9, y + 1.6, z);
      api.camera.lookAt(x, y + .7, z);
      api.isLocked = true;
    };
    const rightClick = () => window.dispatchEvent(new MouseEvent('mousedown', { button: 2, cancelable: true }));

    it('migrates existing worlds once and preserves a removed fence and open gate after reload', () => {
      api.startNewWorld();
      const save = api.getSavedWorlds()[0];
      delete save.capitalPenGenerated;
      delete save.capitalPenExpanded;
      save.placedObjects = save.placedObjects.filter((o: any) => !o.id.startsWith('capital_pen_'));
      const occupied = CAPITAL_PEN_OBJECTS.find(o => o.id === 'capital_pen_fence_-2_-2')!;
      save.placedObjects.push({ ...occupied, id: 'previous-build', type: 'stone', inCave: false });
      api.saveWorldsList([save]);
      api.loadWorld(save.id);
      expect(api.getSavedWorlds()[0].capitalPenGenerated).toBe(true);
      expect(penObjects(api)).toHaveLength(49);
      expect(api.placedObjects.some((o: any) => o.id === 'previous-build')).toBe(true);
      expect(horses(api)).toHaveLength(6);
      const gate = api.placedObjects.find((o: any) => o.id === 'capital_pen_gate');
      aimAt(gate.pos.x, gate.pos.y, gate.pos.z);
      rightClick();
      expect(gate.isOpen).toBe(true);
      const removed = api.placedObjects.find((o: any) => o.id === 'capital_pen_fence_1_2');
      api.minePlacedObject(removed);
      api.loadWorld(save.id);
      expect(penObjects(api)).toHaveLength(48);
      expect(new Set(horses(api).map((horse: any) => horse.id)).size).toBe(6);
      const loaded = api.placedObjects.find((o: any) => o.id === gate.id);
      expect(loaded.isOpen).toBe(true);
      expect(Math.abs(loaded.mesh.userData.leaves[0].rotation.y)).toBeCloseTo(Math.PI / 2);
      expect(api.ensureCapitalObjects()).toBe(false);
    });

    it.each(['courtyard', 'exterior', 'expanded'])('moves an old %s pen without rebuilding mined pieces or overwriting player blocks', location => {
      api.startNewWorld();
      const save = api.getSavedWorlds()[0];
      if (location !== 'expanded') delete save.capitalPenExpanded;
      const dx = location === 'exterior' ? CAPITAL_LEGACY_HORSE_PEN.x - CAPITAL_PREVIOUS_COURTYARD_PEN.x : 0;
      const dz = location === 'exterior' ? CAPITAL_LEGACY_HORSE_PEN.z - CAPITAL_PREVIOUS_COURTYARD_PEN.z : 0;
      const missing = location === 'expanded' ? 'capital_pen_extension_-2_12' : 'capital_pen_fence_1_-2';
      const blocked = CAPITAL_PEN_OBJECTS.find(obj => obj.id === 'capital_pen_fence_-2_1')!;
      save.placedObjects = save.placedObjects.flatMap((obj: any) => {
        if (!obj.id.startsWith('capital_pen_')) return [obj];
        const target = CAPITAL_PEN_OBJECTS.find(item => item.id === obj.id);
        const original = location === 'expanded' ? target?.expandedLocation : target?.previous;
        if (!original || obj.id === missing) return [];
        return [{ ...obj, x: original.x + dx, z: original.z + dz, initialRotationY: obj.type === 'hay_bale' ? Math.PI / 2 : 0, isOpen: obj.id === 'capital_pen_gate' }];
      });
      save.placedObjects.push({ ...blocked, id: 'courtyard-build', type: 'stone', inCave: false });
      api.saveWorldsList([save]);
      api.loadWorld(save.id);
      expect(penObjects(api)).toHaveLength(49);
      const blockedOrigin = location === 'expanded' ? blocked.expandedLocation : blocked.previous!;
      for (const obj of penObjects(api)) {
        const target = CAPITAL_PEN_OBJECTS.find(item => item.id === obj.id)!;
        expect(obj.pos.toArray()).toEqual(obj.id === blocked.id
          ? [blockedOrigin.x + dx, target.y, blockedOrigin.z + dz] : [target.x, target.y, target.z]);
      }
      const gate = penObjects(api).find((obj: any) => obj.id === 'capital_pen_gate');
      expect(gate.isOpen).toBe(true);
      expect(Math.abs(gate.mesh.userData.leaves[0].rotation.y)).toBeCloseTo(Math.PI / 2);
      const besideGate = penObjects(api).find((obj: any) => obj.id === 'capital_pen_fence_-1_2');
      expect(gate.initialRotationY).toBeCloseTo(Math.PI / 2);
      expect(besideGate.mesh.userData.arms[3].visible).toBe(true);
      expect(horses(api)).toHaveLength(6);
      expect(horses(api).every((horse: any) => horse.x > CAPITAL_PEN_BOUNDS.minX && horse.x < CAPITAL_PEN_BOUNDS.maxX)).toBe(true);
      expect(api.getSavedWorlds()[0].capitalPenExpanded).toBe(true);

      const migrated = api.getSavedWorlds()[0];
      migrated.placedObjects = migrated.placedObjects.filter((obj: any) => obj.id !== 'courtyard-build');
      api.saveWorldsList([migrated]);
      api.loadWorld(save.id);
      expect(penObjects(api).find((obj: any) => obj.id === blocked.id).pos.toArray()).toEqual([blocked.x, blocked.y, blocked.z]);
      expect(api.ensureCapitalObjects()).toBe(false);
      expect(penObjects(api)).toHaveLength(49);
    });

    it('crafts both patterns at the bench and places connected fence pieces with an oriented gate', () => {
      api.startNewWorld();
      api.inventoryItems[0] = 'planks'; api.inventoryCounts[0] = 6;
      api.inventoryItems[1] = 'sticks'; api.inventoryCounts[1] = 6;
      const bench = api.placedObjects.find((o: any) => o.id === 'capital_bench');
      for (const [type, pattern, yieldCount] of [
        ['fence', ['plank', 'stick', 'plank'], 3],
        ['fence_gate', ['stick', 'plank', 'stick'], 1]
      ] as const) {
        api.craftItem(type);
        expect(api.countItem(type)).toBe(0);
        api.craftingBenchContext = bench; api.toggleInventoryOverlay();
        api.craftItem(type);
        expect(api.benchCraft.pieces.map((piece: any) => piece.material)).toEqual([...pattern, ...pattern]);
        for (let tick = 0; tick < 95; tick++) api.updateBenchCraft(.1);
        expect(api.countItem(type)).toBe(yieldCount);
      }
      expect(api.countItem('planks')).toBe(0);
      expect(api.countItem('sticks')).toBe(0);

      const place = (type: string, x: number, z: number) => {
        api.onKeyDown({ code: 'Digit' + (api.hotbarItems.indexOf(type) + 1), preventDefault() {} });
        api.camera.position.set(x + 2, 4.6, z);
        api.camera.lookAt(x, 3, z);
        expect(api.tryPlaceBlock()).toBe(true);
        return api.placedObjects.at(-1);
      };
      const { x, z } = CAPITAL_HORSE_PEN;
      const fence = place('fence', x + 17, z);
      const another = place('fence', x + 17, z + 2);
      const gate = place('fence_gate', x + 17, z + 1);
      expect(gate.initialRotationY).toBeCloseTo(Math.PI / 2);
      expect(gate.pos.toArray()).toEqual([x + 17, 3, z + 1]);
      expect(fence.mesh.userData.arms[2].visible).toBe(true);
      expect(another.mesh.userData.arms[3].visible).toBe(true);
      api.minePlacedObject(gate);
      expect(fence.mesh.userData.arms[2].visible).toBe(false);
    });

    it('blocks walking at a closed gate and a connected rail, and permits walking through the open gate', () => {
      api.startNewWorld();
      const gate = api.placedObjects.find((o: any) => o.id === 'capital_pen_gate');
      const { x, y, z } = gate.pos;
      const walk = (atZ: number) => {
        api.camera.position.set(x + 1.2, y + 1.6, atZ);
        api.camera.rotation.set(0, Math.PI / 2, 0);
        api.velocity.set(0, 0, 0);
        api.isGrounded = true;
        api.isLocked = true;
        api.onKeyDown({ code: 'KeyW', preventDefault() {} });
        for (let i = 0; i < 36; i++) api.updatePlayerPhysics(.016);
        api.onKeyUp({ code: 'KeyW' });
        return api.camera.position.x;
      };
      expect(walk(z)).toBeGreaterThan(x + .38);
      expect(walk(z + 1.5)).toBeGreaterThan(x + .38);
      aimAt(x, y, z);
      rightClick();
      expect(gate.isOpen).toBe(true);
      expect(walk(z)).toBeLessThan(x - .25);
      aimAt(x, y, z);
      rightClick();
      expect(gate.isOpen).toBe(false);
    });

    it('runs a feeding cycle with travel, a lowered neck and changing jaw pose for all six horses', () => {
      api.startNewWorld();
      const residents = horses(api);
      expect(residents).toHaveLength(6);
      const observed = residents.map(() => ({ approachX: [] as number[], jaw: new Set<number>(), finished: false }));
      for (let frame = 0; frame < 440; frame++) {
        api.updateAnimals(.1);
        residents.forEach((horse: any, i: number) => {
          const record = observed[i];
          const { x, z } = horse.mesh.position;
          expect(x).toBeGreaterThan(CAPITAL_PEN_BOUNDS.minX);
          expect(x).toBeLessThan(CAPITAL_PEN_BOUNDS.maxX);
          expect(z).toBeGreaterThan(CAPITAL_PEN_BOUNDS.minZ);
          expect(z).toBeLessThan(CAPITAL_PEN_BOUNDS.maxZ);
          if (horse.pen.phase === 'approach') record.approachX.push(x);
          if (horse.pen.phase === 'eat' && horse.mesh.userData.neckPivot.rotation.x > .6) {
            record.jaw.add(horse.mesh.userData.jaw.rotation.x);
            const hay = penObjects(api).find((o: any) => o.id === horse.pen.feeder.id);
            const towardHay = Math.atan2(hay.pos.x - x, hay.pos.z - z);
            expect(Math.cos(horse.mesh.rotation.y - towardHay)).toBeGreaterThan(.9);
          }
          if (record.jaw.size && horse.pen.phase === 'roam') record.finished = true;
        });
      }
      for (const record of observed) {
        expect(Math.max(...record.approachX) - Math.min(...record.approachX)).toBeGreaterThan(.1);
        expect(record.jaw.size).toBeGreaterThan(8);
        expect(record.finished).toBe(true);
      }
    });

    it('uses authoritative gate updates and preserves the state in repeated guest snapshots', () => {
      api.startNewWorld();
      const messages: any[] = [];
      api.isConnected = true;
      api.connection = { open: true, send: (s: string) => messages.push(JSON.parse(s)) };
      api.handleNetworkMessage(JSON.stringify({ type: 'fence-gate-toggle', id: 'capital_pen_gate' }));
      expect(messages).toContainEqual({ type: 'fence-gate-state', id: 'capital_pen_gate', open: true });
      expect(api.getSavedWorlds()[0].placedObjects.find((o: any) => o.id === 'capital_pen_gate').isOpen).toBe(true);
      api.sendMapToPeer(0, 0, []);
      const snapshot = messages.find(m => m.type === 'init-map');
      api.isHost = false;
      api.handleNetworkMessage(JSON.stringify(snapshot));
      api.handleNetworkMessage(JSON.stringify(snapshot));
      expect(new Set(penObjects(api).map((o: any) => o.id)).size).toBe(50);
      expect(horses(api)).toHaveLength(6);
      const gate = api.placedObjects.find((o: any) => o.id === 'capital_pen_gate');
      aimAt(gate.pos.x, gate.pos.y, gate.pos.z);
      rightClick();
      expect(messages.at(-1)).toEqual({ type: 'fence-gate-toggle', id: 'capital_pen_gate' });
      expect(gate.isOpen).toBe(true);
      api.handleNetworkMessage(JSON.stringify({ type: 'fence-gate-state', id: gate.id, open: false }));
      expect(gate.isOpen).toBe(false);
    });
  });

  describe('Cloth banner crafting', () => {
    it('ripples both entrance banners and a reloaded white banner while keeping their top rows and supports fixed', () => {
      api.startNewWorld();
      const { x, z, baseY } = api.CAPITAL;
      api.spawnPlacedObject('banner', new THREE.Vector3(x + 1, baseY, z + 25), false, 'test-banner');
      api.saveWorld(false);
      api.loadWorld(api.getSavedWorlds()[0].id);
      api.camera.position.set(x, baseY + 1.6, z + 30);
      const capital = api.scene.getObjectByName('capitalStronghold') as THREE.Group;
      const entranceBanners = capital.children.filter(banner => banner.name.startsWith('capitalEntranceBanner_'));
      expect(entranceBanners).toHaveLength(2);
      const placed = api.placedObjects.find((obj: any) => obj.id === 'test-banner');
      const clothPosition = (banner: THREE.Object3D) => {
        const cloth = banner.getObjectByName('bannerCloth') as THREE.Mesh<THREE.PlaneGeometry>;
        return cloth.geometry.attributes.position;
      };
      const supportMatrices = (banner: THREE.Object3D) => banner.children.filter(child => child.name !== 'bannerCloth')
        .map(child => { child.updateMatrix(); return child.matrix.toArray(); });
      const clock = vi.spyOn(THREE.Clock.prototype, 'getElapsedTime');
      const frame = animationCallbacks.at(-1)!;
      clock.mockReturnValue(1);
      frame(0);
      const banners = [...entranceBanners, placed.mesh] as THREE.Group[];
      const before = banners.map(banner => ({
        positions: [...clothPosition(banner).array],
        supports: supportMatrices(banner)
      }));
      clock.mockReturnValue(1.65);
      frame(0);
      const movements = banners.map((banner, i) => {
        const positions = clothPosition(banner);
        const displacement = (index: number) => positions.getZ(index) - before[i].positions[index * 3 + 2];
        const top = before[i].positions.slice(0, 33 * 3);
        expect([...positions.array.slice(0, top.length)]).toEqual(top);
        expect(supportMatrices(banner)).toEqual(before[i].supports);
        const maxMovement = (start: number) => Math.max(...Array.from({ length: 33 }, (_, j) => Math.abs(displacement(start + j))));
        expect(maxMovement(24 * 33)).toBeGreaterThan(.06);
        expect(maxMovement(24 * 33)).toBeGreaterThan(2 * maxMovement(12 * 33));
        if (i < entranceBanners.length) {
          const wallFront = z + 20.5;
          for (let vertex = 0; vertex < positions.count; vertex++) {
            expect(banner.position.z + positions.getZ(vertex) * banner.scale.z).toBeGreaterThan(wallFront);
          }
        }
        return displacement(24 * 33 + 16);
      });
      expect(movements[0]).not.toBeCloseTo(movements[1], 3);

      api.minePlacedObject(placed);
      const dropped = api.droppedFoods.find((item: any) => item.type === 'banner');
      const droppedPositions = [...clothPosition(dropped.mesh).array];
      clock.mockReturnValue(2.3);
      frame(0);
      expect([...clothPosition(dropped.mesh).array]).toEqual(droppedPositions);
    });

    it('requires a bench and both exact ingredients, then places and restores the crafted banner', () => {
      const expectBlankCloth = (mesh: THREE.Object3D) => {
        const cloth = mesh.getObjectByName('bannerCloth') as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
        expect(cloth.material.color.getHex()).toBe(0xffffff);
        expect(cloth.material.map).toBeNull();
      };
      api.startNewWorld();
      api.inventoryItems.fill(null); api.inventoryCounts.fill(0);
      api.hotbarItems.fill(null); api.hotbarCounts.fill(0);
      api.inventoryItems[0] = 'sticks'; api.inventoryCounts[0] = 3;
      api.inventoryItems[1] = 'wool'; api.inventoryCounts[1] = 6;
      api.craftItem('banner');
      expect(api.countItem('banner')).toBe(0);
      const bench = api.placedObjects.find((obj: any) => obj.id === 'capital_bench');
      api.craftingBenchContext = bench; api.toggleInventoryOverlay();
      for (const [sticks, wool] of [[2, 6], [3, 5]]) {
        api.inventoryCounts[0] = sticks; api.inventoryCounts[1] = wool;
        api.craftItem('banner');
        expect(api.benchCraft).toBeNull();
        expect(api.countItem('sticks')).toBe(sticks);
        expect(api.countItem('wool')).toBe(wool);
        expect(api.countItem('banner')).toBe(0);
      }
      api.inventoryCounts[0] = 3; api.inventoryCounts[1] = 6;
      api.craftItem('banner');
      expect(api.benchCraft.pieces.filter((piece: any) => piece.material === 'wool')).toHaveLength(6);
      expect(api.benchCraft.pieces.filter((piece: any) => piece.material === 'stick')).toHaveLength(3);
      for (let i = 0; i < 122; i++) api.updateBenchCraft(.1);
      expect(api.countItem('sticks')).toBe(0);
      expect(api.countItem('wool')).toBe(0);
      expect(api.countItem('banner')).toBe(1);
      expect(api.hotbarItems[0]).toBe('banner');
      const { x, z, baseY } = api.CAPITAL;
      api.camera.position.set(x + 3, baseY + 1.6, z);
      api.camera.lookAt(x, baseY, z);
      api.camera.updateMatrixWorld(true);
      expect(api.tryPlaceBlock()).toBe(true);
      expect(api.countItem('banner')).toBe(0);
      const placed = api.placedObjects.find((obj: any) => obj.type === 'banner');
      expectBlankCloth(placed.mesh);
      const save = api.getSavedWorlds()[0];
      api.loadWorld(save.id);
      const banners = api.placedObjects.filter((obj: any) => obj.type === 'banner');
      expect(banners).toHaveLength(1);
      expect(banners[0].id).toBe(placed.id);
      expect(banners[0].pos.toArray()).toEqual(placed.pos.toArray());
      expect(banners[0].mesh.rotation.y).toBeCloseTo(Math.PI / 2);
      expectBlankCloth(banners[0].mesh);
      api.minePlacedObject(banners[0]);
      const dropped = api.droppedFoods.find((item: any) => item.type === 'banner');
      expectBlankCloth(dropped.mesh);
    });
  });

  describe('Gold progression and metal blocks', () => {
    function clearItems() {
      api.inventoryItems.fill(null); api.inventoryCounts.fill(0);
      api.hotbarItems.fill(null); api.hotbarCounts.fill(0);
    }
    it.each([
      ['iron_block', 'iron_ingot'], ['gold_ingot', 'gold_nugget'], ['gold_block', 'gold_ingot']
    ])('requires nine ingredients and a table for %s, then consumes once', (output, input) => {
      api.startNewWorld(); clearItems();
      api.inventoryItems[0] = input; api.inventoryCounts[0] = 9;
      api.craftItem(output); expect(api.countItem(output)).toBe(0);
      const bench = api.spawnPlacedObject('crafting_bench', new THREE.Vector3(0, 0, 0));
      api.craftingBenchContext = bench; api.toggleInventoryOverlay();
      api.inventoryCounts[0] = 8; api.craftItem(output);
      expect(api.benchCraft).toBeNull(); expect(api.countItem(input)).toBe(8);
      api.inventoryCounts[0] = 9; api.craftItem(output);
      expect(api.benchCraft.pieces).toHaveLength(9);
      expect(api.countItem(input)).toBe(9);
      for (let i = 0; i < 122; i++) api.updateBenchCraft(0.1);
      expect(api.countItem(input)).toBe(0); expect(api.countItem(output)).toBe(1);
      api.updateBenchCraft(1); expect(api.countItem(output)).toBe(1);
    });
    it.each([['gold_lump', 'raw_gold', 5], ['raw_gold', 'gold_ingot', 1]])('smelts two %s sequentially with correct quantities and fuel pause/resume', (input, output, count) => {
      api.startNewWorld(); clearItems();
      for (const [i, type, amount] of [[0, input, 2], [1, 'coal', 1], [2, 'torch', 1]] as const) {
        api.inventoryItems[i] = type; api.inventoryCounts[i] = amount;
      }
      const furnace = api.spawnPlacedObject('furnace', new THREE.Vector3());
      api.openFurnaceUI(furnace);
      (document.getElementById('furnace-quantity') as HTMLInputElement).value = '2';
      api.beginFurnace(input);
      for (let i = 0; i < 231; i++) api.updateFurnaces(0.1);
      expect(furnace.furnaceState.inputItem.count).toBe(1);
      expect(furnace.furnaceState.outputs).toEqual([{type: output, count}]);
      expect(api.furnaceInteraction).toBeNull();
      api.inventoryItems[1] = 'coal'; api.inventoryCounts[1] = 1;
      api.openFurnaceUI(furnace); api.resumeFurnace();
      for (let i = 0; i < 160; i++) api.updateFurnaces(0.1);
      expect(furnace.furnaceState.inputItem).toBeNull();
      expect(api.countItem(output)).toBe(2 * count);
    });
    it.each(['moon', 'bouncy'])('keeps metal block meshes aligned when falling in %s physics', mode => {
      api.startNewWorld(); api.physicsMode = mode;
      for (const [i, type] of ['iron_block','gold_block'].entries()) {
        const x = 30 + i * 3, z = 30, y = api.getTerrainHeight(x,z);
        const obj = api.spawnPlacedObject(type, new THREE.Vector3(x,y+5,z));
        api.updateFloatingBlocks(0.1);
        expect(obj.falling).toBe(true);
        expect(obj.mesh.position.y).toBeCloseTo(obj.pos.y + 0.45);
        for (let j=0;j<60;j++) api.updateFloatingBlocks(0.1);
        expect(obj.pos.y).toBeCloseTo(y);
        expect(obj.mesh.position.y).toBeCloseTo(y + 0.45);
      }
    });
    it('places silver/yellow blocks from the hotbar, saves, reloads, and recovers one block each', () => {
      api.startNewWorld(); clearItems();
      const id = api.getSavedWorlds()[0].id;
      api.inventoryItems[0] = 'gold_nugget'; api.inventoryCounts[0] = 7;
      for (const [i, type] of ['iron_block', 'gold_block'].entries()) {
        const x = 30 + i * 3, z = 30, y = api.getTerrainHeight(x,z);
        api.camera.position.set(x, y + 2.5, z + 2);
        api.camera.lookAt(x,y,z); api.camera.updateMatrixWorld(true);
        api.hotbarItems[0] = type; api.hotbarCounts[0] = 1;
        expect(api.tryPlaceBlock()).toBe(true);
        expect(api.hotbarCounts[0]).toBe(0);
      }
      api.saveWorld(false); api.loadWorld(id);
      expect(api.countItem('gold_nugget')).toBe(7);
      for (const [type, color] of [['iron_block',0xd4dce6], ['gold_block',0xffcf22]]) {
        const obj = api.placedObjects.find((o: any) => o.type === type && !o.id.startsWith('capital_'));
        expect(obj.mesh.material.color.getHex()).toBe(color);
        const drops = api.droppedFoods.length;
        api.minePlacedObject(obj);
        expect(api.placedObjects.includes(obj)).toBe(false);
        expect(api.droppedFoods).toHaveLength(drops + 1);
        expect(api.droppedFoods.at(-1).type).toBe(type);
      }
      api.saveWorld(false); api.loadWorld(id);
      expect(api.placedObjects.some((o: any) => ['iron_block','gold_block'].includes(o.type) && !o.id.startsWith('capital_'))).toBe(false);
    });
  });

  describe('Inventory & Crafting Mechanics', () => {
    it('should count items in inventory correctly', () => {
      api.startNewWorld();

      // Clear inventory and hotbar
      api.inventoryItems.fill(null);
      api.inventoryCounts.fill(0);
      api.hotbarItems.fill(null);
      api.hotbarCounts.fill(0);

      // Place wood logs in inventory
      api.inventoryItems[2] = 'log';
      api.inventoryCounts[2] = 5;

      expect(api.countItem('log')).toBe(5);
      expect(api.countItem('planks')).toBe(0);
    });

    it('smelts a batch sequentially, preserves progress on fuel exhaustion and resumes', () => {
      api.startNewWorld();
      api.inventoryItems.fill(null); api.inventoryCounts.fill(0);
      api.hotbarItems.fill(null); api.hotbarCounts.fill(0);
      api.inventoryItems[0] = 'raw_iron'; api.inventoryCounts[0] = 2;
      api.inventoryItems[1] = 'coal'; api.inventoryCounts[1] = 1;
      const furnace = { type: 'furnace', pos: new THREE.Vector3(), mesh: api.createFurnaceMesh() } as any;
      api.placedObjects.push(furnace);
      api.openFurnaceUI(furnace);
      (document.getElementById('furnace-quantity') as HTMLInputElement).value = '99';
      api.beginFurnace('raw_iron');
      expect(document.getElementById('furnace-status')!.innerText).toBe('need flint and steel or a torch');
      expect(api.countItem('raw_iron')).toBe(2);
      api.inventoryItems[2] = 'flint_and_steel'; api.inventoryCounts[2] = 1;
      api.beginFurnace('raw_iron');
      expect(furnace.furnaceState.inputItem.count).toBe(2);
      for (let i = 0; i < 40; i++) api.updateFurnaces(0.1);
      expect(furnace.mesh.getObjectByName('furnaceFlame')).toBeDefined();
      expect(furnace.mesh.getObjectByName('furnaceContents').children.filter((child: any) => child.userData.itemType === 'coal')).toHaveLength(1);
      for (let i = 0; i < 191; i++) api.updateFurnaces(0.1);
      expect(furnace.mesh.getObjectByName('furnaceFlame')).toBeUndefined();
      expect(api.furnaceInteraction).toBeNull();
      expect(furnace.furnaceState.inputItem.count).toBe(1);
      expect(furnace.furnaceState.smeltProgress).toBeCloseTo(1 / 3, 1);
      expect(furnace.furnaceState.outputs[0]).toEqual({type: 'iron_ingot', count: 1});
      api.inventoryItems[1] = 'coal'; api.inventoryCounts[1] = 1;
      api.openFurnaceUI(furnace); api.resumeFurnace();
      for (let i = 0; i < 160; i++) api.updateFurnaces(0.1);
      expect(furnace.furnaceState.inputItem).toBeNull();
      expect(api.countItem('iron_ingot')).toBe(2);
      expect(api.furnaceInteraction).toBeNull();
    });

    it('shows each furnace input, output and coal piece as the batch changes', () => {
      api.startNewWorld();
      const furnace = { type: 'furnace', pos: new THREE.Vector3(), mesh: api.createFurnaceMesh(), furnaceState: {
        inputItem: { type: 'raw_iron', count: 3 }, outputs: [{ type: 'iron_ingot', count: 2 }],
        fuelItem: { type: 'coal', count: 2 }, fuelBurnTimeLeft: 0, smeltProgress: 0
      }};
      api.placedObjects.push(furnace);
      const contents = furnace.mesh.getObjectByName('furnaceContents');
      const pieces = (type: string) => contents.children.filter((child: any) => child.userData.itemType === type).length;
      api.updateFurnaces(0);
      expect([pieces('raw_iron'), pieces('iron_ingot'), pieces('coal')]).toEqual([3, 2, 2]);
      furnace.furnaceState.inputItem.count = 2;
      furnace.furnaceState.outputs[0].count = 3;
      furnace.furnaceState.fuelItem.count = 1;
      furnace.furnaceState.fuelBurnTimeLeft = 10;
      api.updateFurnaces(0);
      expect([pieces('raw_iron'), pieces('iron_ingot'), pieces('coal')]).toEqual([2, 3, 2]);
      expect(contents.getObjectByName('furnaceFlame')).toBeUndefined();
    });

    it('crafts torches and uses one to start and resume a furnace without consuming it', () => {
      api.startNewWorld();
      api.inventoryItems.fill(null); api.inventoryCounts.fill(0);
      api.hotbarItems.fill(null); api.hotbarCounts.fill(0);
      api.inventoryItems[0] = 'coal'; api.inventoryCounts[0] = 3;
      api.inventoryItems[1] = 'sticks'; api.inventoryCounts[1] = 1;
      api.craftItem('torch');
      expect(api.countItem('torch')).toBe(4);
      expect(api.countItem('coal')).toBe(2);
      expect(api.countItem('sticks')).toBe(0);
      api.inventoryItems[2] = 'raw_iron'; api.inventoryCounts[2] = 2;
      const furnace = { type: 'furnace', pos: new THREE.Vector3(), mesh: new THREE.Group() } as any;
      api.placedObjects.push(furnace);
      api.openFurnaceUI(furnace);
      (document.getElementById('furnace-quantity') as HTMLInputElement).value = '2';
      api.beginFurnace('raw_iron');
      expect(api.furnaceInteraction.ignition).toBe('torch');
      for (let i = 0; i < 231; i++) api.updateFurnaces(0.1);
      // One coal remains in inventory, so the automatic refill keeps the batch running.
      for (let i = 0; i < 150; i++) api.updateFurnaces(0.1);
      expect(api.countItem('iron_ingot')).toBe(2);
      expect(api.countItem('torch')).toBe(4);
      furnace.furnaceState.inputItem = { type: 'raw_iron', count: 1 };
      api.inventoryItems[0] = 'coal'; api.inventoryCounts[0] = 1;
      api.openFurnaceUI(furnace); api.resumeFurnace();
      expect(api.furnaceInteraction.ignition).toBe('torch');
      expect(api.countItem('torch')).toBe(4);
    });

    it('defers bench crafting until completion and preserves ingredients on interruption', () => {
      api.startNewWorld();
      api.inventoryItems.fill(null); api.inventoryCounts.fill(0);
      api.hotbarItems.fill(null); api.hotbarCounts.fill(0);
      api.inventoryItems[0] = 'log'; api.inventoryCounts[0] = 1;
      const bench = { type: 'crafting_bench', pos: new THREE.Vector3(), mesh: new THREE.Group() };
      api.placedObjects.push(bench);
      api.craftingBenchContext = bench;
      api.toggleInventoryOverlay();
      api.craftItem('planks');
      expect(api.benchCraft).not.toBeNull();
      expect(api.countItem('log')).toBe(1);
      expect(api.countItem('planks')).toBe(0);
      api.renderBenchCraft();
      const leftHand = api.camera.children[0].children[3];
      const initialHandPosition = leftHand.position.clone();
      for (let i = 0; i < 3; i++) api.updateBenchCraft(0.1);
      api.renderBenchCraft();
      expect(leftHand.position.distanceTo(initialHandPosition)).toBeGreaterThan(0.05);
      api.cancelBenchCraft();
      expect(api.countItem('log')).toBe(1);
      expect(api.countItem('planks')).toBe(0);
      api.craftingBenchContext = bench;
      api.toggleInventoryOverlay();
      api.craftItem('planks');
      for (let i = 0; i < 49; i++) api.updateBenchCraft(0.1);
      expect(api.benchCraft).toBeNull();
      expect(api.countItem('log')).toBe(0);
      expect(api.countItem('planks')).toBe(4);
    });

    it('places stick recipe planks one at a time before consuming the original recipe cost', () => {
      api.startNewWorld();
      api.inventoryItems.fill(null); api.inventoryCounts.fill(0);
      api.hotbarItems.fill(null); api.hotbarCounts.fill(0);
      api.inventoryItems[0] = 'planks'; api.inventoryCounts[0] = 2;
      const bench = { type: 'crafting_bench', pos: new THREE.Vector3(), mesh: new THREE.Group() };
      api.placedObjects.push(bench);
      api.craftingBenchContext = bench;
      api.toggleInventoryOverlay();
      api.craftItem('sticks');
      const pieces = api.benchCraft.pieces;
      for (let i = 0; i < 6; i++) api.updateBenchCraft(0.1);
      api.renderBenchCraft();
      expect(pieces[0].mesh.position.toArray()).toEqual([-0.35, 0.93, -0.15]);
      expect(pieces[1].mesh.visible).toBe(false);
      expect(api.countItem('planks')).toBe(2);
      for (let i = 0; i < 9; i++) api.updateBenchCraft(0.1);
      api.renderBenchCraft();
      expect(pieces[1].mesh.position.toArray()).toEqual([-0.35, 0.93, 0]);
      for (let i = 0; i < 44; i++) api.updateBenchCraft(0.1);
      expect(api.countItem('planks')).toBe(0);
      expect(api.countItem('sticks')).toBe(5);
    });

    it('should craft planks from logs and consume input materials', () => {
      api.startNewWorld();

      // Clear inventory and hotbar and add 1 log
      api.inventoryItems.fill(null);
      api.inventoryCounts.fill(0);
      api.hotbarItems.fill(null);
      api.hotbarCounts.fill(0);
      api.inventoryItems[0] = 'log';
      api.inventoryCounts[0] = 1;

      // planks recipe converts 1 log -> 4 planks
      (window as any).craftItem('planks');

      expect(api.countItem('log')).toBe(0);
      expect(api.countItem('planks')).toBe(4);
    });
  });

  // ----------------------------------------------------
  // Feature Group 5: Chat Commands & Cheats
  // ----------------------------------------------------
  describe('Chat Commands & Admin Cheats', () => {
    it('should allow teleportation commands when cheats are enabled', () => {
      api.startNewWorld();
      api.cheatsEnabled = true;

      const chatInput = document.getElementById('chat-input') as HTMLInputElement;
      chatInput.value = '/tp cherry';
      
      api.sendChatMessage();

      // Cherry biome X coordinate target is -150
      expect(api.camera.position.x).toBe(-150);
      expect(api.camera.position.z).toBe(-350);

      const chatLog = document.getElementById('chat-log');
      expect(chatLog?.innerHTML).toContain('Teleported to cherry');
    });

    it('should allow teleportation to floating islands and obsidian ring', () => {
      api.startNewWorld();
      api.cheatsEnabled = true;

      const chatInput = document.getElementById('chat-input') as HTMLInputElement;

      // Teleport to floating islands (above main spawn)
      chatInput.value = '/tp floating';
      api.sendChatMessage();
      expect(api.camera.position.x).toBe(0);
      expect(api.camera.position.y).toBeCloseTo(502.6, 1);
      expect(api.camera.position.z).toBe(0);

      // Teleporting back to forest from floating islands should place player on ground forest level (y < 10)
      chatInput.value = '/tp forest';
      api.sendChatMessage();
      expect(api.camera.position.x).toBe(0);
      expect(api.camera.position.z).toBe(0);
      expect(api.camera.position.y).toBeLessThan(20);

      // Support custom coordinates teleporting
      chatInput.value = '/tp -50 40';
      api.sendChatMessage();
      expect(api.camera.position.x).toBe(-50);
      expect(api.camera.position.z).toBe(40);
    });

    it('should block teleportation and night commands when cheats are disabled', () => {
      api.startNewWorld();
      api.cheatsEnabled = false;

      const chatInput = document.getElementById('chat-input') as HTMLInputElement;
      chatInput.value = '/tp cherry';

      api.sendChatMessage();

      // Position should not change from spawn coordinates (60, 20)
      expect(api.camera.position.x).toBe(60);

      const chatLog = document.getElementById('chat-log');
      expect(chatLog?.innerHTML).toContain('Cheats are disabled in this world!');
    });
  });

  // ----------------------------------------------------
  // Feature Group 6: Joseph Mode Modifiers
  // ----------------------------------------------------
  describe('Joseph Mode Custom Mechanics', () => {
    it('should correctly configure the myAppearance object and detect Joseph mode', () => {
      api.startNewWorld();
      expect(api.myAppearance).toBeDefined();
      expect(api.myAppearance.name).toBeDefined();
      
      api.myAppearance.name = 'Joseph';
      expect((api.myAppearance.name || '').toLowerCase().includes('joseph')).toBe(true);
      
      api.myAppearance.name = 'Alex';
      expect((api.myAppearance.name || '').toLowerCase().includes('joseph')).toBe(false);
    });
  });

  describe('session admin controls', () => {
    const say = (text: string) => {
      (document.getElementById('chat-input') as HTMLInputElement).value = text;
      api.sendChatMessage();
    };
    const unlock = () => {
      api.myAppearance.name = 'IsaacT';
      say('/admin1'); say('IsaacT is cool'); say('1234554321567890098765');
      expect(api.adminUnlocked).toBe(true);
    };
    const tap = (code: string, repeat = false) => api.onKeyDown({code, repeat, preventDefault() {}});

    it('gates X-ray, supports X, and removes the overlay on disable and session reset', () => {
      api.startNewWorld();
      tap('KeyX');
      const button = document.getElementById('btn-admin-xray')!;
      expect(button.style.display).toBe('none');
      (window as any).toggleAdminXray();
      expect(api.scene.getObjectByName('admin-xray')).toBeUndefined();
      tap('KeyX'); unlock(); tap('KeyX');
      expect(button.style.display).not.toBe('none');
      (window as any).toggleAdminXray();
      expect(button.getAttribute('aria-pressed')).toBe('true');
      expect(api.scene.getObjectByName('admin-xray')).toBeDefined();
      const stone = { x: 12345, y: 4, z: 12345, type: 'iron_ore', mesh: { visible: true } };
      api.worldStones.push(stone); api.refreshXray();
      const hasStone = () => api.scene.getObjectByName('admin-xray').children.some((m: any) => m.position.x === stone.x && m.position.z === stone.z);
      expect(hasStone()).toBe(true);
      stone.mesh.visible = false; api.refreshXray();
      expect(hasStone()).toBe(false);
      api.worldStones.pop();
      (window as any).toggleAdminXray();
      expect(api.scene.getObjectByName('admin-xray')).toBeUndefined();
      (window as any).toggleAdminXray();
      api.autoSaveAndExit(true);
      expect(api.scene.getObjectByName('admin-xray')).toBeUndefined();
      expect(button.getAttribute('aria-pressed')).toBe('false');
    });

    it('gates the catalog, audits every recipe/drop/placeable, and resets access with the session', () => {
      api.startNewWorld();
      api.toggleInventoryOverlay();
      const button = document.getElementById('btn-admin-item-menu')!;
      const menu = document.getElementById('admin-item-menu')!;
      expect(button.style.display).toBe('none');
      api.openAdminItemMenu(); api.grantAdminItem('gold_block');
      expect(menu.style.display).toBe('none');
      expect(api.hotbarItems).not.toContain('gold_block');
      unlock();
      api.toggleInventoryOverlay(); api.toggleInventoryOverlay();
      expect(button.style.display).not.toBe('none');
      api.openAdminItemMenu();
      const types = api.adminItemTypes;
      expect(new Set(types).size).toBe(types.length);
      for (const recipe of api.recipes) for (const item of [...recipe.inputs, ...recipe.outputs]) expect(types).toContain(item.type);
      for (const type of ['raw_gold', 'gold_lump', 'gold_nugget', 'iron_block', 'gold_block', 'brick_block', 'shield', 'elementium_ore', 'fishing_rod', 'string', 'coral', 'sand', 'yellow_mushroom', 'black_mushroom', 'red_mushroom', 'green_mushroom', 'turtle_shell', 'cooked_fish']) expect(types).toContain(type);
      expect(document.querySelectorAll('.admin-item-card')).toHaveLength(types.length);
      expect([...document.querySelectorAll('.admin-item-card img')].every(img => img.getAttribute('src'))).toBe(true);
      api.autoSaveAndExit(true);
      expect(api.adminUnlocked).toBe(false);
      expect(menu.style.display).toBe('none');
      expect(document.getElementById('large-inventory-overlay')!.style.display).toBe('none');
      expect(button.style.display).toBe('none');
      api.grantAdminItem('gold_block');
      expect(api.hotbarItems).not.toContain('gold_block');
    });

    it('searches immediately without gameplay shortcuts, shows empty results, and navigates back', () => {
      api.startNewWorld(); unlock(); api.toggleInventoryOverlay(); api.openAdminItemMenu();
      const search = document.getElementById('admin-item-search') as HTMLInputElement;
      expect(document.activeElement).toBe(search);
      search.value = '  IrOn  '; api.renderAdminItemCatalog();
      expect(document.querySelectorAll('.admin-item-card').length).toBeGreaterThan(0);
      expect([...document.querySelectorAll('.admin-item-name')].every(el => el.textContent!.toLowerCase().includes('iron'))).toBe(true);
      for (const code of ['KeyE', 'KeyT', 'KeyN', 'KeyQ', 'Space', 'Digit2']) tap(code);
      expect(document.getElementById('large-inventory-overlay')!.style.display).toBe('flex');
      expect(document.activeElement).toBe(search);
      expect(api.adminFlying).toBe(false);
      search.value = '<no matching item>'; api.renderAdminItemCatalog();
      expect(document.querySelectorAll('.admin-item-card')).toHaveLength(0);
      expect(document.getElementById('admin-item-catalog')!.textContent).toContain('No items found');
      api.closeAdminItemMenu();
      expect(document.getElementById('inventory-slots-panel')!.style.display).toBe('flex');
      expect(document.getElementById('admin-item-menu')!.style.display).toBe('none');
      expect(search.value).toBe('');
      api.openAdminItemMenu(); search.blur(); tap('KeyE');
      expect(document.getElementById('large-inventory-overlay')!.style.display).toBe('none');
      tap('KeyE');
      expect(document.getElementById('inventory-slots-panel')!.style.display).toBe('flex');
    });

    it('grants stacks and full-durability tools, preserves cursor items, and never overwrites a full inventory', () => {
      api.startNewWorld(); unlock(); api.toggleInventoryOverlay();
      api.onInventorySlotClick('hotbar', 0);
      expect(api.heldItem.type).toBe('wooden_axe');
      api.openAdminItemMenu();
      expect(api.heldItem).toBeNull();
      expect(api.hotbarItems).toContain('wooden_axe');
      api.grantAdminItem('gold_block');
      expect(api.hotbarCounts[api.hotbarItems.indexOf('gold_block')]).toBe(64);
      api.grantAdminItem('iron_pickaxe');
      const toolIndex = api.hotbarItems.indexOf('iron_pickaxe');
      expect(api.hotbarCounts[toolIndex]).toBe(1);
      expect(api.hotbarDurability[toolIndex]).toBe(250);
      api.hotbarItems.fill('stone'); api.hotbarCounts.fill(64);
      api.inventoryItems.fill('stone'); api.inventoryCounts.fill(64);
      const before = JSON.stringify([api.hotbarItems, api.hotbarCounts, api.inventoryItems, api.inventoryCounts]);
      const drops = api.droppedFoods.length;
      api.grantAdminItem('iron_pickaxe');
      expect(JSON.stringify([api.hotbarItems, api.hotbarCounts, api.inventoryItems, api.inventoryCounts])).toBe(before);
      expect(document.getElementById('admin-item-feedback')!.textContent).toContain('Inventory full');
      expect(api.droppedFoods).toHaveLength(drops);
      api.hotbarCounts[0] = 60;
      api.grantAdminItem('stone');
      expect(api.hotbarCounts[0]).toBe(64);
      expect(document.getElementById('admin-item-feedback')!.textContent).toContain('Added 4 × Stone');
      api.inventoryItems[0] = null; api.inventoryCounts[0] = 0;
      api.grantAdminItem('bow');
      expect(api.inventoryItems[0]).toBe('bow');
      expect(api.inventoryCounts[0]).toBe(1);
      expect(api.inventoryDurability[0]).toBe(380);
      api.grantAdminItem('made_up_item');
      expect(api.inventoryItems).not.toContain('made_up_item');
    });

    it('requires exact name and answers, resets wrong attempts and keeps the entire challenge private', () => {
      api.startNewWorld(); api.cheatsEnabled = false;
      const send = vi.fn(); api.isConnected = true; api.connection = {open: true, send};
      for (const name of ['isaacT', 'Isaact', 'Super_IsaacT', 'Steve']) {
        api.myAppearance.name = name; say('/admin1');
        expect(api.adminUnlocked).toBe(false);
      }
      api.myAppearance.name = 'IsaacT';
      say('/admin1');
      expect(document.getElementById('chat-log')!.textContent).toContain('what friut do you like');
      say('isaact is cool');
      expect(document.getElementById('chat-log')!.textContent).toContain('challenge reset');
      say('/admin1'); say('IsaacT is cool');
      expect(document.getElementById('chat-log')!.textContent).toContain('drowssap');
      say('1234554321567890098765 ');
      expect(api.adminUnlocked).toBe(false);
      unlock();
      expect(api.currentGameMode).toBe('survival');
      expect(api.cheatsEnabled).toBe(false);
      api.startGame(); expect(api.adminUnlocked).toBe(true);
      expect(send.mock.calls.some(([packet]) => JSON.parse(packet).type === 'chat-msg')).toBe(false);
      expect(document.getElementById('chat-log')!.textContent).not.toContain('1234554321567890098765');
      expect(document.getElementById('admin-status')!.textContent).toContain('∞ HP');
      say('hello world');
      expect(send.mock.calls.some(([packet]) => JSON.parse(packet).type === 'chat-msg' && JSON.parse(packet).text === 'hello world')).toBe(true);
    });

    it('does not grant the old name-based immunity before unlock', () => {
      api.startNewWorld();
      for (const name of ['IsaacT', 'isaacT', 'Super_isaacT_Player', 'Steve']) {
        api.myAppearance.name = name; api.myHealth = 100;
        api.takeDamage(20, 0, 0, 'Killed by Zombie!');
        expect(api.myHealth).toBe(80);
      }
    });

    it('blocks all damage entry points, including remote attacks, direct deaths, poison and fire', () => {
      api.startNewWorld(); unlock();
      const reasons = ['Killed by Opponent!', 'Fell from a high place', 'Dissolved in Quantum Pool!',
        'Starved to death!', 'Killed by Explosion!', 'Devoured by Crystal Leviathan!',
        'Killed by Zombie!', 'Shot by Skeleton!', 'Stung to death by Bees!',
        'Bitten by a cactus snake!', 'Whacked into oblivion by an Obsidian Tentacle!'];
      for (const reason of reasons) { api.takeDamage(9999, 40, 40, reason); expect(api.myHealth).toBe(100); }
      api.handleNetworkMessage(JSON.stringify({type: 'hit', damage: 9999, knockbackX: 10, knockbackZ: 10}));
      api.handleNetworkMessage(JSON.stringify({type: 'win-state'}));
      api.declareLoser('Defeated by Opponent!');
      api.handleFallLanding(200, true);
      api.cactusPoisons.push({elapsed: 0, ticks: 0}); api.updateCactusSnakes(10);
      api.myBurnTime = 10; api.updatePlayerBurning(1);
      const can = {x: 100, z: 100, radius: 2}; api.trashCans.push(can);
      api.camera.position.set(can.x, api.getTerrainHeight(can.x, can.z), can.z); api.checkTrashCans();
      expect(api.myHealth).toBe(100);
      expect(api.recoveryTime).toBeNull(); expect(api.mountainTumble).toBeNull();
    });

    it('toggles flight with fresh double taps, rises, descends, hovers and preserves mode', () => {
      api.startNewWorld(); api.currentGameMode = 'freedom'; unlock();
      expect(api.currentGameMode).toBe('freedom');
      (document.activeElement as HTMLElement)?.blur();
      tap('Space'); tap('Space', true); expect(api.adminFlying).toBe(false);
      api.onKeyUp({code: 'Space'}); tap('Space'); expect(api.adminFlying).toBe(true);
      const y = api.camera.position.y; api.updatePlayerPhysics(0.1); expect(api.camera.position.y).toBeGreaterThan(y);
      api.onKeyUp({code: 'Space'}); const hover = api.camera.position.y;
      api.updatePlayerPhysics(0.1); expect(api.camera.position.y).toBe(hover);
      tap('ShiftLeft'); api.updatePlayerPhysics(0.1); expect(api.camera.position.y).toBeLessThan(hover);
      api.onKeyUp({code: 'ShiftLeft'});
      tap('Space'); api.onKeyUp({code: 'Space'}); tap('Space'); expect(api.adminFlying).toBe(false);
      expect(api.currentGameMode).toBe('freedom');
    });

    it('clears unlocked and pending access on exit, reload and new worlds without saving it', () => {
      api.startNewWorld(); unlock(); api.saveWorld(false);
      const save = api.getSavedWorlds()[0];
      expect(JSON.stringify(save)).not.toMatch(/adminUnlocked|adminStage|adminFlying|1234554321567890098765/);
      api.autoSaveAndExit(true); expect(api.adminUnlocked).toBe(false);
      expect(document.getElementById('admin-status')).toBeNull();
      api.loadWorld(save.id); expect(api.adminUnlocked).toBe(false);
      say('/admin1'); api.autoSaveAndExit(true); api.loadWorld(save.id);
      say('IsaacT is cool'); say('1234554321567890098765'); expect(api.adminUnlocked).toBe(false);
      unlock(); api.startNewWorld(); expect(api.adminUnlocked).toBe(false);
    });

    it('kills each hostile mob in one melee hit including armored guards and settling mimics', () => {
      api.startNewWorld(); unlock(); api.isHost = true;
      api.zombies.splice(0); api.animals.splice(0); api.villagers.splice(0); api.cactusSnakes.splice(0); api.crystalLeviathans.splice(0);
      api.camera.position.set(100, 10, 100); api.camera.rotation.set(0, 0, 0);
      for (const type of ['zombie', 'skeleton', 'creeper', 'stronghold_guard', 'house_mimic', 'crawling_tree', 'mimic_mushroom', 'error404']) {
        const mesh = api.createZombieMesh(); mesh.position.set(100, 8.4, 99);
        const mob = {id: type, type, mesh, health: 800, isDead: false, state: 'standing', wakeUpTime: Infinity};
        api.zombies.push(mob); api.checkHit(4, 5, 0);
        expect(mob.health, type).toBe(0); expect(mob.isDead, type).toBe(true);
        api.zombies.splice(0);
      }
    });

    it('kills all passive animals, villagers, bees, cactus snakes, leviathans and quantum cubes in one hit', () => {
      api.startNewWorld(); unlock(); api.isHost = true;
      const leviathan = api.crystalLeviathans[0];
      api.zombies.splice(0); api.animals.splice(0); api.villagers.splice(0); api.cactusSnakes.splice(0); api.crystalLeviathans.splice(0); api.bees.splice(0); api.quantumCubes.splice(0);
      api.camera.position.set(100, 10, 100); api.camera.rotation.set(0, 0, 0);
      for (const [type, maker] of [['pig','createPigMesh'],['cow','createCowMesh'],['sheep','createSheepMesh'],['chicken','createChickenMesh'],['turtle','createTurtleMesh'],['horse','createHorseMesh'],['chunk_mimic','createPigMesh']]) {
        const mesh = api[maker](); mesh.position.set(100, 8.4, 99);
        const mob = {id:type,type,mesh,health:800,isDead:false}; api.animals.push(mob);
        api.checkHit(4, 5, 0); expect(mob.health, type).toBe(0); expect(mob.isDead, type).toBe(true); api.animals.splice(0);
      }
      const villager = {id:'v',mesh:api.createVillagerMesh(),health:40,isDead:false};
      villager.mesh.position.set(100,8.4,99); api.villagers.push(villager); api.checkHit(4,5,0);
      expect(villager.isDead).toBe(true); api.villagers.splice(0);
      const bee = {id:'b',mesh:api.createBeeMesh(),pos:new THREE.Vector3(100,10,99),hp:30};
      api.bees.push(bee); api.checkHit(4,5,0); expect(bee.hp).toBe(0); api.bees.splice(0);
      const root = new THREE.Group(); root.position.set(100,8.4,99);
      api.createCactusSnake(root,new THREE.MeshStandardMaterial());
      const snake=api.cactusSnakes[0]; snake.head.position.set(100,10,99); api.checkHit(4,5,0);
      expect(snake.dead).toBe(true); expect(snake.health).toBe(0); api.cactusSnakes.splice(0);
      leviathan.pos.set(100,10,99); leviathan.state='hovering'; api.crystalLeviathans.push(leviathan);
      api.checkHit(4,5,0); expect(leviathan.hp).toBe(0); api.crystalLeviathans.splice(0);
      const mesh = new THREE.Group();mesh.position.set(100,8.4,99);api.scene.add(mesh);
      const cube={id:'cube',mesh,hp:40,vx:0,vz:0};api.quantumCubes.push(cube);api.checkHit(4,5,0);
      expect(api.quantumCubes).not.toContain(cube);
    });

    it('keeps non-admin melee damage normal and grants admin one-hit arrows', () => {
      api.startNewWorld(); api.isHost=true;
      api.zombies.splice(0);api.animals.splice(0);api.villagers.splice(0);api.cactusSnakes.splice(0);api.crystalLeviathans.splice(0);api.bees.splice(0);
      const y=api.getTerrainHeight(100,100)+10;
      api.camera.position.set(100,y,100);api.camera.rotation.set(0,0,0);
      const mesh=api.createZombieMesh();mesh.position.set(100,y-1.6,99);
      const mob={id:'arrow-target',type:'zombie',mesh,health:800,isDead:false};api.zombies.push(mob);
      api.checkHit(4,5,0);expect(mob.health).toBe(795);
      unlock();
      const arrow={mesh:new THREE.Group(),pos:mesh.position.clone().add(new THREE.Vector3(0,1,0)),vel:new THREE.Vector3(0,0,-1)};
      api.localArrows.push(arrow);api.updateProjectiles(0);
      expect(mob.health).toBe(0);expect(mob.isDead).toBe(true);
    });

    it('sends guest one-hit attacks through normal peer packets and host applies them without sharing unlock', () => {
      api.startNewWorld(); unlock();
      api.zombies.splice(0); api.animals.splice(0); api.villagers.splice(0); api.cactusSnakes.splice(0); api.crystalLeviathans.splice(0);
      api.camera.position.set(100, 10, 100); api.camera.rotation.set(0, 0, 0);
      const mesh = api.createStrongholdGuardMesh(); mesh.position.set(100, 8.4, 99);
      mesh.zombieType = 'stronghold_guard'; api.clientZombies.set('peer-guard', mesh);
      const send = vi.fn(); api.isHost = false; api.isConnected = true; api.connection = {open:true, send};
      api.checkHit(4, 5, 0);
      const packet = send.mock.calls.map(([msg]) => JSON.parse(msg)).find(msg => msg.type === 'damage-zombie');
      expect(packet.damage).toBe(Number.MAX_SAFE_INTEGER);
      api.autoSaveAndExit(true); api.gameActive = true; api.isHost = true;
      const guard = {id:'peer-guard', type:'stronghold_guard', mesh, health:300, isDead:false}; api.zombies.push(guard);
      api.handleNetworkMessage(JSON.stringify(packet));
      expect(guard.health).toBe(0); expect(guard.isDead).toBe(true); expect(api.adminUnlocked).toBe(false);
    });
  });

  // ----------------------------------------------------
  // Feature Group 7: Wooden Axe Preservation & Mimic Settle Down
  // ----------------------------------------------------
  describe('Wooden Axe Preservation & Mimic Settle Down Mechanics', () => {
    it('should not drop wooden axe on death but drop other items', () => {
      api.startNewWorld();

      // Clear hotbar and inventory
      api.hotbarItems.fill(null);
      api.hotbarCounts.fill(0);
      api.inventoryItems.fill(null);
      api.inventoryCounts.fill(0);

      // Add a wooden axe and another item
      api.hotbarItems[0] = 'wooden_axe';
      api.hotbarCounts[0] = 1;
      api.hotbarItems[1] = 'apple';
      api.hotbarCounts[1] = 5;

      // Force player death
      api.takeDamage(200);

      // Verify player health is 0, apple is cleared/dropped, but wooden axe remains
      expect(api.myHealth).toBe(0);
      expect(api.hotbarItems[1]).toBeNull();
      expect(api.hotbarItems[0]).toBe('wooden_axe');
      expect(api.hotbarCounts[0]).toBe(1);
    });

    it('should settle mimic tree on defeat and go dormant for 2 days', () => {
      api.startNewWorld();

      // Clear zombies and insert a custom mimic tree
      api.zombies.length = 0;
      const mimic = {
        id: 'test_mimic_tree',
        mesh: new THREE.Group(),
        type: 'crawling_tree',
        x: 60,
        y: 10,
        z: 20,
        startX: 60,
        startY: 10,
        startZ: 20,
        ry: 0,
        lastAttackTime: 0,
        isAttacking: false,
        attackAnimTime: 0,
        health: 50,
        maxHealth: 50,
        burnTime: 0,
        kx: 0,
        kz: 0,
        isDead: false,
        deathTime: 0,
        state: 'chasing',
        stateTime: 0,
        chaseDuration: 15,
        attackAnimProgress: 0,
        isWandering: false,
        wanderTargetX: 0,
        wanderTargetZ: 0,
        isFleeing: false,
        nextWanderTime: Date.now() + 100000,
        wakeUpTime: null as number | null
      };
      mimic.mesh.position.set(65, 10, 25);
      api.zombies.push(mimic);

      // Send damage message to reduce health to 0
      const damageMsg = JSON.stringify({
        type: 'damage-zombie',
        id: 'test_mimic_tree',
        damage: 50,
        kx: 1,
        kz: 1
      });
      api.handleNetworkMessage(damageMsg);

      // Verify mimic settles down: health reset to 50, state is settled, wakeUpTime is set, isDead is false
      expect(mimic.health).toBe(50);
      expect(mimic.isDead).toBe(false);
      expect(mimic.state).toBe('settled');
      expect(mimic.wakeUpTime).toBeGreaterThan(Date.now());
    });
  });

  describe('Capital stronghold integration', () => {
    it('relocates only surviving generated metals, keeps player builds, and persists the layout', () => {
      api.startNewWorld();
      for (const slot of CAPITAL_METALS) {
        const obj = api.placedObjects.find((placed: any) => placed.id === slot.id);
        expect(obj.pos.toArray()).toEqual([slot.x, api.CAPITAL.baseY, slot.z]);
      }
      const checkBanners = () => {
        const capital = api.scene.getObjectByName('capitalStronghold');
        const banners = capital.children.filter((child: any) => child.name.startsWith('capitalEntranceBanner_'));
        expect(banners.map((banner: any) => banner.position.x - api.CAPITAL.x)).toEqual([-4, 4]);
        for (const banner of banners) {
          expect(banner.getObjectByName('bannerCloth').material.map).toBeInstanceOf(THREE.CanvasTexture);
        }
      };
      checkBanners();
      api.saveWorld(false);
      const save = api.getSavedWorlds()[0];
      const [blocked, harvested, , adjacentIron] = CAPITAL_METALS;
      save.placedObjects = save.placedObjects.filter((obj: any) => obj.id !== harvested.id);
      for (const obj of save.placedObjects) {
        const slot = CAPITAL_METALS.find(slot => slot.id === obj.id);
        if (slot) obj.x = slot.legacyX;
      }
      const playerBuild = { id: 'player-build', type: 'crafting_bench', x: blocked.x, y: api.CAPITAL.baseY, z: blocked.z };
      const playerMetal = { ...playerBuild, id: 'player-metal', type: 'gold_block', x: harvested.legacyX, z: harvested.z };
      save.placedObjects.push(playerBuild, playerMetal);
      api.saveWorldsList([save]);
      api.loadWorld(save.id);
      checkBanners();
      const migrated = api.getSavedWorlds()[0].placedObjects;
      expect(migrated.filter((obj: any) => CAPITAL_METALS.some(slot => slot.id === obj.id))).toHaveLength(9);
      expect(migrated.find((obj: any) => obj.id === harvested.id)).toBeUndefined();
      for (const slot of CAPITAL_METALS.filter(slot => ![blocked, harvested, adjacentIron].includes(slot))) {
        expect(migrated.find((obj: any) => obj.id === slot.id)).toMatchObject({ x: slot.x, z: slot.z });
      }
      for (const playerObject of [playerBuild, playerMetal]) {
        expect(migrated.find((obj: any) => obj.id === playerObject.id)).toMatchObject(playerObject);
      }
      const diverted = [blocked, adjacentIron].map(slot => migrated.find((obj: any) => obj.id === slot.id));
      for (const block of diverted) {
        expect(block.x).toBeGreaterThan(api.CAPITAL.x);
        expect(Math.abs(block.x - blocked.x) >= 1.25 || Math.abs(block.z - blocked.z) >= .8).toBe(true);
      }
      expect(new Set(diverted.map(block => `${block.x},${block.z}`)).size).toBe(2);
      api.loadWorld(save.id);
      const reloaded = api.placedObjects.find((obj: any) => obj.id === blocked.id);
      expect(reloaded.pos.toArray()).toEqual([diverted[0].x, diverted[0].y, diverted[0].z]);
      expect(api.ensureCapitalObjects()).toBe(false);
    });

    it('renders lit wall torches in new and existing worlds and on guests', () => {
      const check = () => {
        const capital = api.scene.getObjectByName('capitalStronghold');
        const torches = capital.children.filter((child: any) => child.name.startsWith('capitalWallTorch_'));
        expect(torches.map((torch: any) => torch.position.toArray())).toEqual([
          ...[-14, -4, 4, 14].map(x => [-3480 + x, 5.2, 3930 - 6.48]),
          ...[-3, 7].map(x => [-3480 + x, 5.2, 3930 - 19.48])
        ]);
        for (const torch of torches) {
          const flame = torch.getObjectByName('torchFlame');
          expect(flame.visible).toBe(true);
          expect(flame.children.some((child: any) => child.isPointLight && child.color.getHex() === 0xffa23b)).toBe(true);
        }
      };
      api.startNewWorld(); check();
      api.saveWorldsList([{ id: 'legacy-capital-torches', worldName: 'Old world', mpCode: 'OLD', placedObjects: [] }]);
      api.loadWorld('legacy-capital-torches'); check();
      api.isHost = false;
      api.loadWorld('legacy-capital-torches'); check();
    });

    it('keeps torch flames visible and restores their lighting on approach to the capital', () => {
      api.startNewWorld();
      const capital = api.scene.getObjectByName('capitalStronghold') as THREE.Group;
      const torches: THREE.PointLight[] = [];
      capital.traverse(object => {
        if (object instanceof THREE.PointLight) torches.push(object);
      });
      expect(torches).toHaveLength(6 + CAPITAL_THIRD_TORCHES.length + CAPITAL_FOURTH_TORCHES.length + CAPITAL_TOWER_TORCHES.length);
      expect(torches.every(light => !light.visible && light.parent?.visible)).toBe(true);

      const { x, baseY, z } = api.CAPITAL;
      const frame = animationCallbacks.at(-1)!;
      api.camera.position.set(x, baseY + 1.6, z + 30);
      frame(0);
      expect(torches.every(light => light.visible)).toBe(true);
      expect(torches.some(light => light.intensity === 2)).toBe(true);

      api.camera.position.z = z + 50;
      api.camera.rotation.y = Math.PI;
      frame(0);
      expect(torches.every(light => light.visible && light.intensity === 0)).toBe(true);

      api.camera.rotation.y = 0;
      frame(0);
      expect(torches.some(light => light.intensity === 2)).toBe(true);

      api.camera.position.set(60, 2, 20);
      frame(0);
      expect(torches.every(light => !light.visible && light.parent?.visible)).toBe(true);
    });

    it('generates furnishings once, keeps the chosen respawn, and migrates old saves', () => {
      api.startNewWorld();
      expect(api.placedObjects.filter((o: any) => o.id.startsWith('capital_') && !o.id.startsWith('capital_pen_'))).toHaveLength(58);
      expect(api.respawnPoint).toBeNull();
      expect(api.ensureCapitalObjects()).toBe(false);
      api.saveWorld(false);
      const save = api.getSavedWorlds()[0];
      delete save.capitalObjectsGenerated;
      delete save.capitalExtraBedsGenerated;
      delete save.capitalGapBedsGenerated;
      delete save.capitalMiddleBedsGenerated;
      save.placedObjects = save.placedObjects.filter((o: any) => !o.id.startsWith('capital_'));
      api.saveWorldsList([save]);
      api.loadWorld(save.id);
      expect(api.capitalObjectsGenerated).toBe(true);
      expect(api.placedObjects.filter((o: any) => o.id.startsWith('capital_') && !o.id.startsWith('capital_pen_'))).toHaveLength(58);
      expect(api.getSavedWorlds()[0].capitalObjectsGenerated).toBe(true);
    });
    it('migrates extra beds once without replacing player changes or occupied spaces', () => {
      api.startNewWorld();
      api.respawnPoint = { x: 60, y: 3, z: 20, inCave: false };
      api.saveWorld(false);
      const legacy = api.getSavedWorlds()[0];
      delete legacy.capitalExtraBedsGenerated;
      legacy.placedObjects = legacy.placedObjects.filter((o: any) =>
        !/^capital_bed_[01]_[3-7]$/.test(o.id) && o.id !== 'capital_bed_0_0' && o.id !== 'capital_gold_0');
      legacy.placedObjects.push({ id: 'player-block', type: 'planks', x: -3480 + 9.9, y: 3, z: 3930 - 17.8, inCave: false });
      api.saveWorldsList([legacy]); api.loadWorld(legacy.id);
      expect(api.placedObjects.find((o: any) => o.id === 'player-block')).toBeDefined();
      expect(api.placedObjects.find((o: any) => o.id === 'capital_bed_0_3')).toBeUndefined();
      expect(api.placedObjects.find((o: any) => o.id === 'capital_bed_0_0')).toBeUndefined();
      expect(api.placedObjects.find((o: any) => o.id === 'capital_gold_0')).toBeUndefined();
      expect(api.placedObjects.filter((o: any) => /^capital_bed_[01]_[3-7]$/.test(o.id))).toHaveLength(9);
      expect(api.respawnPoint.x).toBe(60);
      const migrated = api.getSavedWorlds()[0];
      expect(migrated.capitalExtraBedsGenerated).toBe(true);
      migrated.placedObjects = migrated.placedObjects.filter((o: any) => o.id !== 'capital_bed_1_3' && o.id !== 'player-block');
      api.saveWorldsList([migrated]); api.loadWorld(legacy.id);
      expect(api.placedObjects.find((o: any) => o.id === 'capital_bed_1_3')).toBeUndefined();
      expect(api.placedObjects.find((o: any) => o.id === 'capital_bed_0_3')).toBeUndefined();
      expect(api.ensureCapitalObjects()).toBe(false);
    });
    it('migrates the three gap beds per row once without disturbing occupied positions', () => {
      api.startNewWorld(); api.saveWorld(false);
      const save = api.getSavedWorlds()[0];
      delete save.capitalGapBedsGenerated;
      save.placedObjects = save.placedObjects.filter((o: any) => !/^capital_bed_[01]_(8|9|10)$/.test(o.id) && o.id !== 'capital_bed_0_0');
      save.placedObjects.push({ id: 'player-gap-block', type: 'planks', x: -3480 + 12.1, y: 3, z: 3930 - 17.8, inCave: false });
      api.saveWorldsList([save]); api.loadWorld(save.id);
      expect(api.placedObjects.filter((o: any) => /^capital_bed_[01]_(8|9|10)$/.test(o.id))).toHaveLength(5);
      expect(api.placedObjects.find((o: any) => o.id === 'capital_bed_0_8')).toBeUndefined();
      expect(api.placedObjects.find((o: any) => o.id === 'capital_bed_0_0')).toBeUndefined();
      expect(api.placedObjects.find((o: any) => o.id === 'player-gap-block')).toBeDefined();
      const migrated = api.getSavedWorlds()[0]; expect(migrated.capitalGapBedsGenerated).toBe(true);
      migrated.placedObjects = migrated.placedObjects.filter((o: any) => o.id !== 'capital_bed_1_8' && o.id !== 'player-gap-block');
      api.saveWorldsList([migrated]); api.loadWorld(save.id);
      expect(api.placedObjects.find((o: any) => o.id === 'capital_bed_1_8')).toBeUndefined();
      expect(api.placedObjects.find((o: any) => o.id === 'capital_bed_0_8')).toBeUndefined();
      expect(api.ensureCapitalObjects()).toBe(false);
    });
    it('adds middle rows to existing worlds only once, respecting occupied spaces', () => {
      api.startNewWorld(); api.respawnPoint = { x: 60, y: 3, z: 20, inCave: false }; api.saveWorld(false);
      const save = api.getSavedWorlds()[0]; delete save.capitalMiddleBedsGenerated;
      save.placedObjects = save.placedObjects.filter((o: any) => !o.id.startsWith('capital_bed_middle_') && o.id !== 'capital_bed_0_0');
      save.placedObjects.push({ id: 'player-middle-block', type: 'planks', x: -3480 + 5.5, y: 3, z: 3930 - 17.8 + 7 / 3, inCave: false });
      api.saveWorldsList([save]); api.loadWorld(save.id);
      expect(api.placedObjects.filter((o: any) => o.id.startsWith('capital_bed_middle_'))).toHaveLength(21);
      expect(api.placedObjects.find((o: any) => o.id === 'player-middle-block')).toBeDefined();
      expect(api.placedObjects.find((o: any) => o.id === 'capital_bed_0_0')).toBeUndefined();
      expect(api.respawnPoint.x).toBe(60);
      const migrated = api.getSavedWorlds()[0]; expect(migrated.capitalMiddleBedsGenerated).toBe(true);
      migrated.placedObjects = migrated.placedObjects.filter((o: any) => o.id !== 'capital_bed_middle_1_0' && o.id !== 'player-middle-block');
      api.saveWorldsList([migrated]); api.loadWorld(save.id);
      expect(api.placedObjects.find((o: any) => o.id === 'capital_bed_middle_1_0')).toBeUndefined();
      expect(api.placedObjects.find((o: any) => o.id === 'capital_bed_middle_0_0')).toBeUndefined();
      expect(api.ensureCapitalObjects()).toBe(false);
    });
    it('persists looted chests, removed stockpile blocks, furnace state and bed rotation', () => {
      api.startNewWorld();
      const chest = api.placedObjects.find((o: any) => o.id === 'capital_chest_west');
      api.openChestUI(chest); api.closeChestUI();
      chest.chestInventoryItems[0] = 'gold_ingot'; chest.chestInventoryCounts[0] = 9;
      const furnace = api.placedObjects.find((o: any) => o.id === 'capital_furnace');
      furnace.furnaceState = { inputType: 'iron_ore', inputCount: 2, progress: 3 };
      const idx = api.placedObjects.findIndex((o: any) => o.id === 'capital_gold_0');
      api.scene.remove(api.placedObjects[idx].mesh); api.placedObjects.splice(idx, 1);
      api.respawnPoint = { x: 60, y: 3, z: 20, inCave: false };
      api.saveWorld(false); const save = api.getSavedWorlds()[0];
      api.loadWorld(save.id); api.ensureCapitalObjects();
      expect(api.placedObjects.find((o: any) => o.id === 'capital_gold_0')).toBeUndefined();
      expect(api.placedObjects.find((o: any) => o.id === chest.id).chestInventoryCounts[0]).toBe(9);
      expect(api.placedObjects.find((o: any) => o.id === furnace.id).furnaceState.progress).toBe(3);
      expect(api.placedObjects.filter((o: any) => o.id.startsWith('capital_bed')).every((o: any) => o.mesh.rotation.y === 0)).toBe(true);
      expect(api.respawnPoint.x).toBe(60);
    });
    it('rolls both capital chests independently and preserves depletion across repeated reloads', () => {
      const roll = vi.spyOn(strongholdLoot, 'rollStrongholdLoot')
        .mockReturnValueOnce([{ type: 'iron_sword', count: 1 }])
        .mockReturnValueOnce([{ type: 'brick_block', count: 1 }]);
      api.startNewWorld();
      const save = api.getSavedWorlds()[0];
      const west = () => api.placedObjects.find((o: any) => o.id === 'capital_chest_west');
      const east = () => api.placedObjects.find((o: any) => o.id === 'capital_chest_east');
      expect(save.capitalChestLootInitialized).toBe(true);
      expect(west().chestInventoryItems[0]).toBe('iron_sword');
      expect(west().chestInventoryDurability[0]).toBeGreaterThan(0);
      expect(east().chestInventoryItems[0]).toBe('brick_block');
      expect(east().chestInventoryCounts[0]).toBe(1);
      expect(east().chestInventoryDurability[0]).toBeNull();
      api.openChestUI(west());
      api.onChestSlotClick(0);
      api.closeChestUI(false);
      for (let i = 0; i < 2; i++) {
        api.loadWorld(save.id);
        expect(west().chestInventoryItems.every((item: unknown) => item === null)).toBe(true);
        expect(east().chestInventoryCounts[0]).toBe(1);
        expect(api.countItem('iron_sword')).toBe(1);
      }
      expect(roll).toHaveBeenCalledTimes(4);
    });

    it.each(['stocked', 'removed'])('seeds an empty legacy chest once with the other chest %s', eastState => {
      api.startNewWorld();
      const save = api.getSavedWorlds()[0];
      delete save.capitalChestLootInitialized;
      const west = save.placedObjects.find((o: any) => o.id === 'capital_chest_west');
      const east = save.placedObjects.find((o: any) => o.id === 'capital_chest_east');
      Object.assign(west, {
        chestInventoryItems: new Array(27).fill(null),
        chestInventoryCounts: new Array(27).fill(0),
        chestInventoryDurability: null
      });
      if (eastState === 'removed') {
        save.placedObjects = save.placedObjects.filter((o: any) => o.id !== east.id);
      } else {
        east.chestInventoryItems[8] = 'iron_sword';
        east.chestInventoryCounts[8] = 1;
        east.chestInventoryDurability[8] = 17;
      }
      const roll = vi.spyOn(strongholdLoot, 'rollStrongholdLoot').mockReturnValue([{ type: 'brick_block', count: 1 }]);
      api.saveWorldsList([save]);
      for (let i = 0; i < 2; i++) {
        api.loadWorld(save.id);
        const migrated = api.getSavedWorlds()[0];
        expect(migrated.capitalChestLootInitialized).toBe(true);
        expect(migrated.placedObjects.find((o: any) => o.id === west.id).chestInventoryCounts[0]).toBe(1);
        expect(migrated.placedObjects.find((o: any) => o.id === east.id)).toEqual(eastState === 'removed' ? undefined : east);
      }
      expect(roll).toHaveBeenCalledTimes(1);
    });

    it('replays the host snapshot without duplicating or regenerating guest objects', () => {
      const roll = vi.spyOn(strongholdLoot, 'rollStrongholdLoot');
      api.startNewWorld();
      const messages: any[] = []; api.isConnected = true;
      api.connection = { open: true, send: (s: string) => messages.push(JSON.parse(s)) };
      api.sendMapToPeer(0, 0, []);
      const snapshot = messages.find(m => m.type === 'init-map');
      expect(snapshot.capitalObjectsGenerated).toBe(true);
      api.isHost = false;
      api.handleNetworkMessage(JSON.stringify(snapshot)); api.handleNetworkMessage(JSON.stringify(snapshot));
      expect(api.ensureCapitalObjects()).toBe(false);
      const objects = api.placedObjects.filter((o: any) => o.id.startsWith('capital_'));
      expect(objects).toHaveLength(108); expect(new Set(objects.map((o: any) => o.id)).size).toBe(108);
      expect(api.respawnPoint).toBeNull();
      for (const id of ['capital_chest_west', 'capital_chest_east']) {
        const original = snapshot.placedObjects.find((o: any) => o.id === id);
        const guest = objects.find((o: any) => o.id === id);
        expect(guest.chestInventoryItems).toEqual(original.chestInventoryItems);
        expect(guest.chestInventoryCounts).toEqual(original.chestInventoryCounts);
        expect(guest.chestInventoryDurability).toEqual(original.chestInventoryDurability);
      }
      expect(roll).toHaveBeenCalledTimes(4);
    });
    it('restores Capital terrain at the physics height after same-chunk reloads and preserves felled trees', () => {
      api.startNewWorld();
      const spawn = api.camera.position.clone();
      const { x, z, baseY } = api.CAPITAL;
      api.camera.position.set(x, baseY + 1.6, z + 30);
      api.updateChunks();

      const scene: THREE.Scene = api.scene;
      const capitalChunk = 'overworldChunk:-9,10';
      const expectTerrain = (stage: string) => {
        for (const [name, centerX, sampleX, sampleZ] of [
          [capitalChunk, -3600, x, z + 30],
          ['overworldChunk:-8,10', -3200, x + 90, z],
        ] as const) {
          const mesh = scene.getObjectByName(name) as THREE.Mesh;
          expect(mesh, `${name} is missing ${stage}`).toBeDefined();
          expect(mesh.visible).toBe(true);
          mesh.updateWorldMatrix(true, false);
          expect(mesh.matrixWorld.elements[12]).toBe(centerX);
          expect(mesh.matrixWorld.elements[14]).toBe(4000);
          const pos = mesh.geometry.attributes.position;
          for (let i = 0; i < pos.count; i += 41) {
            expect(pos.getY(i)).toBeCloseTo(api.getTerrainHeight(pos.getX(i) + centerX, pos.getZ(i) + 4000), 4);
          }
          const ray = new THREE.Raycaster(new THREE.Vector3(sampleX, 20, sampleZ), new THREE.Vector3(0, -1, 0));
          expect(ray.intersectObject(mesh, false)[0]?.point.y).toBeCloseTo(api.getTerrainHeight(sampleX, sampleZ), 4);
        }
      };
      expectTerrain('before saving');

      const tree = api.CAPITAL_TREES[0];
      const findTree = () => scene.getObjectsByProperty('isGroup', true)
        .find(o => Math.abs(o.position.x - tree.x) < .01 && Math.abs(o.position.z - tree.z) < .01);
      expect(findTree()?.visible).toBe(true);
      api.handleNetworkMessage(JSON.stringify({ type: 'chop-tree', x: tree.x, z: tree.z }));
      api.saveWorld(false);
      const save = api.getSavedWorlds()[0];
      expect(save.choppedTreeCoords).toContain(`${tree.x.toFixed(1)},${tree.z.toFixed(1)}`);
      for (let reload = 1; reload <= 2; reload++) {
        api.loadWorld(save.id);
        expect(api.camera.position.toArray()).toEqual([x, baseY + 1.6, z + 30]);
        expectTerrain(`after reload ${reload}`);
        expect(findTree()?.visible).toBe(false);
      }

      api.camera.position.copy(spawn);
      api.updateChunks();
      expect(scene.getObjectByName(capitalChunk)).toBeUndefined();
      api.camera.position.set(x, baseY + 1.6, z + 30);
      api.updateChunks();
      expectTerrain('after returning to the Capital');
      expect(findTree()?.visible).toBe(false);
    });
    it('keeps the main, rear and tower entrances passable and preserves both east-side ladders', () => {
      api.startNewWorld();
      const { x, z, baseY } = api.CAPITAL;
      const position = api.camera.position;
      const standAt = (dx: number, dz: number, yaw: number) => {
        position.set(x + dx, baseY + 1.6, z + dz);
        api.camera.rotation.set(0, yaw, 0);
        api.velocity.set(0, 0, 0);
      };
      const move = (code: string, frames: number) => {
        api.onKeyDown({ code, preventDefault() {} });
        for (let i = 0; i < frames; i++) api.updatePlayerPhysics(1 / 60);
        api.onKeyUp({ code });
      };
      standAt(0, 22, 0);
      move('KeyW', 65);
      expect(position.z).toBeLessThan(z + 19);
      standAt(-10, -5, 0);
      move('KeyW', 65);
      expect(position.z).toBeLessThan(z - 8);
      standAt(16, 0, -Math.PI / 2);
      move('KeyW', 65);
      expect(position.x).toBeCloseTo(x + 17.1);
      for (const side of [-1, 1]) {
        standAt(side * 15, 16, -side * Math.PI * 3 / 4);
        move('KeyW', 85);
        expect(position.z).toBeGreaterThan(z + 18.5);
        expect(Math.abs(position.x - (x + side * 18))).toBeLessThan(2);
      }
      const ladders: (typeof CAPITAL_THIRD_LADDER)[] = api.CAPITAL_LADDERS;
      expect(ladders).toEqual([CAPITAL_MAIN_LADDER, CAPITAL_THIRD_LADDER]);
    });

    it('keeps the Elementium Essence walkable on the garden deck', () => {
      api.startNewWorld();
      const { x, z } = api.CAPITAL;
      const { position, rotation } = api.camera;
      const eye = CAPITAL_ROOF_Y + 1.6;
      position.set(x, eye, z - 9);
      rotation.set(0, Math.PI, 0);
      api.onKeyDown({ code: 'KeyW', preventDefault() {} });
      for (let i = 0; i < 110; i++) api.updatePlayerPhysics(1 / 60);
      api.onKeyUp({ code: 'KeyW' });
      expect(position.y).toBeCloseTo(eye);
      expect(position.z).toBeGreaterThan(z - 3);
      const garden = api.scene.getObjectByName('capitalGarden');
      expect(garden.getObjectByName('quantomGrass')).toBeInstanceOf(THREE.InstancedMesh);
      expect(garden.getObjectByName('elementiumEssence').children.length).toBeGreaterThan(0);
      const plants = garden.children.filter((node: THREE.Object3D) => node.name === 'quantomPlant');
      expect(new Set(plants.map((node: THREE.Object3D) => node.userData.stage))).toEqual(new Set(['sprout', 'sapling', 'adult', 'dead']));
    });

    it('renders and supports the roof, and lets players step off and climb back through the hatch', () => {
      api.startNewWorld();
      const [ladder] = api.CAPITAL_LADDERS;
      const { x, z, baseY } = api.CAPITAL;
      const { position, rotation } = api.camera;
      expectBrickInstances('capitalRoof', CAPITAL_ROOF);
      const step = (frames: number) => {
        for (let i = 0; i < frames; i++) api.updatePlayerPhysics(1 / 60);
      };
      const move = (code: string, frames: number) => {
        api.onKeyDown({ code, preventDefault() {} });
        step(frames);
        api.onKeyUp({ code });
      };
      position.set(ladder.x - .5, baseY + 1.6, ladder.z);
      rotation.set(0, -Math.PI / 2, 0);
      move('KeyW', 160);
      expect(position.y).toBeCloseTo(CAPITAL_ROOF_Y + 1.6);
      move('KeyD', 8);
      expect(position.z).toBeGreaterThan(ladder.z + 1.25);
      expect(position.y).toBeCloseTo(CAPITAL_ROOF_Y + 1.6);
      rotation.set(0, Math.PI / 2, 0);
      move('KeyW', 36);
      expect(position.x).toBeLessThan(ladder.x - 2);
      expect(position.y).toBeCloseTo(CAPITAL_ROOF_Y + 1.6);
      rotation.set(0, -Math.PI / 2, 0);
      move('KeyW', 30);
      step(45); // Let the ladder release cooldown elapse.
      api.camera.lookAt(ladder.x, position.y, ladder.z);
      move('KeyS', 160);
      expect(position.y).toBeCloseTo(baseY + 1.6);
      expect(position.x).toBeCloseTo(ladder.x - .5);
      expect(position.z).toBeCloseTo(ladder.z);

      // Leave the bottom of the ladder before checking the solid ceiling.
      move('KeyA', 1);
      position.set(x, 7.7, z);
      api.velocity.set(0, 8, 0);
      step(1);
      expect(position.y).toBeCloseTo(7.8);
      expect(api.velocity.y).toBe(0);
      // A fast fall crosses the roof surface in one frame.
      position.set(x, 11, z - 12);
      api.velocity.set(0, -65, 0);
      step(1);
      expect(position.y).toBeCloseTo(CAPITAL_ROOF_Y + 1.6);
    });

    it('climbs from the garden to the third floor, steps onto the landing and descends again', () => {
      api.startNewWorld();
      const ladder = CAPITAL_THIRD_LADDER;
      const { position, rotation } = api.camera;
      const step = (frames: number) => {
        for (let i = 0; i < frames; i++) api.updatePlayerPhysics(1 / 60);
      };
      const move = (code: string, frames: number) => {
        api.onKeyDown({ code, preventDefault() {} });
        step(frames);
        api.onKeyUp({ code });
      };
      position.set(ladder.x - 2.5, CAPITAL_ROOF_Y + 1.6, ladder.z);
      rotation.set(0, -Math.PI / 2, 0);
      move('KeyW', 210);
      expect(position.y).toBeCloseTo(CAPITAL_THIRD_FLOOR_Y + 1.6);
      move('KeyD', 10);
      expect(position.z).toBeGreaterThan(CAPITAL_THIRD_HATCH.maxZ);
      expect(position.y).toBeCloseTo(CAPITAL_THIRD_FLOOR_Y + 1.6);
      position.set(CAPITAL_THIRD_HATCH.minX - .35, position.y, ladder.z);
      api.velocity.set(0, 0, 0);
      step(50);
      move('KeyS', 180);
      expect(position.y).toBeCloseTo(CAPITAL_ROOF_Y + 1.6);
      expect(position.x).toBeCloseTo(ladder.x - .5);
      expect(position.z).toBeCloseTo(ladder.z);
    });

    it.each(['a new', 'an existing'])('walks up and down both tower spirals and onto each deck in %s world', world => {
      api.startNewWorld();
      const { x, z, baseY } = api.CAPITAL;
      const { position } = api.camera;
      const levels = [baseY, CAPITAL_ROOF_Y, CAPITAL_THIRD_FLOOR_Y, CAPITAL_THIRD_ROOF_Y];

      for (const side of [-1, 1]) {
        const towerX = x + side * 18, towerZ = z + 20;
        const point = (u: number, v: number) => [towerX - side * u, towerZ + v] as const;
        const deck = point(5.3, -1.7);
        const corners = [point(1.7, -1.7), point(1.7, 1.7), point(-1.7, 1.7), point(-1.7, -1.7)];
        const start = point(5.3, -4.4);
        if (world === 'an existing') {
          api.saveWorldsList([{ id: 'legacy-capital-stairs', mode: 'survival', mpCode: 'OLD', placedObjects: [],
            playerX: start[0], playerZ: start[1], playerY: baseY + 1.6 }]);
          api.loadWorld('legacy-capital-stairs');
          expect(position.toArray()).toEqual([start[0], baseY + 1.6, start[1]]);
        } else {
          api.startNewWorld();
          position.set(start[0], baseY + 1.6, start[1]);
        }
        api.velocity.set(0, 0, 0);
        const walk = ([tx, tz]: readonly [number, number], y?: number) => {
          api.onKeyDown({ code: 'KeyW', preventDefault() {} });
          let frames = 0;
          while (Math.hypot(position.x - tx, position.z - tz) > .09 && frames++ < 150) {
            api.camera.lookAt(tx, position.y, tz);
            api.updatePlayerPhysics(world === 'an existing' ? 1 / 30 : 1 / 60);
          }
          api.onKeyUp({ code: 'KeyW' });
          expect(Math.hypot(position.x - tx, position.z - tz),
            `${world} tower ${side} near ${position.toArray()}, heading for ${tx},${tz} at ${y}`).toBeLessThanOrEqual(.09);
          if (y !== undefined) expect(position.y - 1.6).toBeCloseTo(y);
        };

        walk(deck, baseY);
        walk(corners[0], baseY);
        for (let floor = 1; floor < levels.length; floor++) {
          for (const corner of corners.slice(1)) walk(corner);
          walk(corners[0], levels[floor]);
          walk(deck, levels[floor]);
          walk(corners[0], levels[floor]);
        }
        for (let floor = levels.length - 2; floor >= 0; floor--) {
          for (const corner of corners.slice(1).reverse()) walk(corner);
          walk(corners[0], levels[floor]);
          walk(deck, levels[floor]);
          if (floor > 0) walk(corners[0], levels[floor]);
        }
      }
    });

    it.each(['new', 'legacy'])('renders both pointed tower roofs and collides with their slopes and eaves in a %s world', world => {
      if (world === 'legacy') {
        api.saveWorldsList([{ id: 'legacy-roofs', mode: 'survival', mpCode: 'OLD', placedObjects: [] }]);
        api.loadWorld('legacy-roofs');
      } else api.startNewWorld();
      const roofs = api.scene.getObjectByName('capitalTowerRoofs');
      expect(roofs.children).toHaveLength(2);
      api.scene.updateMatrixWorld(true);

      for (const [index, roof] of CAPITAL_TOWER_ROOFS.entries()) {
        const mesh = roofs.children[index];
        expect(mesh.position.toArray()).toEqual([roof.x, roof.baseY + roof.height / 2, roof.z]);
        const ray = new THREE.Raycaster(new THREE.Vector3(roof.x + 2, 40, roof.z + 1), new THREE.Vector3(0, -1, 0));
        const [hit] = ray.intersectObject(mesh);
        expect(hit.point.y).toBeCloseTo(capitalTowerRoofSurface(roof, hit.point.x, hit.point.z, 0)!);

        const { position } = api.camera;
        const slopeY = capitalTowerRoofSurface(roof, hit.point.x, hit.point.z)!;
        position.set(hit.point.x, slopeY + 1.6 + .4, hit.point.z);
        api.velocity.set(0, -40, 0);
        api.updatePlayerPhysics(1 / 60);
        expect(position.y).toBeCloseTo(slopeY + 1.6);
        expect(api.isGrounded).toBe(true);

        position.set(roof.x, roof.baseY - .28, roof.z);
        api.velocity.set(0, 10, 0);
        api.updatePlayerPhysics(1 / 60);
        expect(position.y).toBeCloseTo(roof.baseY - .2);
        expect(api.velocity.y).toBe(0);
      }
    });

    it('renders and collides with both upper floors and the fourth roof while leaving the garden opening clear', () => {
      api.startNewWorld();
      const { x, z } = api.CAPITAL;
      const { position, rotation } = api.camera;
      const capital = api.scene.getObjectByName('capitalStronghold');
      expectBrickInstances('capitalThirdFloor', CAPITAL_THIRD_FLOOR);
      expectBrickInstances('capitalThirdRoof', CAPITAL_THIRD_ROOF);
      expectBrickInstances('capitalFourthRoof', CAPITAL_FOURTH_ROOF);
      expectBrickInstances('capitalTowerStairs', CAPITAL_TOWER_STAIRS);
      expectBrickInstances('capitalFourthPillars', CAPITAL_FOURTH_PILLARS);
      expectBrickInstances('capitalFourthWalls', CAPITAL_FOURTH_WALLS);
      expect(capital.getObjectByName('capitalFourthTorches').children).toHaveLength(CAPITAL_FOURTH_TORCHES.length);
      expectBrickInstances('capitalThirdPillars', CAPITAL_THIRD_PILLARS);
      expectBrickInstances('capitalThirdWalls', CAPITAL_THIRD_WALLS);
      const torches = capital.getObjectByName('capitalThirdTorches').children;
      expect(torches).toHaveLength(CAPITAL_THIRD_TORCHES.length);
      for (const torch of torches) {
        const flame = torch.getObjectByName('torchFlame');
        expect(flame.visible).toBe(true);
        expect(flame.children.some((child: THREE.Object3D) => child instanceof THREE.PointLight)).toBe(true);
      }

      const walkEast = (dx: number, y: number) => {
        position.set(x + dx, y + 1.6, z);
        rotation.set(0, -Math.PI / 2, 0);
        api.velocity.set(0, 0, 0);
        api.onKeyDown({ code: 'KeyW', preventDefault() {} });
        for (let i = 0; i < 75; i++) api.updatePlayerPhysics(1 / 60);
        api.onKeyUp({ code: 'KeyW' });
        expect(position.y).toBeCloseTo(y + 1.6);
      };
      walkEast(15, CAPITAL_THIRD_ROOF_Y);
      expect(position.x).toBeCloseTo(x + 17.1);
      walkEast(15, CAPITAL_THIRD_FLOOR_Y);
      expect(position.x).toBeCloseTo(x + 17.1);
      walkEast(9.05, CAPITAL_THIRD_FLOOR_Y);
      expect(position.x).toBeCloseTo(x + 9.1);
      walkEast(8, CAPITAL_ROOF_Y);
      expect(position.x).toBeGreaterThan(x + 11);

      position.set(x - 12, CAPITAL_THIRD_FLOOR_Y + 2, z - 10);
      api.velocity.set(0, -65, 0);
      api.updatePlayerPhysics(1 / 60);
      expect(position.y).toBeCloseTo(CAPITAL_THIRD_FLOOR_Y + 1.6);
      position.set(x - 12, CAPITAL_THIRD_FLOOR[0].minY - .3, z - 10);
      api.velocity.set(0, 8, 0);
      api.updatePlayerPhysics(1 / 60);
      expect(position.y).toBeCloseTo(CAPITAL_THIRD_FLOOR[0].minY - .2);

      position.set(x - 12, CAPITAL_THIRD_ROOF_Y + 2, z - 10);
      api.velocity.set(0, -65, 0);
      api.updatePlayerPhysics(1 / 60);
      expect(position.y).toBeCloseTo(CAPITAL_THIRD_ROOF_Y + 1.6);
      position.set(x - 12, CAPITAL_THIRD_ROOF_Y - .8, z - 10);
      api.velocity.set(0, 8, 0);
      api.updatePlayerPhysics(1 / 60);
      expect(position.y).toBeCloseTo(CAPITAL_THIRD_ROOF_Y - .7);

      position.set(x, CAPITAL_FOURTH_ROOF_Y + 2, z);
      api.velocity.set(0, -65, 0);
      api.updatePlayerPhysics(1 / 60);
      expect(position.y).toBeCloseTo(CAPITAL_FOURTH_ROOF_Y + 1.6);
      position.set(x, CAPITAL_FOURTH_ROOF[0].minY - .3, z);
      api.velocity.set(0, 8, 0);
      api.updatePlayerPhysics(1 / 60);
      expect(position.y).toBeCloseTo(CAPITAL_FOURTH_ROOF[0].minY - .2);

      position.set(x, CAPITAL_THIRD_ROOF_Y + 1.6, z);
      api.velocity.set(0, 0, 0);
      for (let i = 0; i < 90; i++) api.updatePlayerPhysics(1 / 60);
      expect(position.y).toBeCloseTo(CAPITAL_ROOF_Y + 1.6);
    });
  });

  // ----------------------------------------------------
  // Feature Group 8: Stronghold Guards Mechanics
  // ----------------------------------------------------
  describe('Stronghold Guards Mechanics', () => {
    it('should preserve six original guards and add two capital guards on startup', () => {
      api.startNewWorld();
      
      const guards = api.zombies.filter((z: any) => z.type === 'stronghold_guard');
      expect(guards.filter((z: any) => z.id.startsWith('stronghold_'))).toHaveLength(6);
      expect(guards.filter((z: any) => z.id.startsWith('capital_'))).toHaveLength(2);
      expect(guards[0].health).toBe(150);
      expect(guards[1].health).toBe(150);
    });

    it('should change state based on player distance and jab when within 4 units', () => {
      api.startNewWorld();
      
      const guards = api.zombies.filter((z: any) => z.type === 'stronghold_guard');
      const guard = guards.find((z: any) => z.id === 'stronghold_guard_lvl2_1') || guards[0];
      expect(guard).toBeDefined();

      // Reset guard state and last attack time
      guard.state = 'standing';
      guard.isAttacking = false;
      guard.lastAttackTime = 0;
      guard.lastChargeTime = Date.now();

      // 1. Far away: state should be standing
      // Position camera far away
      api.camera.position.set(guard.x + 20, guard.y, guard.z + 20);
      api.updateZombies(0.1);
      expect(guard.state).toBe('standing');

      // 2. 5 units away: state should be crouching
      // Note: guard_lvl2_1 is inside the stronghold, so guard.x + 5.0 puts player inside too
      api.camera.position.set(guard.x + 5.0, guard.y, guard.z);
      api.updateZombies(0.1);
      expect(guard.state).toBe('crouching');

      // Reset health for testing damage
      const initialHealth = api.myHealth;
      
      // 3. 4 units away: state should be jabbing and deal damage
      api.camera.position.set(guard.x + 3.9, guard.y, guard.z);
      api.updateZombies(0.1);
      expect(guard.state).toBe('jabbing');
      expect(guard.isAttacking).toBe(true);
      expect(api.myHealth).toBeLessThan(initialHealth); // player took damage!
    });

    it('should apply half damage blocking except when jabbing', () => {
      api.startNewWorld();
      
      const guards = api.zombies.filter((z: any) => z.type === 'stronghold_guard');
      const guard = guards[0];
      expect(guard).toBeDefined();

      // 1. Block test (standing): takes half damage
      guard.state = 'standing';
      guard.isAttacking = false;
      guard.health = 150;
      
      // Send a damage network message of 20
      api.handleNetworkMessage(JSON.stringify({
        type: 'damage-zombie',
        id: guard.id,
        damage: 20,
        kx: 0,
        kz: 0
      }));
      expect(guard.health).toBe(140); // 150 - 10 (half block!)

      // 2. Block test (crouching): takes half damage
      guard.state = 'crouching';
      guard.isAttacking = false;
      guard.health = 150;
      
      api.handleNetworkMessage(JSON.stringify({
        type: 'damage-zombie',
        id: guard.id,
        damage: 20,
        kx: 0,
        kz: 0
      }));
      expect(guard.health).toBe(140); // 150 - 10 (half block!)

      // 3. Jabbing test: takes full damage
      guard.state = 'jabbing';
      guard.isAttacking = true;
      guard.health = 150;
      
      api.handleNetworkMessage(JSON.stringify({
        type: 'damage-zombie',
        id: guard.id,
        damage: 20,
        kx: 0,
        kz: 0
      }));
      expect(guard.health).toBe(130); // 150 - 20 (no block!)
    });

    it('should not be cleared by general zombie clears', () => {
      api.startNewWorld();
      
      // Verify we have guards
      const initialGuardCount = api.zombies.filter((z: any) => z.type === 'stronghold_guard').length;
      expect(initialGuardCount).toBe(8);

      // Perform a general night clear (forceAll = false)
      api.clearZombies(false);
      
      // Guards should still be there!
      const afterClearCount = api.zombies.filter((z: any) => z.type === 'stronghold_guard').length;
      expect(afterClearCount).toBe(8);

      // Perform a hard force clear (forceAll = true)
      api.clearZombies(true);

      // Guards should be cleared
      const afterForceClearCount = api.zombies.filter((z: any) => z.type === 'stronghold_guard').length;
      expect(afterForceClearCount).toBe(0);
    });

    it('should support /kill command to clear stronghold guards and spawn house mimics', () => {
      api.startNewWorld();
      api.cheatsEnabled = true;
      
      const initialGuardCount = api.zombies.filter((z: any) => z.type === 'stronghold_guard').length;
      expect(initialGuardCount).toBe(8);
      
      // Execute /kill command
      const chatInput = document.getElementById('chat-input') as HTMLInputElement;
      chatInput.value = '/kill';
      api.sendChatMessage();
      
      // Guards should be dead, and 4 house mimics should be spawned (2 initial + 2 from /kill)
      const aliveGuardCount = api.zombies.filter((z: any) => z.type === 'stronghold_guard' && !z.isDead).length;
      const deadGuardCount = api.zombies.filter((z: any) => z.type === 'stronghold_guard' && z.isDead).length;
      const mimicCount = api.zombies.filter((z: any) => z.type === 'house_mimic').length;
      
      expect(aliveGuardCount).toBe(0);
      expect(deadGuardCount).toBe(8);
      expect(mimicCount).toBe(4);
      
      // Verify house mimic fields are set
      const mimic = api.zombies.find((z: any) => z.type === 'house_mimic');
      expect(mimic).toBeDefined();
      expect(mimic.maxHealth).toBe(300);
      expect(mimic.health).toBe(300);
      expect(mimic.state).toBe('standing');
      expect(mimic.isHostile).toBe(false);
    });

    describe('Upgraded House Mimics Stats & Behaviors', () => {
      it('should spawn 2 house mimics on startup/reset with 300 HP', () => {
        api.startNewWorld();
        const mimics = api.zombies.filter((z: any) => z.type === 'house_mimic');
        expect(mimics.length).toBe(2);
        mimics.forEach((m: any) => {
          expect(m.maxHealth).toBe(300);
          expect(m.health).toBe(300);
          expect(m.isHostile).toBe(false);
        });
      });

      it('should become hostile when a nearby villager is attacked', () => {
        api.startNewWorld();
        const villager = api.villagers[0];
        expect(villager).toBeDefined();
        
        const mimic = api.zombies.find((z: any) => z.type === 'house_mimic');
        expect(mimic).toBeDefined();
        
        // Position them close to each other
        villager.mesh.position.set(-80, 0, -80);
        mimic.mesh.position.set(-85, 0, -85);
        
        expect(mimic.isHostile).toBe(false);
        
        // Attack the villager via triggerHouseMimicsAggro helper
        api.triggerHouseMimicsAggro(villager.mesh.position.x, villager.mesh.position.z);
        
        expect(mimic.isHostile).toBe(true);
      });

      it('should become hostile when the house mimic itself is attacked', () => {
        api.startNewWorld();
        const mimic = api.zombies.find((z: any) => z.type === 'house_mimic');
        expect(mimic).toBeDefined();
        expect(mimic.isHostile).toBe(false);

        // Simulate local player attacking it
        api.handleNetworkMessage(JSON.stringify({
            type: 'damage-zombie',
            id: mimic.id,
            damage: 20,
            kx: 0,
            kz: 0
        }));

        expect(mimic.isHostile).toBe(true);
      });

      it('should wander around and settle at a new spot', () => {
        api.startNewWorld();
        const mimic = api.zombies.find((z: any) => z.type === 'house_mimic');
        expect(mimic).toBeDefined();
        
        expect(mimic.state).toBe('standing');
        
        // Force mimic wander timer to expire
        mimic.nextWanderTime = Date.now() - 1000;
        
        // Call updateZombies to process the wander decision
        api.updateZombies(0.1);
        
        // It should start rising/wandering
        expect(mimic.state).toBe('rising');
        
        // Advance state time to rising animation completion (0.8s)
        mimic.stateTime = 0.9;
        api.updateZombies(0.1);
        
        expect(mimic.state).toBe('wandering');
        expect(mimic.isWandering).toBe(true);
        expect(mimic.wanderTargetX).toBeDefined();
        expect(mimic.wanderTargetZ).toBeDefined();
        
        // Teleport mimic to its target and call updateZombies to settle
        mimic.mesh.position.set(mimic.wanderTargetX, api.getTerrainHeight(mimic.wanderTargetX, mimic.wanderTargetZ, false), mimic.wanderTargetZ);
        api.updateZombies(0.1);
        
        // It should start burrowing
        expect(mimic.state).toBe('burrowing');
        
        // Advance burrowing animation completion (0.8s)
        mimic.stateTime = 0.9;
        api.updateZombies(0.1);
        
        // It should settle as 'standing' at the new spot
        expect(mimic.state).toBe('standing');
        expect(mimic.startX).toBeCloseTo(mimic.wanderTargetX, 1);
        expect(mimic.startZ).toBeCloseTo(mimic.wanderTargetZ, 1);
      });
    });

    describe('Player Movement Stop Behavior', () => {
      it('should immediately stop horizontal movement when movement keys are not pressed', () => {
        api.startNewWorld();
        
        api.gameActive = true;
        api.isLocked = true;

        const initialZ = api.camera.position.z;

        // Dispatch keydown 'KeyW' (forward)
        const keydownW = new KeyboardEvent('keydown', { code: 'KeyW' });
        window.dispatchEvent(keydownW);

        // Run animation loop to simulate moving forward
        for (let i = 0; i < 5; i++) {
          animationCallbacks.forEach(cb => cb(0.016));
        }

        const movedZ = api.camera.position.z;
        expect(movedZ).not.toBe(initialZ);

        // Now dispatch keyup 'KeyW' (release forward)
        const keyupW = new KeyboardEvent('keyup', { code: 'KeyW' });
        window.dispatchEvent(keyupW);

        // Run one frame to process the release
        animationCallbacks.forEach(cb => cb(0.016));
        const stopZ1 = api.camera.position.z;

        // Run another frame
        animationCallbacks.forEach(cb => cb(0.016));
        const stopZ2 = api.camera.position.z;

        // Since horizontal velocity immediately drops to 0, stopZ1 should equal stopZ2
        expect(stopZ1).toBe(stopZ2);
      });
    });

    describe('Crystal Leviathans', () => {
      it('should spawn 3 Crystal Leviathans with 200 health in Floating Islands', () => {
        api.startNewWorld();
        const leviathans = api.crystalLeviathans;
        expect(leviathans.length).toBe(3);
        leviathans.forEach((lev: any) => {
          expect(lev.hp).toBe(200);
          expect(lev.maxHp).toBe(200);
          expect(lev.mesh).toBeDefined();
          expect(lev.tentacles.length).toBe(5);
        });
      });

      it('should kill all Crystal Leviathans when /kill crystal is typed and keep meshes', () => {
        api.startNewWorld();
        api.cheatsEnabled = true;
        expect(api.crystalLeviathans.length).toBe(3);

        const chatInput = document.getElementById('chat-input') as HTMLInputElement;
        chatInput.value = '/kill crystal';
        api.sendChatMessage();

        api.crystalLeviathans.forEach((lev: any) => {
          expect(lev.hp).toBe(0);
          expect(['falling', 'crashed', 'dead']).toContain(lev.state);
          expect(lev.mesh).toBeDefined();
        });
      });

      it('should stretch tentacles forward slowly and allow player to hit tentacle to break grab', () => {
        api.startNewWorld();
        api.myAppearance.name = 'isaacT';
        const leviathan = api.crystalLeviathans[0];
        expect(leviathan).toBeDefined();

        // Simulate stretching attack state - requires 1.2s to finish stretch
        leviathan.state = 'stretching';
        leviathan.stateTimer = 0.5;
        api.updateCrystalLeviathans(0.1);
        expect(leviathan.state).toBe('stretching'); // Still stretching slowly

        leviathan.stateTimer = 1.3;
        api.updateCrystalLeviathans(0.1);
        expect(leviathan.state).toBe('gripping');

        // When player strikes tentacle while in gripping state, it should drop player & play eerie cry
        const initialHp = leviathan.hp;
        api.checkHit(3.5, 25, 5);

        expect(leviathan.hp).toBeLessThan(initialHp);
        expect(leviathan.state).toBe('recoiling');
        expect(leviathan.recoilTimer).toBeGreaterThan(0);

        // Simulate eating state which still deals damage if not interrupted
        leviathan.state = 'eating';
        api.updateCrystalLeviathans(0.1);
        expect(api.myHealth).toBe(0);
      });

      it('should lock grab altitude and not rise up when grabbing player', () => {
        api.startNewWorld();
        const leviathan = api.crystalLeviathans[0];
        leviathan.grabAltitude = 120.0;
        leviathan.pos.y = 120.0;
        leviathan.state = 'gripping';
        leviathan.stateTimer = 0.2;

        // Move player Y higher to simulate being pulled upward towards mouth
        api.camera.position.set(leviathan.pos.x, 150.0, leviathan.pos.z + 10.0);
        api.updateCrystalLeviathans(0.1);

        // Leviathan Y should stay near locked altitude (120 + bob) and not rise up with player Y
        expect(leviathan.pos.y).toBeLessThan(125.0);
      });

      it('should consolidate duplicate stackable inventory items so each occupies one slot', () => {
        api.startNewWorld();
        // Clear hotbar and inventory for controlled testing
        for (let i = 0; i < 9; i++) api.hotbarItems[i] = null;
        for (let i = 0; i < 27; i++) api.inventoryItems[i] = null;

        api.inventoryItems[0] = 'log';
        api.inventoryCounts[0] = 5;
        api.inventoryItems[3] = 'log';
        api.inventoryCounts[3] = 10;

        api.autoConsolidateInventory();

        // All wood logs should be consolidated into slot 0
        const allLogSlots = [...api.hotbarItems, ...api.inventoryItems].filter((item: string | null) => item === 'log');
        expect(allLogSlots.length).toBe(1);
        expect(api.inventoryCounts[0]).toBe(15);
        expect(api.inventoryItems[3]).toBeNull();
      });

      it('should expand floating islands to 13 and crystal islands to 15', () => {
        api.startNewWorld();
        expect(api.FLOATING_ISLANDS.length).toBe(13);
        expect(api.CRYSTAL_ISLANDS.length).toBe(15);
      });

      it('should prevent ground creatures from dealing damage when player is taller than them', () => {
        api.startNewWorld();
        const initialHealth = api.myHealth;
        // Position camera high above ground creature (height > creature height)
        api.camera.position.set(0, 10.0, 0);
        const zombieMesh = { position: new THREE.Vector3(0, 0, 0) };
        const isTaller = api.isPlayerTallerThanCreature(zombieMesh, 2.0);
        expect(isTaller).toBe(true);
      });

      it('should trigger healing particle signals and recovery when Crystal Leviathan is hit', () => {
        api.startNewWorld();
        const lev = api.crystalLeviathans[0];
        lev.hp = 100;
        const initialHp = lev.hp;

        api.triggerLeviathanHealingSignal(lev, lev.pos);
        expect(lev.hitCount).toBe(1);

        // Advance healing signals animation frames for green particle travel and red particle return
        api.updateHealingSignals(150.0);
        api.updateHealingSignals(150.0);

        // After red particles touch lev, lev should flash green and receive +20 HP
        expect(lev.hp).toBeGreaterThan(initialHp);
      });
    });

    describe('Pause Menu & Save & Quit (ESC Key)', () => {
      it('should open save and quit menu when pressing ESC 2 times from active gameplay', () => {
        api.startNewWorld();
        expect(api.gameActive).toBe(true);

        const pauseMenu = document.getElementById('pause-menu') as HTMLElement;
        const prompt = document.getElementById('click-lock-prompt') as HTMLElement;
        const btnSaveQuit = document.getElementById('btn-save-quit') as HTMLButtonElement;

        expect(pauseMenu).toBeDefined();
        expect(btnSaveQuit).toBeDefined();
        expect(pauseMenu.style.display).toBe('none');

        // Simulate pointer lock active
        Object.defineProperty(document, 'pointerLockElement', { value: document.body, configurable: true });
        document.dispatchEvent(new Event('pointerlockchange'));
        expect(api.isLocked).toBe(true);
        expect(pauseMenu.style.display).toBe('none');

        // 1st ESC: Pointer lock is exited by browser
        Object.defineProperty(document, 'pointerLockElement', { value: null, configurable: true });
        document.dispatchEvent(new Event('pointerlockchange'));
        expect(api.isLocked).toBe(false);
        expect(api.justExitedPointerLock).toBe(true);
        expect(prompt.style.display).toBe('block');

        // 1st ESC keyup is fired
        window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', code: 'Escape' }));
        // Should consume the first ESC without opening pause menu
        expect(pauseMenu.style.display).toBe('none');
        expect(api.justExitedPointerLock).toBe(false);

        // 2nd ESC: Key is pressed and released
        window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', code: 'Escape' }));
        // Now pause menu should be open and prompt hidden
        expect(pauseMenu.style.display).toBe('flex');
        expect(prompt.style.display).toBe('none');
        expect(btnSaveQuit.textContent).toContain('Save & Quit');
      });

      it('should save world and return to lobby when clicking Save & Quit button', () => {
        api.startNewWorld();
        const pauseMenu = document.getElementById('pause-menu') as HTMLElement;
        const lobby = document.getElementById('lobby') as HTMLElement;
        const btnSaveQuit = document.getElementById('btn-save-quit') as HTMLButtonElement;

        // Open pause menu
        pauseMenu.style.display = 'flex';

        btnSaveQuit.click();

        expect(api.gameActive).toBe(false);
        expect(pauseMenu.style.display).toBe('none');
        expect(lobby.style.display).toBe('flex');
      });

      it('should resume game when pressing ESC a 3rd time while pause menu is open', () => {
        api.startNewWorld();
        const pauseMenu = document.getElementById('pause-menu') as HTMLElement;

        // Open pause menu
        pauseMenu.style.display = 'flex';

        // 3rd ESC to resume
        window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', code: 'Escape' }));
        expect(pauseMenu.style.display).toBe('none');
      });
    });
  });
});

