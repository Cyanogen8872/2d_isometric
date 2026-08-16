import Phaser from 'phaser';
import {
  FLOOR_TILE_H,
  FLOOR_TILE_W,
  UNIT,
  floorToScreen,
} from '../iso/grid.js';
import { floorDepth } from '../iso/depth.js';
import { FloorMap } from '../systems/FloorMap.js';
import { OccupancyGrid } from '../systems/OccupancyGrid.js';
import { PlacementSystem } from '../systems/PlacementSystem.js';
import { ExpandSystem } from '../systems/ExpandSystem.js';
import { EditSystem } from '../systems/EditSystem.js';
import { WallSystem } from '../systems/WallSystem.js';
import { WallOccupancy } from '../systems/WallOccupancy.js';
import { WallPlacementSystem } from '../systems/WallPlacementSystem.js';
import { InventoryBar } from '../ui/InventoryBar.js';

export { UNIT };

const ZOOM_MIN = 0.35;
const ZOOM_MAX = 1.5;
const ZOOM_DEFAULT = 1;
/** Snap to 1.0x when zoom lands near this distance of 1. */
const ZOOM_SNAP = 0.1;
const ZOOM_LERP = 0.18;
const ZOOM_STEP = 0.12;
const PAN_MARGIN = 2000;

/**
 * Isometric room: floor from Tiled + furniture placement + expand tool.
 */
