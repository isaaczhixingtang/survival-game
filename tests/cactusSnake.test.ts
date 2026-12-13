import { describe, expect, it } from 'vitest';
import { advanceCactusAttack, advanceCactusPoison } from '../src/game/cactusSnake';

describe('cactus snake poison', () => {
  it('ticks once per second exactly ten times, even across a long frame', () => {
    const poison = { elapsed: 0, ticks: 0 };
    expect(advanceCactusPoison(poison, 0.9)).toBe(0);
    expect(advanceCactusPoison(poison, 0.1)).toBe(1);
    expect(advanceCactusPoison(poison, 12)).toBe(9);
    expect(advanceCactusPoison(poison, 2)).toBe(0);
  });

  it('keeps bites independent so their damage stacks', () => {
    const first = { elapsed: 0, ticks: 0 };
    const second = { elapsed: 0, ticks: 0 };
    expect(advanceCactusPoison(first, 3)).toBe(3);
    expect(advanceCactusPoison(first, 1) + advanceCactusPoison(second, 1)).toBe(2);
    expect(advanceCactusPoison(first, 6)).toBe(6);
    expect(advanceCactusPoison(second, 9)).toBe(9);
  });
});

describe('cactus snake ambush', () => {
  it('extends within range, bites on cooldown, and retracts outside range', () => {
    const snake = { extension: 0, cooldown: 0, mouthOpen: 0 };
    expect(advanceCactusAttack(snake, 16, 1, true)).toEqual({ active: false, bite: false });
    expect(advanceCactusAttack(snake, 15, 1, true)).toEqual({ active: true, bite: true });
    expect(snake.extension).toBeCloseTo(14.4);
    expect(advanceCactusAttack(snake, 15, 1, true).bite).toBe(false);
    expect(advanceCactusAttack(snake, 15, 2, true).bite).toBe(true);
    expect(advanceCactusAttack(snake, 16, 1, true)).toEqual({ active: false, bite: false });
    expect(snake.extension).toBe(0);
  });

  it('closes completely before retracting and can resume an attack while closing', () => {
    const snake = { extension: 0, cooldown: 0, mouthOpen: 0 };
    advanceCactusAttack(snake, 10, 1, true);
    const extended = snake.extension;
    advanceCactusAttack(snake, 16, 0.1, true);
    expect(snake.mouthOpen).toBeCloseTo(0.6);
    expect(snake.extension).toBe(extended);
    advanceCactusAttack(snake, 10, 0.05, true);
    expect(snake.mouthOpen).toBeCloseTo(0.8);
    advanceCactusAttack(snake, 16, 0.1, true);
    expect(snake.extension).toBe(extended);
    advanceCactusAttack(snake, 16, 0.1, true);
    expect(snake.mouthOpen).toBe(0);
    expect(snake.extension).toBeLessThan(extended);
    advanceCactusAttack(snake, 16, 1, true);
    expect(snake.extension).toBe(0);
  });

});
