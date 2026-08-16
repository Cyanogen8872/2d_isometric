/**
 * Iso draw-order bands (low → high):
 *   1. Floor tiles          — always bottom-most
 *   2. Walls + wall items   — above every floor
 *   3. Floor furniture      — above walls, sorted by X+Y
 *   4. Previews             — above world content
 *
 * Front floors must never cover back walls / wall hangings, so walls live
 * in a band above any possible floor depth.
 */

const TILE_STRIDE = 10;
/** Clears the floor band even for large expanded rooms. */
const WALL_BAND = 100000;
/** Floor furniture above walls. */
const FLOOR_ITEM_BAND = 200000;

/** Floor tile surface — bottom layer. */
export function floorDepth(fx, fy) {
  return (fx + fy) * TILE_STRIDE;
}

/** Wall sprites — always above all floors. */
export function wallDepth(fx, fy) {
  return WALL_BAND + (fx + fy) * TILE_STRIDE + 5;
}

/** Corner join / seam on the wall. */
export function wallJoinDepth(fx, fy) {
  return WALL_BAND + (fx + fy) * TILE_STRIDE + 6;
}

/**
 * Wall-hung items: on the wall face, just above that wall sprite.
 * Higher hu draws slightly later on the same tile.
 */
export function wallItemDepth(fx, fy, hu = 0) {
  return WALL_BAND + (fx + fy) * TILE_STRIDE + 7 + hu * 0.01;
}

/**
 * Floor furniture: above floors and walls; sort by footprint front cell.
 */
export function floorItemDepth(gx, gy, w = 1, h = 1) {
  return FLOOR_ITEM_BAND + (gx + w - 1) + (gy + h - 1);
}

/** Preview ghosts / highlights above world content. */
export const DEPTH_PREVIEW = 900000;
