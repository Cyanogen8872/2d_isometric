import { CATEGORIES, FURNITURE_CATALOG } from '../data/furnitureCatalog.js';

const BAR_HEIGHT = 132;
const EDIT_BTN_HEIGHT = 34;
const EDIT_BTN_GAP = 8;
const SLOT_SIZE = 72;
const SLOT_GAP = 12;
const TAB_HEIGHT = 28;

/**
 * Bottom inventory with category tabs + Edit button above the bar.
 */
export class InventoryBar {
  /**
   * @param {Phaser.Scene} scene
   * @param {{
   *   onSelect: (item) => void,
   *   onEditToggle: (active: boolean) => void,
   *   isUiObject: (obj) => void,
   * }} opts
   */
  constructor(scene, opts) {
    this.scene = scene;
    this.onSelect = opts.onSelect;
    this.onEditToggle = opts.onEditToggle;
    this.isUiObject = opts.isUiObject;
    this.selectedId = null;
    this.editActive = false;
    this.activeCategory = CATEGORIES[0].id;
    this.counts = Object.fromEntries(
      FURNITURE_CATALOG.map((item) => [item.id, item.count]),
    );
    this.slots = [];
    this.tabs = [];
    this.root = scene.add.container(0, 0).setDepth(20000).setScrollFactor(0);
    this.isUiObject(this.root);
    this.build();
    this.layout();
  }

  /** Full chrome height including Edit button above the bar. */
  get height() {
    return BAR_HEIGHT + EDIT_BTN_HEIGHT + EDIT_BTN_GAP;
  }

  get barHeight() {
    return BAR_HEIGHT;
  }

  build() {
    this.buildEditButton();

    this.bg = this.scene.add
      .rectangle(0, 0, 100, BAR_HEIGHT, 0x2a241c, 0.9)
      .setOrigin(0, 0)
      .setScrollFactor(0);
    this.root.add(this.bg);
    this.isUiObject(this.bg);

    CATEGORIES.forEach((cat, index) => {
      const tab = this.createTab(cat, index);
      this.tabs.push(tab);
      this.root.add(tab.container);
    });

    FURNITURE_CATALOG.forEach((item, index) => {
      const slot = this.createSlot(item, index);
      this.slots.push(slot);
      this.root.add(slot.container);
    });

    this.refreshCategoryVisibility();
    this.refreshTabStyles();
    this.refreshEditButton();
  }

  buildEditButton() {
    this.editBtn = this.scene.add.container(0, 0).setScrollFactor(0);
    this.isUiObject(this.editBtn);

    this.editHit = this.scene.add
      .rectangle(0, 0, 96, EDIT_BTN_HEIGHT, 0x3a322a, 0.95)
      .setOrigin(0, 0)
      .setStrokeStyle(2, 0x8a7a68)
      .setInteractive({ useHandCursor: true })
      .setScrollFactor(0);
    this.isUiObject(this.editHit);

    this.editLabel = this.scene.add
      .text(48, EDIT_BTN_HEIGHT / 2, '✎ 編輯', {
        fontFamily: 'ui-sans-serif, system-ui, sans-serif',
        fontSize: '13px',
        color: '#f7f2ec',
      })
      .setOrigin(0.5)
      .setScrollFactor(0);
    this.isUiObject(this.editLabel);

    this.editHit.on('pointerover', () => {
      if (!this.editActive) {
        this.editHit.setStrokeStyle(2, 0xd4c4a8);
      }
    });
    this.editHit.on('pointerout', () => this.refreshEditButton());
    this.editHit.on('pointerup', () => this.toggleEdit());

    this.editBtn.add([this.editHit, this.editLabel]);
    this.root.add(this.editBtn);
  }

  toggleEdit() {
    this.setEditActive(!this.editActive);
    this.onEditToggle?.(this.editActive);
  }

  setEditActive(active) {
    this.editActive = active;
    if (active) {
      this.selectedId = null;
      this.refreshSlotStyles();
    }
    this.refreshEditButton();
  }

