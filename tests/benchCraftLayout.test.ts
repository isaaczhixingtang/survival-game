import { describe, expect, it } from 'vitest';
import { benchCraftLayout } from '@/game/benchCraftLayout';

const grid = (id: string) => {
  const rows = Array.from({ length: 3 }, () => Array(3).fill('.'));
  for (const piece of benchCraftLayout(id)) rows[piece.row][piece.column] = piece.material === 'plank' ? 'P' : 'S';
  return rows.map(row => row.join(''));
};

describe('bench crafting visual layouts', () => {
  it('shows Minecraft-style layouts for the requested recipes', () => {
    expect(grid('sticks')).toEqual(['.P.', '.P.', '...']);
    expect(grid('wooden_sword')).toEqual(['.P.', '.P.', '.S.']);
    expect(grid('wooden_pickaxe')).toEqual(['PPP', '.S.', '.S.']);
    expect(grid('wooden_axe')).toEqual(['PP.', 'PS.', '.S.']);
  });
  it('shows a single plank for other recipes', () => {
    expect(grid('stone_sword')).toEqual(['...', '.P.', '...']);
  });
});
