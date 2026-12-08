import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { createEntity } from '@/core/Registry';
import { ANIM, ART } from '@/content/assets';
import { levelHeight, levelWidth, kindForChar } from '@/data/legend';
import { Spring } from '@/entities/Spring';
import { Spikes } from '@/entities/Spikes';
import { tileCenter } from '@/utils/math';
import { resolveTheme } from '@/config/theme';
import type { GameScene } from '@/scenes/GameScene';
import type { Goal } from '@/entities/Goal';
import type { LevelDef, TileKind } from '@/types';

/**
 * Turns a level definition into a playable world.
 *
 * Responsibilities:
 *  - draw tiles
 *  - build *merged* static bodies for solid and one-way runs
 *  - place objects through the entity registry
 *  - answer `isSolidAt()` for enemies and other systems
 *
 * It knows nothing about the player, HUD, or scoring.
 */
export class LevelManager {
  readonly tileSize: number;
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly widthPx: number;
  readonly heightPx: number;

  readonly solids: Phaser.Physics.Arcade.StaticGroup;
  readonly oneways: Phaser.Physics.Arcade.StaticGroup;

  goal?: Goal;

  private solidGrid = new Set<string>();
  private spawned: Phaser.GameObjects.GameObject[] = [];

  constructor(
    private scene: GameScene,
    private def: LevelDef,
  ) {
    this.tileSize = def.tileSize ?? GAME.TILE_SIZE;
    this.widthTiles = levelWidth(def);
    this.heightTiles = levelHeight(def);
    this.widthPx = this.widthTiles * this.tileSize;
    this.heightPx = this.heightTiles * this.tileSize;

    this.solids = scene.physics.add.staticGroup();
    this.oneways = scene.physics.add.staticGroup();
  }

  build(): void {
    this.buildTiles();
    this.buildBodies();
    this.spawnObjects();

    this.scene.physics.world.setBounds(0, 0, this.widthPx, this.heightPx);
  }

  /** Tile coordinates -> centre of that tile, in pixels. */
  tileToWorld(tx: number, ty: number): { x: number; y: number } {
    return { x: tileCenter(tx, this.tileSize), y: tileCenter(ty, this.tileSize) };
  }

  /** Is the tile under this world position solid? Used for ledge detection. */
  isSolidAt(px: number, py: number): boolean {
    const col = Math.floor(px / this.tileSize);
    const row = Math.floor(py / this.tileSize);
    return this.solidGrid.has(`${col},${row}`);
  }

  /** Tile kind at a world position (null = empty or outside the map). */
  kindAtPx(px: number, py: number): TileKind | null {
    return this.kindAt(Math.floor(px / this.tileSize), Math.floor(py / this.tileSize));
  }

  private kindAt(x: number, y: number): TileKind | null {
    const row = this.def.map[y];
    if (!row) return null;
    const char = row[x] ?? '.';
    return kindForChar(this.def, char);
  }

  private buildTiles(): void {
    for (let y = 0; y < this.heightTiles; y++) {
      for (let x = 0; x < this.widthTiles; x++) {
        const kind = this.kindAt(x, y);
        if (!kind) continue;

        const px = tileCenter(x, this.tileSize);
        const py = tileCenter(y, this.tileSize);

        switch (kind) {
          case 'solid':
            this.solidGrid.add(`${x},${y}`);
            this.drawLand(x, y, px, py);
            break;
          case 'oneway':
            this.scene.add
              .image(px, py, ART.land.single)
              .setDisplaySize(this.tileSize, this.tileSize)
              .setDepth(DEPTH.oneway);
            break;
          case 'water':
            this.drawWater(x, y, px, py);
            break;
          case 'spike':
            this.spawned.push(new Spikes(this.scene, px, py));
            break;
          case 'spring':
            this.spawned.push(new Spring(this.scene, px, py));
            break;
        }
      }
    }
  }

  /**
   * Pick the island piece from the neighbours, so level JSON stays plain `#`:
   *  - a horizontal run gets a left cap, varied middles, and a right cap
   *  - a lone tile becomes a small floating rock
   *  - a vertical stack becomes a pillar (grass top, stone middle, base)
   */
  private drawLand(x: number, y: number, px: number, py: number): void {
    const solid = (dx: number, dy: number) => this.kindAt(x + dx, y + dy) === 'solid';
    const left = solid(-1, 0);
    const right = solid(1, 0);
    const above = solid(0, -1);
    const below = solid(0, 1);

    if (resolveTheme(this.def.theme).ground === 'stone') {
      // Fortress stone: a capped block on top, plain brick below. Exposed
      // sides get a dark outline so a ledge reads as a solid edge.
      this.scene.add
        .image(px, py, above ? ART.stone.fill : ART.stone.top)
        .setDisplaySize(this.tileSize, this.tileSize)
        .setDepth(DEPTH.tiles);
      const half = this.tileSize / 2;
      const edge = this.scene.add.graphics().setDepth(DEPTH.tiles);
      edge.fillStyle(0x24182f, 1);
      if (!left) edge.fillRect(px - half, py - half, 3, this.tileSize);
      if (!right) edge.fillRect(px + half - 3, py - half, 3, this.tileSize);
      return;
    }

    let key: string;
    if (!above) {
      if (!left && !right) key = below ? ART.land.colTop : ART.land.single;
      else if (!left) key = ART.land.left;
      else if (!right) key = ART.land.right;
      else key = ART.land.mid[(x * 7 + y * 3) % ART.land.mid.length]!;
    } else {
      key = below ? ART.land.colMid : ART.land.colBottom;
    }

    this.scene.add
      .image(px, py, key)
      .setDisplaySize(this.tileSize, this.tileSize)
      .setDepth(DEPTH.tiles);
  }