  refreshEditButton() {
    if (!this.editHit) {
      return;
    }
    if (this.editActive) {
      this.editHit.setFillStyle(0x3d5c4a, 0.98);
      this.editHit.setStrokeStyle(2, 0x7dcea0);
      this.editLabel.setColor('#e8fff0');
    } else {
      this.editHit.setFillStyle(0x3a322a, 0.95);
      this.editHit.setStrokeStyle(2, 0x8a7a68);
      this.editLabel.setColor('#f7f2ec');
    }
  }

  createTab(cat, index) {
    const container = this.scene.add.container(0, 0).setScrollFactor(0);
    this.isUiObject(container);

    const hit = this.scene.add
      .rectangle(0, 0, 72, TAB_HEIGHT, 0x3a322a, 1)
      .setOrigin(0, 0)
      .setStrokeStyle(1, 0x6a5c4e)
      .setInteractive({ useHandCursor: true })
      .setScrollFactor(0);
    this.isUiObject(hit);

    const label = this.scene.add
      .text(36, TAB_HEIGHT / 2, cat.name, {
        fontFamily: 'ui-sans-serif, system-ui, sans-serif',
        fontSize: '12px',
        color: '#f7f2ec',
      })
      .setOrigin(0.5)
      .setScrollFactor(0);
    this.isUiObject(label);

    hit.on('pointerup', () => this.setCategory(cat.id));
    container.add([hit, label]);
    return { cat, container, hit, label, index };
  }

