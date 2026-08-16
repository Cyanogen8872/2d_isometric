import {
  fillFloorDiamond,
  floorToScreen,
  screenToFloor,
  strokeFloorDiamond,
} from '../iso/grid.js';
import { DEPTH_PREVIEW, floorDepth } from '../iso/depth.js';

const COLOR_VALID = 0x3dcc7a;
const COLOR_INVALID = 0xe85d5d;

/**
 * Expand tool: place new floor tiles on empty edge cells.
 */
export class ExpandSystem {
  /**
   * @param {Phaser.Scene} scene
   * @param {{
   *   floorMap: import('./FloorMap.js').FloorMap,
   *   inventory: import('../ui/InventoryBar.js').InventoryBar,
   *   registerWorld: (obj) => void,
   *   onExpanded: () => void,
   * }} opts
   */
  constructor(scene, opts) {
    this.scene = scene;
    this.floorMap = opts.floorMap;
    this.inventory = opts.inventory;
    this.registerWorld = opts.registerWorld;
    this.onExpanded = opts.onExpanded;

    this.active = false;
    this.cursor = { fx: 0, fy: 0 };
    this.isValid = false;
    this.visible = false;

    this.highlight = scene.add.graphics().setDepth(DEPTH_PREVIEW);
    this.registerWorld(this.highlight);
    this.ghost = null;
  }

  get isPlacing() {
    return this.active;
  }

  begin() {
    this.cancel(false);
    this.active = true;
    this.ghost = this.scene.add
      .image(0, 0, 'floor')
      .setOrigin(0.5, 0)
      .setAlpha(0.5)
      .setDepth(DEPTH_PREVIEW + 1)
      .setVisible(false);
    this.registerWorld(this.ghost);
  }

  cancel(clearInventorySelection = true) {
    this.active = false;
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

  handlePointerMove(pointer) {
    if (!this.active || this.inventory.hitTestScreen(pointer.y)) {
      this.hidePreview();
      return;
    }

    const world = this.scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const { fx, fy } = screenToFloor(world.x, world.y);
    this.cursor = { fx, fy };
    this.visible = true;
    this.isValid = this.floorMap.isValidExpand(fx, fy);
    this.redraw();
  }

  handlePointerDown(pointer) {
    if (!this.active) {
      return false;
    }
    if (pointer.rightButtonDown()) {
      this.cancel(true);
      return false;
    }
    if (!pointer.leftButtonDown() || this.inventory.hitTestScreen(pointer.y)) {
      return false;
    }
    if (!this.visible || !this.isValid) {
      this.pulseInvalid();
      return false;
    }
    return this.commit();
  }

  commit() {
    const { fx, fy } = this.cursor;
    if (!this.floorMap.isValidExpand(fx, fy)) {
      return false;
    }

    const tip = floorToScreen(fx, fy);
    const sprite = this.scene.add
      .image(tip.x, tip.y, 'floor')
      .setOrigin(0.5, 0)
      .setDepth(floorDepth(fx, fy));
    this.registerWorld(sprite);
    this.floorMap.add(fx, fy, sprite);
    this.onExpanded?.();
    this.redraw();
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
    if (!this.active || !this.visible) {
      this.hidePreview();
      return;
    }

    const { fx, fy } = this.cursor;
    const color = this.isValid ? COLOR_VALID : COLOR_INVALID;
    this.highlight.clear();
    fillFloorDiamond(this.highlight, fx, fy, color, 0.4);
    strokeFloorDiamond(this.highlight, fx, fy, color, 0.9);

    const tip = floorToScreen(fx, fy);
    this.ghost
      .setPosition(tip.x, tip.y)
      .setTint(this.isValid ? 0xffffff : 0xff8888)
      .setVisible(true);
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
          this.ghost.setAlpha(0.5);
        }
      },
    });
  }
}
