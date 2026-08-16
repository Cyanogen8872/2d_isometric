import {
  FLOOR_TILE_DEPTH,
  FLOOR_TILE_H,
  FLOOR_TILE_UNITS,
  FLOOR_TILE_W,
  floorToScreen,
} from '../iso/grid.js';

/**
 * Sparse floor-tile map. Each tile covers 2×2 unit cells.
 * Keys are "fx,fy" in floor-tile coordinates (can be negative after expand).
 */
export class FloorMap {
  constructor() {
    /** @type {Map<string, { fx: number, fy: number, sprite: Phaser.GameObjects.Image }>} */
    this.tiles = new Map();
  }

  static key(fx, fy) {
    return `${fx},${fy}`;
  }

  has(fx, fy) {
    return this.tiles.has(FloorMap.key(fx, fy));
  }

  /** Unit cell has a floor under it. */
  hasUnit(gx, gy) {
    return this.has(
      Math.floor(gx / FLOOR_TILE_UNITS),
      Math.floor(gy / FLOOR_TILE_UNITS),
    );
  }

  get(fx, fy) {
    return this.tiles.get(FloorMap.key(fx, fy)) ?? null;
  }

  add(fx, fy, sprite) {
    const key = FloorMap.key(fx, fy);
    if (this.tiles.has(key)) {
      return false;
    }
    this.tiles.set(key, { fx, fy, sprite });
    return true;
  }

  /** Empty cell orthogonally adjacent to an existing floor tile. */
  isValidExpand(fx, fy) {
    if (this.has(fx, fy)) {
      return false;
    }
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    return dirs.some(([dx, dy]) => this.has(fx + dx, fy + dy));
  }

  /** Axis-aligned bounds in floor-tile coords (inclusive). */
  getTileBounds() {
    if (this.tiles.size === 0) {
      return { minFx: 0, maxFx: 0, minFy: 0, maxFy: 0 };
    }
    let minFx = Infinity;
    let maxFx = -Infinity;
    let minFy = Infinity;
    let maxFy = -Infinity;
    for (const { fx, fy } of this.tiles.values()) {
      minFx = Math.min(minFx, fx);
      maxFx = Math.max(maxFx, fx);
      minFy = Math.min(minFy, fy);
      maxFy = Math.max(maxFy, fy);
    }
    return { minFx, maxFx, minFy, maxFy };
  }

  /** World-space AABB covering all floor sprites. */
  getWorldBounds() {
    const { minFx, maxFx, minFy, maxFy } = this.getTileBounds();
    const tips = [
      floorToScreen(minFx, minFy),
      floorToScreen(maxFx, minFy),
      floorToScreen(minFx, maxFy),
      floorToScreen(maxFx, maxFy),
    ];
    const xs = tips.map((t) => t.x);
    const ys = tips.map((t) => t.y);
    const left = Math.min(...xs) - FLOOR_TILE_W / 2;
    const right = Math.max(...xs) + FLOOR_TILE_W / 2;
    const top = Math.min(...ys);
    const bottom = Math.max(...ys) + FLOOR_TILE_H + FLOOR_TILE_DEPTH;
    return {
      left,
      right,
      top,
      bottom,
      width: right - left,
      height: bottom - top,
    };
  }
}
