import { describe, expect, it } from 'vitest';
import { remainingGranite } from '../src/game/adminXray';
import { graniteLayer } from '../src/game/rockyGround';

describe('remaining granite X-ray', () => {
  it('shows only the unmined portion of a generated seam', () => {
    const base = 2, x = 420, z = 50;
    const first = Math.ceil((base + 30) / 0.8);
    expect(graniteLayer(base, first, x, z)).toBe(true);
    const full = remainingGranite(base, x, z, 0)!;
    const partial = remainingGranite(base, x, z, first + 3)!;
    expect(partial.height).toBeLessThan(full.height);
    expect(partial.y).toBeLessThan(full.y);
    expect(remainingGranite(base, x, z, first + 8)).toBeNull();
  });
  it('does not show granite outside a generated deposit', () => {
    let location: [number, number] | undefined;
    for (let x = 0; x < 100 && !location; x += 2.5)
      for (let z = 0; z < 100; z += 2.5)
        if (!graniteLayer(2, 40, x, z)) { location = [x, z]; break; }
    expect(location).toBeDefined();
    expect(remainingGranite(2, ...location!, 0)).toBeNull();
  });
});
