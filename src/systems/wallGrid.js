import { FLOOR_TILE_H, FLOOR_TILE_W, floorToScreen } from '../iso/grid.js';

/** Hangable wall face height in units. */
export const WALL_HEIGHT_UNITS = 6;
/** One wall unit in pixels (height and along-wall). */
export const WALL_UNIT_PX = 32;
/** Hangable face height in px. */
export const WALL_FACE_H = WALL_HEIGHT_UNITS * WALL_UNIT_PX; // 192
/** Horizontal wall units per floor tile (~64px face). */
export const WALL_COLS_PER_TILE = 2;

/**
 * @typedef {'left' | 'right'} WallSide
 *
 * @typedef {{
 *   side: WallSide,
 *   fx: number,
 *   fy: number,
 *   p0: { x: number, y: number },
 *   ax: { x: number, y: number },
 * }} WallSegment
 */

/** Exposed west edge → left wall. */
export function needsLeftWall(floorMap, fx, fy) {
  return floorMap.has(fx, fy) && !floorMap.has(fx - 1, fy);
}

/** Exposed north edge → right wall. */
export function needsRightWall(floorMap, fx, fy) {
  return floorMap.has(fx, fy) && !floorMap.has(fx, fy - 1);
}

/**
 * Build left + right wall face segments for every exposed back edge.
 * @param {import('./FloorMap.js').FloorMap} floorMap
 * @returns {WallSegment[]}
 */
export function buildWallSegments(floorMap) {
  if (floorMap.tiles.size === 0) {
    return [];
  }

  /** @type {WallSegment[]} */
  const segments = [];

  for (const tile of floorMap.tiles.values()) {
    if (needsLeftWall(floorMap, tile.fx, tile.fy)) {
      const tip = floorToScreen(tile.fx, tile.fy);
      segments.push({
        side: 'left',
        fx: tile.fx,
        fy: tile.fy,
        p0: {
          x: tip.x - FLOOR_TILE_W / 2,
          y: tip.y + FLOOR_TILE_H / 2,
        },
        ax: { x: FLOOR_TILE_W / 2, y: -FLOOR_TILE_H / 2 },
      });
    }
    if (needsRightWall(floorMap, tile.fx, tile.fy)) {
      const tip = floorToScreen(tile.fx, tile.fy);
      segments.push({
        side: 'right',
        fx: tile.fx,
        fy: tile.fy,
        p0: {
          x: tip.x + FLOOR_TILE_W / 2,
          y: tip.y + FLOOR_TILE_H / 2,
        },
        ax: { x: -FLOOR_TILE_W / 2, y: -FLOOR_TILE_H / 2 },
      });
    }
  }

  return segments;
}

/**
 * Map world point → wall cell, or null if not on a wall face.
 * @param {number} wx
 * @param {number} wy
 * @param {WallSegment[]} segments
 * @returns {{ side: WallSide, fx: number, fy: number, col: number, hu: number, segment: WallSegment } | null}
 */
export function worldToWallCell(wx, wy, segments) {
  let best = null;
  let bestDist = Infinity;

  for (const seg of segments) {
    const hit = projectOntoSegment(wx, wy, seg);
    if (!hit) {
      continue;
    }
    if (hit.dist < bestDist) {
      bestDist = hit.dist;
      best = {
        side: seg.side,
        fx: seg.fx,
        fy: seg.fy,
        col: hit.col,
        hu: hit.hu,
        segment: seg,
      };
    }
  }
  return best;
}

/**
 * @param {number} wx
 * @param {number} wy
 * @param {WallSegment} seg
 */
function projectOntoSegment(wx, wy, seg) {
  const { p0, ax } = seg;
  if (Math.abs(ax.x) < 1e-6) {
    return null;
  }
  const s = (wx - p0.x) / ax.x;
  const t = p0.y + s * ax.y - wy; // px up from floor contact
  if (s < -0.02 || s > 1.02 || t < -4 || t > WALL_FACE_H + 4) {
    return null;
  }
  const sClamped = Math.min(1, Math.max(0, s));
  const tClamped = Math.min(WALL_FACE_H - 0.001, Math.max(0, t));
  const col = Math.min(
    WALL_COLS_PER_TILE - 1,
    Math.floor(sClamped * WALL_COLS_PER_TILE),
  );
  const hu = Math.min(
    WALL_HEIGHT_UNITS - 1,
    Math.floor(tClamped / WALL_UNIT_PX),
  );
  const cx = cellCenter(seg, col, hu);
  const dist = (wx - cx.x) ** 2 + (wy - cx.y) ** 2;
  return { col, hu, dist };
}

