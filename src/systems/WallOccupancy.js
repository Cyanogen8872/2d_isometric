import { cellsInWallFootprint, wallCellKey } from './wallGrid.js';

/** Occupancy for wall-hung furniture (per wall cell). */
export class WallOccupancy {
  constructor() {
    /** @type {Map<string, string>} */
    this.cells = new Map();
    /** @type {object[]} */
    this.placements = [];
  }

  get(side, fx, fy, col, hu) {
    return this.cells.get(wallCellKey(side, fx, fy, col, hu)) ?? null;
  }

  canPlace(side, fx, fy, col, hu, w, h, ignoreId = null) {
    const cells = cellsInWallFootprint(side, fx, fy, col, hu, w, h);
    if (!cells) {
      return false;
    }
    for (const c of cells) {
      const occ = this.get(c.side, c.fx, c.fy, c.col, c.hu);
      if (occ !== null && occ !== ignoreId) {
        return false;
      }
    }
    return true;
  }

  addPlacement(placement) {
    const cells = cellsInWallFootprint(
      placement.side,
      placement.fx,
      placement.fy,
      placement.col,
      placement.hu,
      placement.w,
      placement.h,
    );
    if (!cells) {
      return false;
    }
    this.placements.push(placement);
    for (const c of cells) {
      this.cells.set(
        wallCellKey(c.side, c.fx, c.fy, c.col, c.hu),
        placement.id,
      );
    }
    return true;
  }

  removePlacement(placementId) {
    const index = this.placements.findIndex((p) => p.id === placementId);
    if (index < 0) {
      return null;
    }
    const [placement] = this.placements.splice(index, 1);
    const cells = cellsInWallFootprint(
      placement.side,
      placement.fx,
      placement.fy,
      placement.col,
      placement.hu,
      placement.w,
      placement.h,
    );
    if (cells) {
      for (const c of cells) {
        const key = wallCellKey(c.side, c.fx, c.fy, c.col, c.hu);
        if (this.cells.get(key) === placementId) {
          this.cells.delete(key);
        }
      }
    }
    return placement;
  }

  /** Drop placements whose floor tile no longer exists. */
  pruneMissingFloor(floorMap) {
    const keep = [];
    for (const p of this.placements) {
      if (floorMap.has(p.fx, p.fy)) {
        keep.push(p);
      } else if (p.sprite) {
        p.sprite.destroy();
      }
    }
    this.cells.clear();
    this.placements = [];
    for (const p of keep) {
      this.addPlacement(p);
    }
  }
}
