export const CATEGORIES = [
  { id: 'chair', name: '椅子' },
  { id: 'plant', name: '植物' },
  { id: 'table', name: '桌子' },
  { id: 'dec', name: '裝飾' },
  { id: 'tool', name: '工具' },
];

/**
 * Furniture / tool catalog.
 * sizes are in UNIT cells (64px) for floor items.
 * Wall items use size in wall units (32px) and placement: 'wall'.
 */
export const FURNITURE_CATALOG = [
  {
    id: 'long_chair',
    category: 'chair',
    name: '長椅',
    label: '2×1',
    textureKey: 'long_chair',
    size: { w: 2, h: 1 },
    origin: { x: 0.5, y: 0.92 },
    count: 8,
  },
  {
    id: 'sofa',
    category: 'chair',
    name: '沙發',
    label: '2×1',
    textureKey: null,
    size: { w: 2, h: 1 },
    origin: { x: 0.5, y: 0.9 },
    count: 0,
    placeholder: true,
  },
  {
    id: 'chair',
    category: 'chair',
    name: '椅子',
    label: '1×1',
    textureKey: null,
    size: { w: 1, h: 1 },
    origin: { x: 0.5, y: 0.9 },
    count: 0,
    placeholder: true,
  },
  {
    id: 'plant',
    category: 'plant',
    name: '植物',
    label: '1×1',
    textureKey: null,
    size: { w: 1, h: 1 },
    origin: { x: 0.5, y: 0.95 },
    count: 0,
    placeholder: true,
  },
  {
    id: 'table',
    category: 'table',
    name: '桌子',
    label: '2×2',
    textureKey: null,
    size: { w: 2, h: 2 },
    origin: { x: 0.5, y: 0.9 },
    count: 0,
    placeholder: true,
  },
  {
    id: 'frame1',
    category: 'dec',
    name: '畫框',
    label: '1×1',
    textureKey: 'frame1',
    placement: 'wall',
    size: { w: 1, h: 1 },
    // Hook at top-center of sprite
    origin: { x: 0.5, y: 0 },
    count: 12,
  },
  {
    id: 'expand',
    category: 'tool',
    name: '擴建',
    label: '地板',
    textureKey: 'floor',
    tool: 'expand',
    size: { w: 2, h: 2 },
    origin: { x: 0.5, y: 0 },
    count: Infinity,
    unlimited: true,
  },
];

export function getFurniture(id) {
  return FURNITURE_CATALOG.find((item) => item.id === id) ?? null;
}

export function getItemsByCategory(categoryId) {
  return FURNITURE_CATALOG.filter((item) => item.category === categoryId);
}
