import { FLOOR_TILE_H, FLOOR_TILE_W, floorToScreen } from '../iso/grid.js';
import { wallDepth, wallJoinDepth } from '../iso/depth.js';
import { needsLeftWall, needsRightWall } from './wallGrid.js';

/**
 * End slice extras vs mid (same on both walls — art is mirrored):
 * 10px outer side, 2px bottom.
 */
const WALL_END_SIDE_EXTRA_PX = 10;
const WALL_END_BOTTOM_EXTRA_PX = 2;

/**
 * Left + right wall renderer.
 * - Left wall on every floor tile with an exposed west edge (!has(fx-1, fy))
 * - Right wall on every floor tile with an exposed north edge (!has(fx, fy-1))
 * - Join at tiles that have both edges (outer back corner)
 */
export class WallSystem {
  /**
   * @param {Phaser.Scene} scene
   * @param {{ registerWorld: (obj) => void }} opts
   */
  constructor(scene, opts) {
    this.scene = scene;
    this.registerWorld = opts.registerWorld;
    /** @type {(Phaser.GameObjects.Image | Phaser.GameObjects.Graphics)[]} */
    this.sprites = [];
  }

  destroy() {
    for (const sprite of this.sprites) {
      sprite.destroy();
    }
    this.sprites = [];
  }

  /**
   * @param {import('./FloorMap.js').FloorMap} floorMap
   */
  rebuild(floorMap) {
    this.destroy();
    if (floorMap.tiles.size === 0) {
      return;
    }

    for (const run of getLeftEdgeRuns(floorMap)) {
      for (const tile of run.tiles) {
        this.spawnLeftWall(
          tile.fx,
          tile.fy,
          sliceForWall(floorMap, 'left', tile.fx, tile.fy),
        );
      }
    }

    for (const run of getRightEdgeRuns(floorMap)) {
      for (const tile of run.tiles) {
        this.spawnRightWall(
          tile.fx,
          tile.fy,
          sliceForWall(floorMap, 'right', tile.fx, tile.fy),
        );
      }
    }

    this.spawnCornerJoins(floorMap);
  }

  spawnLeftWall(fx, fy, frameName) {
    const tip = floorToScreen(fx, fy);
    const floorLeftMidX = tip.x - FLOOR_TILE_W / 2;
    const floorLeftMidY = tip.y + FLOOR_TILE_H / 2;

    const isEnd = frameName === 'wall_end';
    const sideExtra = isEnd ? WALL_END_SIDE_EXTRA_PX : 0;
    const bottomExtra = isEnd ? WALL_END_BOTTOM_EXTRA_PX : 0;

    const sprite = this.scene.add
      .image(
        floorLeftMidX - sideExtra,
        floorLeftMidY + bottomExtra,
        'wall1_sheet',
        frameName,
      )
      .setOrigin(0, 1)
      .setDepth(wallDepth(fx, fy));
    this.registerWorld(sprite);
    this.sprites.push(sprite);
  }

  spawnRightWall(fx, fy, frameName) {
    const tip = floorToScreen(fx, fy);
    const floorRightMidX = tip.x + FLOOR_TILE_W / 2;
    const floorRightMidY = tip.y + FLOOR_TILE_H / 2;

    const isEnd = frameName === 'wall_end';
    const sideExtra = isEnd ? WALL_END_SIDE_EXTRA_PX : 0;
    const bottomExtra = isEnd ? WALL_END_BOTTOM_EXTRA_PX : 0;

    const sprite = this.scene.add
      .image(
        floorRightMidX + sideExtra,
        floorRightMidY + bottomExtra,
        'wall2_sheet',
        frameName,
      )
      .setOrigin(1, 1)
      .setDepth(wallDepth(fx, fy));
    this.registerWorld(sprite);
    this.sprites.push(sprite);
  }

  /**
   * 2px join at every corner where left + right walls meet.
   * - Outer (凸): bottom at floor mid of the corner tile
   * - Inner (凹): shared wall foot = leftMid of (fx+1,fy)
   */
  spawnCornerJoins(floorMap) {
    /** @type {Set<string>} */
    const drawn = new Set();

    /**
     * @param {string} key
     * @param {number} x
     * @param {number} bottomY
     * @param {number} depthFx
     * @param {number} depthFy
     */
    const drawJoinAt = (key, x, bottomY, depthFx, depthFy) => {
      if (drawn.has(key)) {
        return;
      }
      drawn.add(key);
      const joinH = 182;
      const g = this.scene.add
        .graphics()
        .setDepth(wallJoinDepth(depthFx, depthFy));
      g.lineStyle(2, 0x5b4a41, 0.3);
      g.beginPath();
      g.moveTo(x, bottomY);
      g.lineTo(x, bottomY - joinH);
      g.strokePath();
      this.registerWorld(g);
      this.sprites.push(g);
    };

    // Outer corners
    for (const { fx, fy } of floorMap.tiles.values()) {
      if (needsLeftWall(floorMap, fx, fy) && needsRightWall(floorMap, fx, fy)) {
        const tip = floorToScreen(fx, fy);
        drawJoinAt(
          `o:${fx},${fy}`,
          tip.x,
          tip.y + FLOOR_TILE_H / 2,
          fx,
          fy,
        );
      }
    }

    // Inner corners: empty (fx,fy) with left wall on (fx+1,fy) and right on (fx,fy+1)
    const { minFx, maxFx, minFy, maxFy } = floorMap.getTileBounds();
    for (let fx = minFx - 1; fx <= maxFx; fx += 1) {
      for (let fy = minFy - 1; fy <= maxFy; fy += 1) {
        if (floorMap.has(fx, fy)) {
          continue;
        }
        if (
          !needsLeftWall(floorMap, fx + 1, fy) ||
          !needsRightWall(floorMap, fx, fy + 1)
        ) {
          continue;
        }
        const tipL = floorToScreen(fx + 1, fy);
        const x = tipL.x - FLOOR_TILE_W / 2;
        const bottomY = tipL.y + FLOOR_TILE_H / 2;
        drawJoinAt(`i:${fx},${fy}`, x, bottomY, fx + 1, fy + 1);
      }
    }
  }
}