/**
 * World position of the center of a wall cell.
 * @param {WallSegment} seg
 * @param {number} col 0 .. COLS_PER_TILE-1
 * @param {number} hu 0 .. HEIGHT-1 (0 = bottom)
 */
export function cellCenter(seg, col, hu) {
  const s = (col + 0.5) / WALL_COLS_PER_TILE;
  const t = (hu + 0.5) * WALL_UNIT_PX;
  return {
    x: seg.p0.x + s * seg.ax.x,
    y: seg.p0.y + s * seg.ax.y - t,
  };
}

/**
 * World position for hanging: top-center of the footprint's top row.
 * @param {WallSegment} seg
 * @param {number} col origin column
 * @param {number} hu origin height (bottom of footprint)
 * @param {number} w width in wall units
 * @param {number} h height in wall units
 */
export function hangAnchor(seg, col, hu, w, h) {
  const s = (col + w / 2) / WALL_COLS_PER_TILE;
  const t = (hu + h) * WALL_UNIT_PX; // top edge of footprint
  return {
    x: seg.p0.x + s * seg.ax.x,
    y: seg.p0.y + s * seg.ax.y - t,
  };
}

/**
 * Quad corners for a wall cell (for highlight), clockwise from bottom-along.
 * @param {WallSegment} seg
 * @param {number} col
 * @param {number} hu
 */
export function cellQuad(seg, col, hu) {
  const s0 = col / WALL_COLS_PER_TILE;
  const s1 = (col + 1) / WALL_COLS_PER_TILE;
  const t0 = hu * WALL_UNIT_PX;
  const t1 = (hu + 1) * WALL_UNIT_PX;
  const corner = (s, t) => ({
    x: seg.p0.x + s * seg.ax.x,
    y: seg.p0.y + s * seg.ax.y - t,
  });
  return [corner(s0, t0), corner(s1, t0), corner(s1, t1), corner(s0, t1)];
}

/**
 * Find segment for a floor tile side.
 * @param {WallSegment[]} segments
 * @param {WallSide} side
 * @param {number} fx
 * @param {number} fy
 */
export function findSegment(segments, side, fx, fy) {
  return (
    segments.find((s) => s.side === side && s.fx === fx && s.fy === fy) ?? null
  );
}

/**
 * Stable wall-index string for occupancy.
 * @param {WallSide} side
 * @param {number} fx
 * @param {number} fy
 * @param {number} col
 * @param {number} hu
 */
export function wallCellKey(side, fx, fy, col, hu) {
  return `${side}:${fx},${fy}:${col},${hu}`;
}

/**
 * Expand footprint into wall cells. Returns null if out of tile/height bounds.
 * @param {WallSide} side
 * @param {number} fx
 * @param {number} fy
 * @param {number} col
 * @param {number} hu
 * @param {number} w
 * @param {number} h
 * @returns {{ side: WallSide, fx: number, fy: number, col: number, hu: number }[] | null}
 */
export function cellsInWallFootprint(side, fx, fy, col, hu, w, h) {
  if (col < 0 || hu < 0 || hu + h > WALL_HEIGHT_UNITS) {
    return null;
  }
  if (col + w > WALL_COLS_PER_TILE) {
    // Footprint must stay on one floor-tile segment for now
    return null;
  }
  /** @type {{ side: WallSide, fx: number, fy: number, col: number, hu: number }[]} */
  const cells = [];
  for (let dy = 0; dy < h; dy += 1) {
    for (let dx = 0; dx < w; dx += 1) {
      cells.push({ side, fx, fy, col: col + dx, hu: hu + dy });
    }
  }
  return cells;
}
