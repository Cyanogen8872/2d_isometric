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
import { getFurniture } from '../data/furnitureCatalog.js';

const COLOR_VALID = 0x3dcc7a;
const COLOR_INVALID = 0xe85d5d;
const COLOR_HOVER = 0x6eb5ff;

/**
 * Edit mode: pick up placed furniture and relocate (R to mirror).
 */
export class EditSystem {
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

    this.active = false;
    /** @type {null | object} */
    this.moving = null;
    this.mirrored = false;
    this.baseSize = { w: 1, h: 1 };
    this.cursor = { gx: 0, gy: 0 };
    this.isValid = false;
    this.visible = false;
    this.hoverPlacementId = null;

    this.highlight = scene.add.graphics().setDepth(DEPTH_PREVIEW);
    this.registerWorld(this.highlight);
    this.ghost = null;
  }

  get isPlacing() {
    return this.active;
  }

  get isMoving() {
    return this.moving !== null;
  }

  getOrientedSize() {
    const { w, h } = this.baseSize;
    if (this.mirrored && w !== h) {
      return { w: h, h: w };
    }
    return { w, h };
  }

  begin() {
    this.cancel(false);
    this.active = true;
  }

  cancel(clearInventorySelection = true) {
    if (this.moving) {
      this.restoreMoving();
    }
    this.active = false;
    this.clearPreview();
    this.clearHoverTint();
    if (clearInventorySelection) {
      this.inventory.clearSelection();
      this.inventory.setEditActive?.(false);
    }
  }

  /** Put the held piece back where it was. */
  restoreMoving() {
    if (!this.moving) {
      return;
    }
    const m = this.moving;
    const sprite = this.scene.add
      .image(0, 0, m.textureKey)
      .setOrigin(m.origin.x, m.origin.y)
      .setFlipX(m.originalMirrored)
      .setDepth(floorItemDepth(m.originalGx, m.originalGy, m.originalW, m.originalH));
    this.registerWorld(sprite);

    const anchor = footprintCenter(m.originalGx, m.originalGy, m.originalW, m.originalH);
    sprite.setPosition(anchor.x, anchor.y);

    this.occupancy.addPlacement({
      id: m.id,
      itemId: m.itemId,
      gx: m.originalGx,
      gy: m.originalGy,
      w: m.originalW,
      h: m.originalH,
      mirrored: m.originalMirrored,
      sprite,
    });

    this.moving = null;
    this.destroyGhost();
  }

  rotate() {
    if (!this.moving) {
      return;
    }
    this.mirrored = !this.mirrored;
    if (this.visible) {
      const { w, h } = this.getOrientedSize();
      this.isValid = this.occupancy.canPlace(this.cursor.gx, this.cursor.gy, w, h);
      this.redrawMove();
    }
  }

  handlePointerMove(pointer) {
    if (!this.active || this.inventory.hitTestScreen(pointer.y)) {
      this.clearPreview();
      this.clearHoverTint();
      return;
    }

    const world = this.scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const { gx, gy } = screenToGrid(world.x, world.y);
    this.cursor = { gx, gy };

    if (this.moving) {
      this.visible = true;
      const { w, h } = this.getOrientedSize();
      this.isValid = this.occupancy.canPlace(gx, gy, w, h);
      this.redrawMove();
      return;
    }

    // Hover highlight on furniture to pick
    const placement = this.occupancy.findPlacementAt(gx, gy);
    this.updateHover(placement);
  }

  handlePointerDown(pointer) {
    if (!this.active) {
      return false;
    }

    if (!this.inventory.hitTestScreen(pointer.y)) {
      const world = this.scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
      this.cursor = screenToGrid(world.x, world.y);
    }

    if (pointer.rightButtonDown()) {
      if (this.moving) {
        this.restoreMoving();
        this.clearPreview();
      } else {
        this.cancel(true);
      }
      return false;
    }

    if (!pointer.leftButtonDown() || this.inventory.hitTestScreen(pointer.y)) {
      return false;
    }

    if (this.moving) {
      const { w, h } = this.getOrientedSize();
      this.isValid = this.occupancy.canPlace(this.cursor.gx, this.cursor.gy, w, h);
      this.visible = true;
      if (!this.isValid) {
        this.pulseInvalid();
        return false;
      }
      return this.commitMove();
    }

    return this.pickUpAtCursor();
  }

  pickUpAtCursor() {
    const placement = this.occupancy.findPlacementAt(this.cursor.gx, this.cursor.gy);
    if (!placement) {
      return false;
    }

    const item = getFurniture(placement.itemId);
    if (!item || !item.textureKey) {
      return false;
    }

    this.clearHoverTint();
    this.occupancy.removePlacement(placement.id);
    placement.sprite.destroy();

    // Base catalog size (pre-mirror); placement.w/h is oriented
    this.baseSize = { w: item.size.w, h: item.size.h };
    this.mirrored = Boolean(placement.mirrored);

    this.moving = {
      id: placement.id,
      itemId: placement.itemId,
      textureKey: item.textureKey,
      origin: item.origin,
      originalGx: placement.gx,
      originalGy: placement.gy,
      originalW: placement.w,
      originalH: placement.h,
      originalMirrored: Boolean(placement.mirrored),
    };

    this.ghost = this.scene.add
      .image(0, 0, item.textureKey)
      .setOrigin(item.origin.x, item.origin.y)
      .setFlipX(this.mirrored)
      .setAlpha(0.55)
      .setDepth(DEPTH_PREVIEW + 1)
      .setVisible(false);
    this.registerWorld(this.ghost);

    this.visible = true;
    const { w, h } = this.getOrientedSize();
    this.isValid = this.occupancy.canPlace(this.cursor.gx, this.cursor.gy, w, h);
    this.redrawMove();
    return true;
  }

  commitMove() {
    if (!this.moving) {
      return false;
    }

    const { gx, gy } = this.cursor;
    const { w, h } = this.getOrientedSize();
    if (!this.occupancy.canPlace(gx, gy, w, h)) {
      return false;
    }

    const m = this.moving;
    const anchor = footprintCenter(gx, gy, w, h);
    const sprite = this.scene.add
      .image(anchor.x, anchor.y, m.textureKey)
      .setOrigin(m.origin.x, m.origin.y)
      .setFlipX(this.mirrored)
      .setDepth(floorItemDepth(gx, gy, w, h));
    this.registerWorld(sprite);

    this.occupancy.addPlacement({
      id: m.id,
      itemId: m.itemId,
      gx,
      gy,
      w,
      h,
      mirrored: this.mirrored,
      sprite,
    });

    this.moving = null;
    this.destroyGhost();
    this.clearPreview();
    // Stay in edit mode for more moves
    return true;
  }

  updateHover(placement) {
    if (placement?.id === this.hoverPlacementId) {
      return;
    }
    this.clearHoverTint();
    this.hoverPlacementId = placement?.id ?? null;
    this.highlight.clear();

    if (!placement) {
      return;
    }

    placement.sprite.setTint(0xb8d4ff);
    for (const cell of cellsInFootprint(placement.gx, placement.gy, placement.w, placement.h)) {
      fillCellDiamond(this.highlight, cell.gx, cell.gy, COLOR_HOVER, 0.25);
    }
  }

  clearHoverTint() {
    if (this.hoverPlacementId) {
      const p = this.occupancy.placements.find((x) => x.id === this.hoverPlacementId);
      p?.sprite?.clearTint();
    }
    this.hoverPlacementId = null;
  }

  redrawMove() {
    if (!this.moving || !this.visible) {
      this.clearPreview();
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

  clearPreview() {
    this.visible = false;
    this.highlight.clear();
    if (this.ghost) {
      this.ghost.setVisible(false);
    }
  }

  destroyGhost() {
    if (this.ghost) {
      this.ghost.destroy();
      this.ghost = null;
    }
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