/**
 * Consecutive left-wall runs: same fx, consecutive fy, west edge exposed.
 * @param {import('./FloorMap.js').FloorMap} floorMap
 */
export function getLeftEdgeRuns(floorMap) {
  const tiles = [...floorMap.tiles.values()]
    .filter((t) => needsLeftWall(floorMap, t.fx, t.fy))
    .sort((a, b) => a.fx - b.fx || a.fy - b.fy);

  /** @type {{ fx: number, fyStart: number, fyEnd: number, tiles: { fx: number, fy: number }[] }[]} */
  const runs = [];
  for (const tile of tiles) {
    const last = runs[runs.length - 1];
    if (last && last.fx === tile.fx && tile.fy === last.fyEnd + 1) {
      last.fyEnd = tile.fy;
      last.tiles.push(tile);
    } else {
      runs.push({
        fx: tile.fx,
        fyStart: tile.fy,
        fyEnd: tile.fy,
        tiles: [tile],
      });
    }
  }
  return runs;
}

/**
 * Consecutive right-wall runs: same fy, consecutive fx, north edge exposed.
 * @param {import('./FloorMap.js').FloorMap} floorMap
 */
export function getRightEdgeRuns(floorMap) {
  const tiles = [...floorMap.tiles.values()]
    .filter((t) => needsRightWall(floorMap, t.fx, t.fy))
    .sort((a, b) => a.fy - b.fy || a.fx - b.fx);

  /** @type {{ fy: number, fxStart: number, fxEnd: number, tiles: { fx: number, fy: number }[] }[]} */
  const runs = [];
  for (const tile of tiles) {
    const last = runs[runs.length - 1];
    if (last && last.fy === tile.fy && tile.fx === last.fxEnd + 1) {
      last.fxEnd = tile.fx;
      last.tiles.push(tile);
    } else {
      runs.push({
        fy: tile.fy,
        fxStart: tile.fx,
        fxEnd: tile.fx,
        tiles: [tile],
      });
    }
  }
  return runs;
}

/**
 * Outer: both walls on same tile.
 * Inner: left (fx,fy) meets right at (fx-1, fy+1);
 *        right (fx,fy) meets left at (fx+1, fy-1).
 * @param {import('./FloorMap.js').FloorMap} floorMap
 * @param {'left' | 'right'} side
 */
export function meetsPerpendicularWall(floorMap, side, fx, fy) {
  if (side === 'left') {
    return (
      needsRightWall(floorMap, fx, fy) ||
      needsRightWall(floorMap, fx - 1, fy + 1)
    );
  }
  return (
    needsLeftWall(floorMap, fx, fy) ||
    needsLeftWall(floorMap, fx + 1, fy - 1)
  );
}

/**
 * Shared left/right slice rules:
 * - meets perpendicular wall (outer/inner corner) → Slice 2
 * - same-edge neighbors on both sides → Slice 2
 * - alone / run end → Slice 1
 * - run start → Slice 2
 * @param {import('./FloorMap.js').FloorMap} floorMap
 * @param {'left' | 'right'} side
 */
export function sliceForWall(floorMap, side, fx, fy) {
  if (meetsPerpendicularWall(floorMap, side, fx, fy)) {
    return 'wall_mid';
  }

  const prev =
    side === 'left'
      ? needsLeftWall(floorMap, fx, fy - 1)
      : needsRightWall(floorMap, fx - 1, fy);
  const next =
    side === 'left'
      ? needsLeftWall(floorMap, fx, fy + 1)
      : needsRightWall(floorMap, fx + 1, fy);

  if (prev && next) {
    return 'wall_mid';
  }
  if (!prev && !next) {
    return 'wall_end';
  }
  if (prev && !next) {
    return 'wall_end';
  }
  return 'wall_mid';
}

/** @deprecated Use sliceForWall(floorMap, 'left', fx, fy) */
export function sliceForLeftWall(floorMap, fx, fy) {
  return sliceForWall(floorMap, 'left', fx, fy);
}

/** @deprecated Use sliceForWall(floorMap, 'right', fx, fy) */
export function sliceForRightWall(floorMap, fx, fy) {
  return sliceForWall(floorMap, 'right', fx, fy);
}

/**
 * @deprecated Prefer sliceForWall.
 * @param {number} length
 * @returns {string[]}
 */
export function slicesForRun(length) {
  if (length <= 0) {
    return [];
  }
  if (length === 1) {
    return ['wall_end'];
  }
  if (length === 2) {
    return ['wall_mid', 'wall_end'];
  }
  return [
    ...Array.from({ length: length - 1 }, () => 'wall_mid'),
    'wall_end',
  ];
}
