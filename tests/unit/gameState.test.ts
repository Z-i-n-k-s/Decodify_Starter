import { describe, expect, it } from 'vitest';
import { LIVES } from '@/config/game';
import { GameState } from '@/systems/GameState';

describe('GameState hearts lost per level', () => {
  it('counts lost hearts per level and resets on a new run', () => {
    const state = new GameState();
    state.startRun('1-1');
    state.loseLife();
    state.startLevel('1-2');
    state.loseLife();
    state.loseLife();
    expect(state.hitsByLevel).toEqual({ '1-1': 1, '1-2': 2 });
    state.startRun('1-1');
    expect(state.hitsByLevel).toEqual({});
  });
});

describe('GameState lives', () => {
  it('starts a run with the starting lives', () => {
    const state = new GameState();
    state.startRun('1-1');
    expect(state.lives).toBe(LIVES.START);
  });

  it('loseLife reports whether the run continues', () => {
    const state = new GameState();
    state.startRun('1-1');
    for (let i = 1; i < LIVES.START; i++) expect(state.loseLife()).toBe(true);
    expect(state.loseLife()).toBe(false);
    expect(state.lives).toBe(0);
    expect(state.loseLife()).toBe(false);
    expect(state.lives).toBe(0);
  });

  it('gainLife adds up to the maximum and no further', () => {
    const state = new GameState();
    state.startRun('1-1');
    while (state.lives < LIVES.MAX) expect(state.gainLife()).toBe(true);
    expect(state.gainLife()).toBe(false);
    expect(state.lives).toBe(LIVES.MAX);
  });
});

describe('GameState pickups and restarts', () => {
  it('counts coins and score; gems score without counting as coins', () => {
    const state = new GameState();
    state.startRun('1-1');
    state.addCoin(10);
    state.addCoin(50);
    state.addCoin(250, false);
    expect(state.coins).toBe(2);
    expect(state.levelCoins).toBe(2);
    expect(state.score).toBe(310);
  });

  it('restarting the same level rolls coins and score back, keeps lives', () => {
    const state = new GameState();
    state.startRun('1-1');
    state.addCoin(10);
    state.startLevel('1-2'); // finished 1-1, entered 1-2 with 10 points
    state.addCoin(10);
    state.addCoin(10);
    state.loseLife();
    state.startLevel('1-2'); // pressed R

    expect(state.score).toBe(10);
    expect(state.coins).toBe(1);
    expect(state.levelCoins).toBe(0);
    expect(state.lives).toBe(LIVES.START - 1);
  });

  it('a new level takes a fresh snapshot', () => {
    const state = new GameState();
    state.startRun('1-1');
    state.addCoin(10);
    state.startLevel('1-2');
    state.addCoin(10);
    state.startLevel('1-3');
    state.startLevel('1-3');
    expect(state.score).toBe(20);
  });
});
