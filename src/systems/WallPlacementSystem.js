import {
  WALL_COLS_PER_TILE,
  WALL_UNIT_PX,
  buildWallSegments,
  cellQuad,
  cellsInWallFootprint,
  findSegment,
  hangAnchor,
  worldToWallCell,
} from './wallGrid.js';
import { DEPTH_PREVIEW, wallItemDepth } from '../iso/depth.js';

const COLOR_VALID = 0x3dcc7a;
const COLOR_INVALID = 0xe85d5d;

/**
 * Wall-furniture placement: map pointer → (wall tile + height unit),
 * green/red preview, click to hang.
 */
export class WallPlacementSystem {
  /**
   * @param {Phaser.Scene} scene
   * @param {{
   *   floorMap: import('./FloorMap.js').FloorMap,
   *   wallOccupancy: import('./WallOccupancy.js').WallOccupancy,
   *   inventory: import('../ui/InventoryBar.js').InventoryBar,
   *   registerWorld: (obj) => void,
   * }} opts
   */
  constructor(scene, opts) {
    this.scene = scene;
    this.floorMap = opts.floorMap;
    this.wallOccupancy = opts.wallOccupancy;
    this.inventory = opts.inventory;
    this.registerWorld = opts.registerWorld;

    this.activeItem = null;
    this.cursor = null;
    this.isValid = false;
    this.visible = false;
    this.segments = [];

    this.highlight = scene.add.graphics().setDepth(DEPTH_PREVIEW);
    this.registerWorld(this.highlight);
    this.ghost = null;
  }

  get isPlacing() {
    return this.activeItem !== null;
  }

  refreshSegments() {
    this.segments = buildWallSegments(this.floorMap);
  }

  begin(item) {
    this.cancel(false);
    this.activeItem = item;
    this.refreshSegments();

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
    this.cursor = null;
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
    if (!this.activeItem || this.inventory.hitTestScreen(pointer.y)) {
      this.hidePreview();
      return;
    }

    this.refreshSegments();
    const world = this.scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const hit = worldToWallCell(world.x, world.y, this.segments);
    if (!hit) {
      this.hidePreview();
      return;
    }

    const { w, h } = this.activeItem.size;
    this.cursor = {
      side: hit.side,
      fx: hit.fx,
      fy: hit.fy,
      col: hit.col,
      hu: hit.hu,
    };
    this.visible = true;
    this.isValid = this.wallOccupancy.canPlace(
      hit.side,
      hit.fx,
      hit.fy,
      hit.col,
      hit.hu,
      w,
      h,
    );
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
    const cur = this.cursor;
    if (!item || !cur) {
      return false;
    }
    const { w, h } = item.size;
    if (
      !this.wallOccupancy.canPlace(cur.side, cur.fx, cur.fy, cur.col, cur.hu, w, h)
    ) {
      return false;
    }
    if (!this.inventory.consume(item.id)) {
      this.cancel(true);
      return false;
    }

    this.refreshSegments();
    const seg = findSegment(this.segments, cur.side, cur.fx, cur.fy);
    if (!seg) {
      return false;
    }

    const anchor = hangAnchor(seg, cur.col, cur.hu, w, h);
    const sprite = this.scene.add
      .image(anchor.x, anchor.y, item.textureKey)
      .setOrigin(item.origin.x, item.origin.y)
      .setFlipX(cur.side === 'right')
      .setDepth(wallItemDepth(cur.fx, cur.fy, cur.hu));
    this.registerWorld(sprite);

    this.wallOccupancy.addPlacement({
      id: `${item.id}-${this.wallOccupancy.placements.length}`,
      itemId: item.id,
      side: cur.side,
      fx: cur.fx,
      fy: cur.fy,
      col: cur.col,
      hu: cur.hu,
      w,
      h,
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
    this.cursor = null;
    this.isValid = false;
    this.highlight.clear();
    if (this.ghost) {
      this.ghost.setVisible(false);
    }
  }

  redraw() {
    const item = this.activeItem;
    const cur = this.cursor;
    if (!item || !cur || !this.visible) {
      this.hidePreview();
      return;
    }

    const { w, h } = item.size;
    const color = this.isValid ? COLOR_VALID : COLOR_INVALID;
    const cells = cellsInWallFootprint(
      cur.side,
      cur.fx,
      cur.fy,
      cur.col,
      cur.hu,
      w,
      h,
    );

    this.highlight.clear();
    const seg = findSegment(this.segments, cur.side, cur.fx, cur.fy);
    if (seg && cells) {
      for (const c of cells) {
        this.fillQuad(cellQuad(seg, c.col, c.hu), color, 0.4);
      }
      this.strokeFootprint(seg, cur.col, cur.hu, w, h, color);
    } else if (seg) {
      // Out of bounds: still show origin cell in red
      this.fillQuad(cellQuad(seg, cur.col, cur.hu), color, 0.4);
    }

    if (seg && this.ghost) {
      const anchor = hangAnchor(seg, cur.col, cur.hu, w, h);
      this.ghost
        .setPosition(anchor.x, anchor.y)
        .setFlipX(cur.side === 'right')
        .setTint(this.isValid ? 0xffffff : 0xff8888)
        .setVisible(true);
    }
  }

  fillQuad(quad, color, alpha) {
    this.highlight.fillStyle(color, alpha);
    this.highlight.beginPath();
    this.highlight.moveTo(quad[0].x, quad[0].y);
    this.highlight.lineTo(quad[1].x, quad[1].y);
    this.highlight.lineTo(quad[2].x, quad[2].y);
    this.highlight.lineTo(quad[3].x, quad[3].y);
    this.highlight.closePath();
    this.highlight.fillPath();
  }

  strokeFootprint(seg, col, hu, w, h, color) {
    const s0 = col / WALL_COLS_PER_TILE;
    const s1 = (col + w) / WALL_COLS_PER_TILE;
    const t0 = hu * WALL_UNIT_PX;
    const t1 = (hu + h) * WALL_UNIT_PX;
    const corner = (s, t) => ({
      x: seg.p0.x + s * seg.ax.x,
      y: seg.p0.y + s * seg.ax.y - t,
    });
    const q = [corner(s0, t0), corner(s1, t0), corner(s1, t1), corner(s0, t1)];
    this.highlight.lineStyle(2, color, 0.9);
    this.highlight.beginPath();
    this.highlight.moveTo(q[0].x, q[0].y);
    this.highlight.lineTo(q[1].x, q[1].y);
    this.highlight.lineTo(q[2].x, q[2].y);
    this.highlight.lineTo(q[3].x, q[3].y);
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
