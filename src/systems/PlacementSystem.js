import {
  CELL_H,
  CELL_W,
  cellsInFootprint,
  fillCellDiamond,
  footprintCenter,
  gridToScreen,
  screenToGrid,
} from '../iso/grid.js';
import { DEPTH_PREVIEW, floorItemDepth } from '../iso/depth.js';

const COLOR_VALID = 0x3dcc7a;
const COLOR_INVALID = 0xe85d5d;

/**
 * Placement mode: ghost preview + green/red cell highlights.
 * R = mirror furniture (swap footprint axes + flipX).
 */
export class PlacementSystem {
  /**
   * @param {Phaser.Scene} scene
   * @param {{
   *   occupancy: import('./OccupancyGrid.js').OccupancyGrid,
   *   inventory: import('../ui/InventoryBar.js').InventoryBar,
   *   registerWorld: (obj) => void,
   * }} opts
   */
  constructor(scene, opts) {
    this.scene = scene;
    this.occupancy = opts.occupancy;
    this.inventory = opts.inventory;
    this.registerWorld = opts.registerWorld;

    this.activeItem = null;
    /** Mirrored along the other iso axis (R key). */
    this.mirrored = false;
    this.cursor = { gx: 0, gy: 0 };
    this.isValid = false;
    this.visible = false;

    this.highlight = scene.add.graphics().setDepth(DEPTH_PREVIEW);
    this.registerWorld(this.highlight);

    this.ghost = null;
  }

  get isPlacing() {
    return this.activeItem !== null;
  }

  /** Current footprint after mirror. */
  getOrientedSize() {
    const { w, h } = this.activeItem.size;
    if (this.mirrored && w !== h) {
      return { w: h, h: w };
    }
    return { w, h };
  }

  begin(item) {
    this.cancel(false);
    this.activeItem = item;
    this.mirrored = false;

    this.ghost = this.scene.add
      .image(0, 0, item.textureKey)
      .setOrigin(item.origin.x, item.origin.y)
      .setAlpha(0.55)
      .setDepth(DEPTH_PREVIEW + 1)
      .setVisible(false);
    this.registerWorld(this.ghost);
  }

  cancel(clearInventorySelection = true) {
    this.activeItem = null;
    this.mirrored = false;
    this.visible = false;
    this.isValid = false;
    this.highlight.clear();
    if (this.ghost) {
      this.ghost.destroy();
      this.ghost = null;
    }
    if (clearInventorySelection) {
      this.inventory.clearSelection();
    }
  }

  /** Toggle mirror / rotate onto the other iso axis. */
  rotate() {
    if (!this.activeItem) {
      return;
    }
    this.mirrored = !this.mirrored;
    if (this.visible) {
      const { w, h } = this.getOrientedSize();
      this.isValid = this.occupancy.canPlace(this.cursor.gx, this.cursor.gy, w, h);
      this.redraw();
    }
  }

  handlePointerMove(pointer) {
    if (!this.activeItem || this.inventory.hitTestScreen(pointer.y)) {
      this.hidePreview();
      return;
    }

    const world = this.scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const { gx, gy } = screenToGrid(world.x, world.y);
    this.cursor = { gx, gy };
    this.visible = true;

    const { w, h } = this.getOrientedSize();
    this.isValid = this.occupancy.canPlace(gx, gy, w, h);
    this.redraw();
  }

  handlePointerDown(pointer) {
    if (!this.activeItem) {
      return false;
    }

    if (pointer.rightButtonDown()) {
      this.cancel(true);
      return false;
    }

    if (!pointer.leftButtonDown()) {
      return false;
    }

    if (this.inventory.hitTestScreen(pointer.y)) {
      return false;
    }

    if (!this.visible || !this.isValid) {
      this.pulseInvalid();
      return false;
    }

    return this.commit();
  }

  commit() {
    const item = this.activeItem;
    if (!item) {
      return false;
    }

    const { gx, gy } = this.cursor;
    const { w, h } = this.getOrientedSize();
    if (!this.occupancy.canPlace(gx, gy, w, h)) {
      return false;
    }
    if (!this.inventory.consume(item.id)) {
      this.cancel(true);
      return false;
    }

    const anchor = footprintCenter(gx, gy, w, h);
    const sprite = this.scene.add
      .image(anchor.x, anchor.y, item.textureKey)
      .setOrigin(item.origin.x, item.origin.y)
      .setFlipX(this.mirrored)
      .setDepth(floorItemDepth(gx, gy, w, h));
    this.registerWorld(sprite);

    this.occupancy.addPlacement({
      id: `${item.id}-${this.occupancy.placements.length}`,
      itemId: item.id,
      gx,
      gy,
      w,
      h,
      mirrored: this.mirrored,
      sprite,
    });

    if (this.inventory.getCount(item.id) > 0) {
      this.redraw();
    } else {
      this.cancel(true);
    }
    return true;
  }

  hidePreview() {
    this.visible = false;
    this.highlight.clear();
    if (this.ghost) {
      this.ghost.setVisible(false);
    }
  }

  redraw() {
    const item = this.activeItem;
    if (!item || !this.visible) {
      this.hidePreview();
      return;
    }

    const { gx, gy } = this.cursor;
    const { w, h } = this.getOrientedSize();
    const color = this.isValid ? COLOR_VALID : COLOR_INVALID;

    this.highlight.clear();
    for (const cell of cellsInFootprint(gx, gy, w, h)) {
      fillCellDiamond(this.highlight, cell.gx, cell.gy, color, 0.4);
    }
    this.strokeFootprint(gx, gy, w, h, color);

    const anchor = footprintCenter(gx, gy, w, h);
    this.ghost
      .setPosition(anchor.x, anchor.y)
      .setFlipX(this.mirrored)
      .setDepth(DEPTH_PREVIEW + 1)
      .setTint(this.isValid ? 0xffffff : 0xff8888)
      .setVisible(true);
  }

  strokeFootprint(gx, gy, w, h, color) {
    const t = gridToScreen(gx, gy);
    const r = gridToScreen(gx + w - 1, gy);
    const b = gridToScreen(gx + w - 1, gy + h - 1);
    const l = gridToScreen(gx, gy + h - 1);
    const hw = CELL_W / 2;
    const hh = CELL_H / 2;

    this.highlight.lineStyle(2, color, 0.9);
    this.highlight.beginPath();
    this.highlight.moveTo(t.x, t.y);
    this.highlight.lineTo(r.x + hw, r.y + hh);
    this.highlight.lineTo(b.x, b.y + CELL_H);
    this.highlight.lineTo(l.x - hw, l.y + hh);
    this.highlight.closePath();
    this.highlight.strokePath();
  }

  pulseInvalid() {
    if (!this.ghost?.visible) {
      return;
    }
    this.scene.tweens.add({
      targets: this.ghost,
      alpha: 0.2,
      duration: 60,
      yoyo: true,
      repeat: 2,
      onComplete: () => {
        if (this.ghost) {
          this.ghost.setAlpha(0.55);
        }
      },
    });
  }
}
