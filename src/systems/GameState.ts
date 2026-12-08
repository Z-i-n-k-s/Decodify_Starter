import { LIVES } from '@/config/game';
import { bus } from '@/core/EventBus';

/** Values captured when a level starts, so a manual restart is fair. */
interface LevelSnapshot {
  coins: number;
  score: number;
}

/**
 * Run state that must survive a scene restart: lives, coins, score.
 *
 * Kept as a module singleton on purpose — restarting the GameScene should not
 * wipe the run. Pure logic (no Phaser), so it is unit-tested directly.
 */
export class GameState {
  lives: number = LIVES.START;
  /** Coins collected across the whole run (shown in the HUD). */
  coins = 0;
  score = 0;
  /** Coins collected in the current level (saved as the level best). */
  levelCoins = 0;
  currentLevelId = '';
  /** Hearts lost per level id in this run (the Level 4 banter teases you about it). */
  hitsByLevel: Record<string, number> = {};

  private snapshot: LevelSnapshot = { coins: 0, score: 0 };

  startRun(levelId: string): void {
    this.lives = LIVES.START;
    this.coins = 0;
    this.score = 0;
    this.currentLevelId = '';
    this.hitsByLevel = {};
    this.startLevel(levelId);
  }

  /**
   * Entering a level keeps lives/score and resets per-level counters.
   * Re-entering the *same* level (the R key) rolls coins and score back to
   * what they were when it first started, so restarting cannot farm pickups.
   */
  startLevel(levelId: string): void {
    if (levelId === this.currentLevelId) {
      this.coins = this.snapshot.coins;
      this.score = this.snapshot.score;
    } else {
      this.snapshot = { coins: this.coins, score: this.score };
    }
    this.currentLevelId = levelId;
    this.levelCoins = 0;
  }

  /** Forget the current level so the next `startLevel` takes a fresh snapshot. */
  leaveLevel(): void {
    this.currentLevelId = '';
  }

  /** Collect a pickup worth `points`. `counts` = whether it adds to the coin tally. */
  addCoin(points = 10, counts = true): void {
    if (counts) {
      this.coins += 1;
      this.levelCoins += 1;
      bus.emit('coins:changed', { coins: this.coins });
    }
    this.addScore(points);
  }

  addScore(points: number): void {
    if (points === 0) return;
    this.score += points;
    bus.emit('score:changed', { score: this.score, delta: points });
  }

  /** Returns true when the player still has lives left. */
  loseLife(): boolean {
    const before = this.lives;
    this.lives = Math.max(0, this.lives - 1);
    if (this.currentLevelId) {
      this.hitsByLevel[this.currentLevelId] = (this.hitsByLevel[this.currentLevelId] ?? 0) + 1;
    }
    bus.emit('lives:changed', { lives: this.lives, delta: this.lives - before });
    return this.lives > 0;
  }

  /** Returns true if a life was actually added (false when already at max). */
  gainLife(): boolean {
    if (this.lives >= LIVES.MAX) return false;
    this.lives += 1;
    bus.emit('lives:changed', { lives: this.lives, delta: 1 });
    return true;
  }

  reset(): void {
    this.lives = LIVES.START;
    this.coins = 0;
    this.score = 0;
    this.levelCoins = 0;
    this.currentLevelId = '';
    this.hitsByLevel = {};
    this.snapshot = { coins: 0, score: 0 };
  }
}

export const gameState = new GameState();
