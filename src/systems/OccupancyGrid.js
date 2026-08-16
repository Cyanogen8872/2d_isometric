import { cellsInFootprint } from '../iso/grid.js';

/** Sparse occupancy: furniture on unit cells that have floor. */
export class OccupancyGrid {
  /**
   * @param {import('./FloorMap.js').FloorMap} floorMap
   */
  constructor(floorMap) {
    this.floorMap = floorMap;
    /** @type {Map<string, string>} */
    this.cells = new Map();
    this.placements = [];
  }

  static key(gx, gy) {
    return `${gx},${gy}`;
  }

  get(gx, gy) {
    return this.cells.get(OccupancyGrid.key(gx, gy)) ?? null;
  }

  findPlacementAt(gx, gy) {
    const id = this.get(gx, gy);
    if (!id) {
      return null;
    }
    return this.placements.find((p) => p.id === id) ?? null;
  }

  isAreaFree(gx, gy, w, h, ignorePlacementId = null) {
    for (const cell of cellsInFootprint(gx, gy, w, h)) {
      if (!this.floorMap.hasUnit(cell.gx, cell.gy)) {
        return false;
      }
      const occ = this.cells.get(OccupancyGrid.key(cell.gx, cell.gy));
      if (occ !== null && occ !== undefined && occ !== ignorePlacementId) {
        return false;
      }
    }
    return true;
  }

  canPlace(gx, gy, w, h, ignorePlacementId = null) {
    return this.isAreaFree(gx, gy, w, h, ignorePlacementId);
  }

  occupy(gx, gy, w, h, placementId) {
    for (const cell of cellsInFootprint(gx, gy, w, h)) {
      this.cells.set(OccupancyGrid.key(cell.gx, cell.gy), placementId);
    }
  }

  clearOccupation(gx, gy, w, h, placementId) {
    for (const cell of cellsInFootprint(gx, gy, w, h)) {
      const key = OccupancyGrid.key(cell.gx, cell.gy);
      if (this.cells.get(key) === placementId) {
        this.cells.delete(key);
      }
    }
  }

  addPlacement(placement) {
    this.placements.push(placement);
    this.occupy(placement.gx, placement.gy, placement.w, placement.h, placement.id);
  }

  removePlacement(placementId) {
    const index = this.placements.findIndex((p) => p.id === placementId);
    if (index < 0) {
      return null;
    }
    const [placement] = this.placements.splice(index, 1);
    this.clearOccupation(placement.gx, placement.gy, placement.w, placement.h, placement.id);
    return placement;
  }
}