export class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
    this.targetZoom = 1;
    this.mapCenter = { x: 0, y: 0 };
    this.zoomFocus = { worldX: 0, worldY: 0, screenX: 0, screenY: 0, mode: 'room' };
    this.uiObjects = new Set();
    this.roomMap = null;
  }

  create() {
    this.textures.get('floor').setFilter(Phaser.Textures.FilterMode.LINEAR);
    if (this.textures.exists('long_chair')) {
      this.textures.get('long_chair').setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
    if (this.textures.exists('frame1')) {
      this.textures.get('frame1').setFilter(Phaser.Textures.FilterMode.LINEAR);
    }

    this.floorMap = new FloorMap();
    this.occupancy = new OccupancyGrid(this.floorMap);
    this.wallOccupancy = new WallOccupancy();

    const map = this.make.tilemap({ key: 'room' });
    this.roomMap = map;
    this.drawFloorFromTiled(map);

    this.walls = new WallSystem(this, {
      registerWorld: (obj) => this.registerWorld(obj),
    });
    this.walls.rebuild(this.floorMap);

    this.setupUiCamera();
    this.refreshRoomBounds();
    this.fitCameraToMap(true);

    this.inventory = new InventoryBar(this, {
      onSelect: (item) => this.onInventorySelect(item),
      onEditToggle: (active) => this.onEditToggle(active),
      isUiObject: (obj) => this.registerUi(obj),
    });

    this.placement = new PlacementSystem(this, {
      occupancy: this.occupancy,
      inventory: this.inventory,
      registerWorld: (obj) => this.registerWorld(obj),
    });

    this.wallPlacement = new WallPlacementSystem(this, {
      floorMap: this.floorMap,
      wallOccupancy: this.wallOccupancy,
      inventory: this.inventory,
      registerWorld: (obj) => this.registerWorld(obj),
    });

    this.expand = new ExpandSystem(this, {
      floorMap: this.floorMap,
      inventory: this.inventory,
      registerWorld: (obj) => this.registerWorld(obj),
      onExpanded: () => {
        this.refreshRoomBounds(false);
        this.walls.rebuild(this.floorMap);
        this.wallOccupancy.pruneMissingFloor(this.floorMap);
      },
    });

    this.edit = new EditSystem(this, {
      occupancy: this.occupancy,
      inventory: this.inventory,
      registerWorld: (obj) => this.registerWorld(obj),
    });

    this.setupWheelZoom();
    this.setupCameraPan();
    this.setupZoomHud();
    this.setupPlacementInput();
    this.fitCameraToMap(true);

    this.scale.on('resize', () => {
      this.fitCameraToMap(true);
      this.resizeUi();
    });
  }

  onInventorySelect(item) {
    this.placement.cancel(false);
    this.wallPlacement.cancel(false);
    this.expand.cancel(false);
    this.edit.cancel(false);
    this.inventory.setEditActive(false);

    if (item.tool === 'expand') {
      this.expand.begin();
      return;
    }
    if (item.placement === 'wall') {
      this.wallPlacement.begin(item);
      return;
    }
    this.placement.begin(item);
  }

  onEditToggle(active) {
    this.placement.cancel(false);
    this.wallPlacement.cancel(false);
    this.expand.cancel(false);
    if (active) {
      this.inventory.clearSelection();
      this.edit.begin();
    } else {
      this.edit.cancel(false);
    }
  }

  get isToolActive() {
    return (
      this.placement.isPlacing ||
      this.wallPlacement.isPlacing ||
      this.expand.isPlacing ||
      this.edit.isPlacing
    );
  }

  update() {
    const cam = this.cameras.main;
    const prevZoom = cam.zoom;
    const z = Phaser.Math.Linear(prevZoom, this.targetZoom, ZOOM_LERP);

    if (Math.abs(z - prevZoom) > 0.0005) {
      cam.setZoom(z);
      this.applyZoomFocus();
    } else if (prevZoom !== this.targetZoom) {
      cam.setZoom(this.targetZoom);
      this.applyZoomFocus();
    }

    if (this.zoomLabel) {
      const mode = this.edit?.isPlacing
        ? this.edit.isMoving
          ? ' | EDIT · moving (R rotate)'
          : ' | EDIT · click furniture'
        : '';
      this.zoomLabel.setText(`Zoom ${cam.zoom.toFixed(2)}x${mode}`);
    }
  }

  registerUi(obj) {
    this.uiObjects.add(obj);
    this.cameras.main.ignore(obj);
  }

  registerWorld(obj) {
    if (this.uiCamera) {
      this.uiCamera.ignore(obj);
    }
  }

  setupUiCamera() {
    this.uiCamera = this.cameras.add(0, 0, this.scale.width, this.scale.height);
    this.uiCamera.setZoom(1);
    this.uiCamera.transparent = true;
    this.children.list.forEach((child) => this.uiCamera.ignore(child));
  }

  setupZoomHud() {
    this.zoomLabel = this.add
      .text(16, 16, 'Zoom 1.00x', {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        fontSize: '14px',
        color: '#3d3429',
        backgroundColor: '#f7f2eccc',
        padding: { x: 10, y: 6 },
      })
      .setScrollFactor(0)
      .setDepth(21000)
      .setOrigin(0);
    this.registerUi(this.zoomLabel);
  }

  resizeUi() {
    if (this.uiCamera) {
      this.uiCamera.setSize(this.scale.width, this.scale.height);
    }
    this.inventory?.layout();
  }

  setupPlacementInput() {
    this.input.mouse?.disableContextMenu();

    this.input.on('pointermove', (pointer) => {
      if (this.isPanning) {
        return;
      }
      this.placement.handlePointerMove(pointer);
      this.wallPlacement.handlePointerMove(pointer);
      this.expand.handlePointerMove(pointer);
      this.edit.handlePointerMove(pointer);
    });

    this.input.on('pointerdown', (pointer) => {
      if (pointer.middleButtonDown() || this.isPanning) {
        return;
      }
      if (this.edit.isPlacing) {
        this.edit.handlePointerDown(pointer);
        return;
      }
      if (this.expand.isPlacing) {
        this.expand.handlePointerDown(pointer);
        return;
      }
      if (this.wallPlacement.isPlacing) {
        this.wallPlacement.handlePointerDown(pointer);
        return;
      }
      this.placement.handlePointerDown(pointer);
    });

    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.edit.isMoving) {
        this.edit.restoreMoving();
        this.edit.clearPreview();
        return;
      }
      this.placement.cancel(true);
      this.wallPlacement.cancel(true);
      this.expand.cancel(true);
      this.edit.cancel(true);
      this.inventory.setEditActive(false);
    });

    this.input.keyboard?.on('keydown-R', () => {
      if (this.placement.isPlacing) {
        this.placement.rotate();
      } else if (this.edit.isMoving) {
        this.edit.rotate();
      }
    });
  }

  setupCameraPan() {
    this.isPanning = false;
    this.panLast = { x: 0, y: 0 };

    this.input.on('pointerdown', (pointer) => {
      if (this.inventory.hitTestScreen(pointer.y)) {
        return;
      }

      const leftPan = pointer.leftButtonDown() && !this.isToolActive;
      const middlePan = pointer.middleButtonDown();
      if (!leftPan && !middlePan) {
        return;
      }

      this.isPanning = true;
      this.panLast.x = pointer.x;
      this.panLast.y = pointer.y;
      this.input.setDefaultCursor('grabbing');
    });

    this.input.on('pointermove', (pointer) => {
      if (!this.isPanning || !pointer.isDown) {
        return;
      }

      const cam = this.cameras.main;
      const dx = pointer.x - this.panLast.x;
      const dy = pointer.y - this.panLast.y;
      cam.scrollX -= dx / cam.zoom;
      cam.scrollY -= dy / cam.zoom;
      this.panLast.x = pointer.x;
      this.panLast.y = pointer.y;
    });

    this.input.on('pointerup', () => {
      if (!this.isPanning) {
        return;
      }
      this.isPanning = false;
      this.input.setDefaultCursor('default');
    });
  }

  setupWheelZoom() {
    this.input.on('wheel', (_pointer, _over, _deltaX, deltaY) => {
      const pointer = this.input.activePointer;
      if (this.inventory.hitTestScreen(pointer.y)) {
        return;
      }

      const direction = deltaY > 0 ? -1 : 1;
      let next = Phaser.Math.Clamp(
        this.targetZoom * (1 + direction * ZOOM_STEP),
        ZOOM_MIN,
        ZOOM_MAX,
      );

      // Snap to 1.0x when close — easier to land on a clean default zoom
      if (
        this.targetZoom !== ZOOM_DEFAULT &&
        Math.abs(next - ZOOM_DEFAULT) <= ZOOM_SNAP
      ) {
        next = ZOOM_DEFAULT;
      } else if (
        this.targetZoom === ZOOM_DEFAULT &&
        Math.abs(next - ZOOM_DEFAULT) <= ZOOM_SNAP
      ) {
        // Leaving 1.0x: jump past the snap zone so one notch escapes cleanly
        next = Phaser.Math.Clamp(
          ZOOM_DEFAULT * (1 + direction * (ZOOM_SNAP + ZOOM_STEP)),
          ZOOM_MIN,
          ZOOM_MAX,
        );
      }

      if (next === this.targetZoom) {
        return;
      }

      const zoomingOut = next < this.targetZoom;
      const barH = this.inventory?.height ?? 0;
      const cam = this.cameras.main;

      if (zoomingOut) {
        this.zoomFocus = {
          mode: 'room',
          worldX: this.mapCenter.x,
          worldY: this.mapCenter.y,
          screenX: cam.width / 2,
          screenY: (cam.height - barH) / 2,
        };
      } else {
        const world = cam.getWorldPoint(pointer.x, pointer.y);
        this.zoomFocus = {
          mode: 'cursor',
          worldX: world.x,
          worldY: world.y,
          screenX: pointer.x,
          screenY: pointer.y,
        };
      }

      this.targetZoom = next;
    });
  }

  applyZoomFocus() {
    const cam = this.cameras.main;
    const { worldX, worldY, screenX, screenY } = this.zoomFocus;
    const after = cam.getWorldPoint(screenX, screenY);
    cam.scrollX += worldX - after.x;
    cam.scrollY += worldY - after.y;
  }

  centerOnRoom() {
    const cam = this.cameras.main;
    const barH = this.inventory?.height ?? 0;
    cam.centerOn(this.mapCenter.x, this.mapCenter.y);
    cam.scrollY -= barH / 2 / cam.zoom;
    this.zoomFocus = {
      mode: 'room',
      worldX: this.mapCenter.x,
      worldY: this.mapCenter.y,
      screenX: cam.width / 2,
      screenY: (cam.height - barH) / 2,
    };
  }

  refreshRoomBounds(resetView = false) {
    this.roomBounds = this.floorMap.getWorldBounds();
    this.mapCenter.x = (this.roomBounds.left + this.roomBounds.right) / 2;
    this.mapCenter.y = (this.roomBounds.top + this.roomBounds.bottom) / 2;
    this.fitCameraToMap(resetView);
  }

  drawFloorFromTiled(map) {
    if (!map.getLayer('Floor')) {
      console.warn('Tiled layer "Floor" not found');
      return;
    }

    for (let fy = 0; fy < map.height; fy += 1) {
      for (let fx = 0; fx < map.width; fx += 1) {
        const tile = map.getTileAt(fx, fy, true, 'Floor');
        if (!tile || tile.index <= 0) {
          continue;
        }

        const tip = floorToScreen(fx, fy);
        const floor = this.add
          .image(tip.x, tip.y, 'floor')
          .setOrigin(0.5, 0)
          .setDepth(floorDepth(fx, fy));
        this.registerWorld(floor);
        this.floorMap.add(fx, fy, floor);
      }
    }
  }

  /**
   * @param {boolean} resetView - recenters room and resets zoom to fit
   */
  fitCameraToMap(resetView = false) {
    if (!this.roomBounds) {
      return;
    }

    const { width, height } = this.roomBounds;
    const cam = this.cameras.main;

    cam.setBounds(
      this.mapCenter.x - width / 2 - PAN_MARGIN,
      this.mapCenter.y - height / 2 - PAN_MARGIN,
      width + PAN_MARGIN * 2,
      height + PAN_MARGIN * 2,
    );

    if (!resetView) {
      return;
    }

    const barH = this.inventory?.height ?? 132;
    const fit = Math.min(
      cam.width / (width + FLOOR_TILE_W),
      (cam.height - barH) / (height + FLOOR_TILE_H),
    );
    const startZoom = Phaser.Math.Clamp(fit * 0.9, ZOOM_MIN, ZOOM_MAX);
    this.targetZoom = startZoom;
    cam.setZoom(startZoom);
    this.centerOnRoom();
  }
}
