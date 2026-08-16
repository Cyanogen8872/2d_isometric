import Phaser from 'phaser';

/**
 * wall1 (left) — default_wall/wall1-sheet.json:
 * - Slice 1 end: (1,0) 75×217
 * - Slice 2 mid: (83,0) 65×214
 * - Slice 3 join: (220,1) 2×184
 *
 * wall2 (right) — mirror of wall1:
 * - Slice 1 end: (151,0) 75×217
 * - Slice 2 mid: (79,0) 65×214
 */
const WALL1_FRAMES = [
  { name: 'wall_mid', x: 83, y: 0, w: 65, h: 214 },
  { name: 'wall_end', x: 1, y: 0, w: 75, h: 217 },
  { name: 'wall_start', x: 83, y: 0, w: 65, h: 214 },
  // Slice 3: 2px corner join (1px overlap into left + right walls)
  { name: 'wall_join', x: 220, y: 1, w: 2, h: 184 },
];

const WALL2_FRAMES = [
  { name: 'wall_mid', x: 79, y: 0, w: 65, h: 214 },
  { name: 'wall_end', x: 151, y: 0, w: 75, h: 217 },
  { name: 'wall_start', x: 79, y: 0, w: 65, h: 214 },
];

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload() {
    this.load.image('floor', 'images/floor/floor2.png');
    this.load.image('long_chair', 'images/chair/long_chair.png');
    this.load.image('frame1', 'images/dec/frame/frame1.png');
    this.load.image('wall1_sheet', 'images/wall/default_wall/wall1-sheet.png');
    this.load.image('wall2_sheet', 'images/wall/default_wall/wall2-sheet.png');
    this.load.tilemapTiledJSON('room', 'maps/room.json');
  }

  create() {
    this.registerWallFrames('wall1_sheet', WALL1_FRAMES);
    this.registerWallFrames('wall2_sheet', WALL2_FRAMES);
    this.scene.start('GameScene');
  }

  registerWallFrames(textureKey, frames) {
    const sheet = this.textures.get(textureKey);
    if (!sheet) {
      return;
    }
    for (const frame of frames) {
      if (sheet.has(frame.name)) {
        sheet.remove(frame.name);
      }
      sheet.add(frame.name, 0, frame.x, frame.y, frame.w, frame.h);
    }
    sheet.setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
}