  createSlot(item, index) {
    const container = this.scene.add.container(0, 0).setScrollFactor(0);
    this.isUiObject(container);

    const hit = this.scene.add
      .rectangle(0, 0, SLOT_SIZE, SLOT_SIZE, 0x4a3f34, 0.95)
      .setOrigin(0, 0)
      .setStrokeStyle(2, 0x8a7a68)
      .setInteractive({ useHandCursor: true })
      .setScrollFactor(0);
    this.isUiObject(hit);

    let icon = null;
    if (item.textureKey && this.scene.textures.exists(item.textureKey)) {
      icon = this.scene.add
        .image(SLOT_SIZE / 2, SLOT_SIZE / 2 - 6, item.textureKey)
        .setScrollFactor(0);
      const max = SLOT_SIZE - 22;
      const scale = Math.min(max / icon.width, max / icon.height);
      icon.setScale(scale);
      this.isUiObject(icon);
    } else {
      icon = this.scene.add
        .text(SLOT_SIZE / 2, SLOT_SIZE / 2 - 8, item.iconText || '?', {
          fontFamily: 'ui-sans-serif, system-ui, sans-serif',
          fontSize: item.iconText ? '26px' : '22px',
          color: item.iconText ? '#f7f2ec' : '#9a8b7a',
        })
        .setOrigin(0.5)
        .setScrollFactor(0);
      this.isUiObject(icon);
    }

    const name = this.scene.add
      .text(SLOT_SIZE / 2, SLOT_SIZE - 15, `${item.name}`, {
        fontFamily: 'ui-sans-serif, system-ui, sans-serif',
        fontSize: '10px',
        color: '#e8dfd4',
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0);
    this.isUiObject(name);

    const countLabel = item.unlimited ? '∞' : `×${this.counts[item.id]}`;
    const countText = this.scene.add
      .text(SLOT_SIZE - 6, 4, countLabel, {
        fontFamily: 'ui-monospace, monospace',
        fontSize: '11px',
        color: '#f7f2ec',
      })
      .setOrigin(1, 0)
      .setScrollFactor(0);
    this.isUiObject(countText);

    const sizeLabel = this.scene.add
      .text(6, 4, item.label, {
        fontFamily: 'ui-monospace, monospace',
        fontSize: '9px',
        color: '#cbbfae',
      })
      .setOrigin(0, 0)
      .setScrollFactor(0);
    this.isUiObject(sizeLabel);

    container.add([hit, icon, name, countText, sizeLabel]);

    const disabled = item.placeholder || (!item.unlimited && this.counts[item.id] <= 0);
    if (disabled) {
      hit.setFillStyle(0x3a322a, 0.7);
      container.setAlpha(0.4);
      hit.disableInteractive();
    } else {
      hit.on('pointerover', () => {
        if (this.selectedId !== item.id) {
          hit.setStrokeStyle(2, 0xd4c4a8);
        }
      });
      hit.on('pointerout', () => this.refreshSlotStyles());
      hit.on('pointerup', () => this.select(item.id));
    }

    return { item, container, hit, countText, index };
  }

  setCategory(categoryId) {
    this.activeCategory = categoryId;
    this.refreshCategoryVisibility();
    this.refreshTabStyles();
    this.layoutSlots();
  }

  refreshCategoryVisibility() {
    for (const slot of this.slots) {
      slot.container.setVisible(slot.item.category === this.activeCategory);
    }
  }

  refreshTabStyles() {
    for (const tab of this.tabs) {
      const active = tab.cat.id === this.activeCategory;
      tab.hit.setFillStyle(active ? 0x4a6b52 : 0x3a322a, 1);
      tab.hit.setStrokeStyle(1, active ? 0x7dcea0 : 0x6a5c4e);
    }
  }

  select(id) {
    const item = FURNITURE_CATALOG.find((entry) => entry.id === id);
    if (!item || item.placeholder) {
      return;
    }
    if (!item.unlimited && (this.counts[id] ?? 0) <= 0) {
      return;
    }
    // Selecting furniture leaves edit mode
    if (this.editActive) {
      this.setEditActive(false);
      this.onEditToggle?.(false);
    }
    this.selectedId = id;
    this.refreshSlotStyles();
    this.onSelect?.(item);
  }

  clearSelection() {
    this.selectedId = null;
    this.refreshSlotStyles();
  }

  refreshSlotStyles() {
    for (const slot of this.slots) {
      if (slot.item.placeholder || (!slot.item.unlimited && this.counts[slot.item.id] <= 0)) {
        continue;
      }
      const selected = slot.item.id === this.selectedId;
      slot.hit.setStrokeStyle(2, selected ? 0x7dcea0 : 0x8a7a68);
      slot.hit.setFillStyle(selected ? 0x3d5c4a : 0x4a3f34, 0.95);
    }
  }

  getCount(id) {
    return this.counts[id] ?? 0;
  }

  consume(id) {
    const item = FURNITURE_CATALOG.find((entry) => entry.id === id);
    if (item?.unlimited) {
      return true;
    }
    if ((this.counts[id] ?? 0) <= 0) {
      return false;
    }
    this.counts[id] -= 1;
    this.updateCountLabels();
    if (this.counts[id] <= 0) {
      this.clearSelection();
      const slot = this.slots.find((entry) => entry.item.id === id);
      if (slot) {
        slot.container.setAlpha(0.4);
        slot.hit.disableInteractive();
        slot.hit.setFillStyle(0x3a322a, 0.7);
      }
    }
    return true;
  }

  updateCountLabels() {
    for (const slot of this.slots) {
      if (slot.item.unlimited) {
        slot.countText.setText('∞');
      } else {
        slot.countText.setText(`×${this.counts[slot.item.id]}`);
      }
    }
  }

  layoutSlots() {
    const width = this.scene.scale.width;
    const visible = this.slots.filter((s) => s.item.category === this.activeCategory);
    const total = visible.length * SLOT_SIZE + Math.max(0, visible.length - 1) * SLOT_GAP;
    let x = Math.max(16, (width - total) / 2);
    const y = EDIT_BTN_HEIGHT + EDIT_BTN_GAP + TAB_HEIGHT + 12;
    for (const slot of this.slots) {
      if (slot.item.category !== this.activeCategory) {
        continue;
      }
      slot.container.setPosition(x, y);
      x += SLOT_SIZE + SLOT_GAP;
    }
  }

  layout() {
    const width = this.scene.scale.width;
    const height = this.scene.scale.height;
    const totalH = this.height;
    this.root.setPosition(0, height - totalH);

    // Edit button sits above the dark bar
    this.editBtn.setPosition(width - 108, 0);

    this.bg.setPosition(0, EDIT_BTN_HEIGHT + EDIT_BTN_GAP);
    this.bg.setSize(width, BAR_HEIGHT);

    let tabX = 12;
    const tabY = EDIT_BTN_HEIGHT + EDIT_BTN_GAP + 6;
    for (const tab of this.tabs) {
      tab.container.setPosition(tabX, tabY);
      tabX += 76;
    }

    this.layoutSlots();
  }

  hitTestScreen(y) {
    return y >= this.scene.scale.height - this.height;
  }
}