  /** Animated surface on top, still water below. The sea is a hazard. */
  private drawWater(x: number, y: number, px: number, py: number): void {
    const surface = this.kindAt(x, y - 1) !== 'water';
    if (surface) {
      const wave = this.scene.add
        .sprite(px, py, `${ANIM.waterTop}-0`)
        .setDisplaySize(this.tileSize, this.tileSize)
        .setDepth(DEPTH.water)
        .setAlpha(1);
      if (this.scene.anims.exists(ANIM.waterTop)) {
        // Offset each tile's cycle so the swell travels along the shore.
        wave.play({ key: ANIM.waterTop, startFrame: x % 3 });
      }
    } else {
      this.scene.add
        .image(px, py, `water-fill-${(x + y) % 4}`)
        .setDisplaySize(this.tileSize, this.tileSize)
        .setDepth(DEPTH.water)
        .setAlpha(1);
    }
  }

  /**
   * One body per contiguous run of tiles, not one per tile. Fewer bodies means
   * fewer collision checks and no "catching" on seams between tiles.
   */
  private buildBodies(): void {
    for (let y = 0; y < this.heightTiles; y++) {
      this.buildRunsInRow(y, 'solid', false);
      this.buildRunsInRow(y, 'oneway', true);
      this.buildWaterRuns(y);
    }
  }

  private buildRunsInRow(y: number, kind: TileKind, oneWay: boolean): void {
    let runStart = -1;

    const close = (endExclusive: number) => {
      if (runStart < 0) return;
      const count = endExclusive - runStart;
      const width = count * this.tileSize;
      const cx = runStart * this.tileSize + width / 2;
      const cy = y * this.tileSize + this.tileSize / 2;

      const rect = this.scene.add.rectangle(cx, cy, width, this.tileSize, 0x000000, 0);
      this.scene.physics.add.existing(rect, true);
      const body = rect.body as Phaser.Physics.Arcade.StaticBody;
      if (oneWay) {
        // Only the top face collides: jump up through it, stand on top.
        body.checkCollision.down = false;
        body.checkCollision.left = false;
        body.checkCollision.right = false;
        this.oneways.add(rect);
      } else {
        this.solids.add(rect);
      }
      runStart = -1;
    };

    for (let x = 0; x <= this.widthTiles; x++) {
      const matches = x < this.widthTiles && this.kindAt(x, y) === kind;
      if (matches && runStart < 0) runStart = x;
      if (!matches) close(x);
    }
  }

  /**
   * The sea: one hazard body per run of surface water. Its top sits a little
   * below the drawn surface, so the hero visibly dips in before sinking.
   */
  private buildWaterRuns(y: number): void {
    const isSurface = (x: number) => this.kindAt(x, y) === 'water' && this.kindAt(x, y - 1) !== 'water';
    let runStart = -1;
    for (let x = 0; x <= this.widthTiles; x++) {
      const matches = x < this.widthTiles && isSurface(x);
      if (matches && runStart < 0) runStart = x;
      if (matches || runStart < 0) continue;

      const sink = Math.round(this.tileSize * 0.4);
      const width = (x - runStart) * this.tileSize;
      const height = this.tileSize * 2 - sink;
      const rect = this.scene.add.rectangle(
        runStart * this.tileSize + width / 2,
        y * this.tileSize + sink + height / 2,
        width,
        height,
        0x000000,
        0,
      );
      this.scene.physics.add.existing(rect, true);
      rect.setData('water', true);
      this.scene.groups.hazards.add(rect);
      runStart = -1;
    }
  }

  private spawnObjects(): void {
    for (const spec of this.def.objects ?? []) {
      const world = {
        ...spec,
        x: tileCenter(spec.x, this.tileSize),
        y: tileCenter(spec.y, this.tileSize),
      };

      const object = createEntity(this.scene, world);
      if (!object) continue;
      this.spawned.push(object);

      if (spec.type === 'goal') this.goal = object as Goal;
    }
  }
}
