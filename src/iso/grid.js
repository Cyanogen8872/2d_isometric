/** Base grid unit in pixels. */
export const UNIT = 64;

/** Each floor2 tile covers this many units on each iso axis. */
export const FLOOR_TILE_UNITS = 2;

/** Initial room size in floor tiles (Tiled map). */
export const ROOM_FLOOR_TILES = 3;

/** Floor sprite (surface) size. */
export const FLOOR_TILE_W = UNIT * FLOOR_TILE_UNITS; // 128
export const FLOOR_TILE_H = UNIT; // 64
export const FLOOR_TILE_DEPTH = 10;

/** Unit cell diamond (64×32). */
export const CELL_W = UNIT;
export const CELL_H = UNIT / 2;

/**
 * Unit-grid cell → screen position of the diamond's top tip.
 */
export function gridToScreen(gx, gy) {
  return {
    x: (gx - gy) * (CELL_W / 2),
    y: (gx + gy) * (CELL_H / 2),
  };
}

/**
 * Floor-tile coords → screen tip (same as unit tip at fx*2, fy*2).
 */
export function floorToScreen(fx, fy) {
  return gridToScreen(fx * FLOOR_TILE_UNITS, fy * FLOOR_TILE_UNITS);
}

/**
 * World point → unit-grid cell (floored).
 */
export function screenToGrid(wx, wy) {
  const a = wx / (CELL_W / 2);
  const b = wy / (CELL_H / 2);
  return {
    gx: Math.floor((a + b) / 2),
    gy: Math.floor((b - a) / 2),
  };
}

/**
 * World point → floor-tile cell.
 */
export function screenToFloor(wx, wy) {
  const { gx, gy } = screenToGrid(wx, wy);
  return {
    fx: Math.floor(gx / FLOOR_TILE_UNITS),
    fy: Math.floor(gy / FLOOR_TILE_UNITS),
  };
}

/**
 * Ground-plane center of a w×h footprint whose origin cell is (gx, gy).
 */
export function footprintCenter(gx, gy, w, h) {
  const tip = gridToScreen(gx + w / 2, gy + h / 2);
  return {
    x: tip.x,
    y: tip.y + CELL_H / 2,
  };
}

/** Draw a filled unit diamond (cell) into a Graphics object. */
export function fillCellDiamond(graphics, gx, gy, fillColor, alpha = 0.35) {
  const tip = gridToScreen(gx, gy);
  const hw = CELL_W / 2;
  const hh = CELL_H / 2;
  graphics.fillStyle(fillColor, alpha);
  graphics.beginPath();
  graphics.moveTo(tip.x, tip.y);
  graphics.lineTo(tip.x + hw, tip.y + hh);
  graphics.lineTo(tip.x, tip.y + CELL_H);
  graphics.lineTo(tip.x - hw, tip.y + hh);
  graphics.closePath();
  graphics.fillPath();
}

/** Highlight a whole floor tile (2×2 units). */
export function fillFloorDiamond(graphics, fx, fy, fillColor, alpha = 0.35) {
  const tip = floorToScreen(fx, fy);
  const hw = FLOOR_TILE_W / 2;
  const hh = FLOOR_TILE_H / 2;
  graphics.fillStyle(fillColor, alpha);
  graphics.beginPath();
  graphics.moveTo(tip.x, tip.y);
  graphics.lineTo(tip.x + hw, tip.y + hh);
  graphics.lineTo(tip.x, tip.y + FLOOR_TILE_H);
  graphics.lineTo(tip.x - hw, tip.y + hh);
  graphics.closePath();
  graphics.fillPath();
}

export function strokeFloorDiamond(graphics, fx, fy, color, alpha = 0.9) {
  const tip = floorToScreen(fx, fy);
  const hw = FLOOR_TILE_W / 2;
  const hh = FLOOR_TILE_H / 2;
  graphics.lineStyle(2, color, alpha);
  graphics.beginPath();
  graphics.moveTo(tip.x, tip.y);
  graphics.lineTo(tip.x + hw, tip.y + hh);
  graphics.lineTo(tip.x, tip.y + FLOOR_TILE_H);
  graphics.lineTo(tip.x - hw, tip.y + hh);
  graphics.closePath();
  graphics.strokePath();
}

export function cellsInFootprint(gx, gy, w, h) {
  const cells = [];
  for (let dy = 0; dy < h; dy += 1) {
    for (let dx = 0; dx < w; dx += 1) {
      cells.push({ gx: gx + dx, gy: gy + dy });
    }
  }
  return cells;
}
