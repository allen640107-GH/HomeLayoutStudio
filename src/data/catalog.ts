import type {
  FloorMaterial,
  FurnitureCategory,
  FurnitureType,
  TileMaterial,
  ZLayer,
} from '../types/plan';

export interface SizePreset {
  label: string;
  width: number;
  depth: number;
}

export interface FurnitureCatalogItem {
  type: FurnitureType;
  label: string;
  category: FurnitureCategory;
  defaultWidth: number;
  defaultDepth: number;
  height3d: number;
  defaultColor: string;
  defaultShade: string;
  zLayer: ZLayer;
  paletteKind: 'fabric' | 'wood' | 'appliance';
  sizePresets: SizePreset[];
}

export const FURNITURE_CATEGORIES: { id: 'all' | FurnitureCategory; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'living', label: '客廳' },
  { id: 'bedroom', label: '臥室' },
  { id: 'dining', label: '餐廚' },
  { id: 'cabinet', label: '櫃體' },
  { id: 'appliance', label: '家電/車' },
  { id: 'decor', label: '軟裝' },
];

export const FABRIC_SWATCHES = [
  { name: '燕麥米白', color: '#E6DACA', shade: '#C2B097' },
  { name: '淺霧灰布', color: '#D7D5D0', shade: '#ABA8A0' },
  { name: '霧霾藍布', color: '#7A92A3', shade: '#556D7E' },
  { name: '森系墨綠', color: '#6A8270', shade: '#4C6352' },
  { name: '暖陶焦糖', color: '#C48A69', shade: '#9B6546' },
  { name: '深炭灰布', color: '#66686B', shade: '#46484B' },
];

export const WOOD_SWATCHES = [
  { name: '暖奶油白', color: '#ECE5DA', shade: '#CFC3B2' },
  { name: '日系淺橡', color: '#DAC8B2', shade: '#B59E84' },
  { name: '自然原木', color: '#C89E70', shade: '#9E7448' },
  { name: '溫潤胡桃', color: '#9D734E', shade: '#735032' },
  { name: '莫蘭迪灰', color: '#B8B2A9', shade: '#8F8980' },
  { name: '炭黑木紋', color: '#4E4B48', shade: '#33302E' },
];

export const APPLIANCE_SWATCHES = [
  { name: '雪霧銀白', color: '#E4E8EC', shade: '#B6C0C8' },
  { name: '奶油奶茶', color: '#EAE1D5', shade: '#C6B7A4' },
  { name: '拉絲鈦灰', color: '#8E969E', shade: '#636B73' },
  { name: '曜石黑', color: '#42464B', shade: '#282B2F' },
];

export const FURNITURE_CATALOG: FurnitureCatalogItem[] = [
  // 櫃體系統
  {
    type: 'wardrobe',
    label: '一字型衣櫃',
    category: 'cabinet',
    defaultWidth: 180,
    defaultDepth: 60,
    height3d: 64,
    defaultColor: '#DAC8B2',
    defaultShade: '#B59E84',
    zLayer: 'furniture',
    paletteKind: 'wood',
    sizePresets: [
      { label: '四尺 120×60', width: 120, depth: 60 },
      { label: '六尺 180×60', width: 180, depth: 60 },
      { label: '八尺 240×60', width: 240, depth: 60 },
    ],
  },
  {
    type: 'wardrobe_l',
    label: 'L 型轉角衣櫃',
    category: 'cabinet',
    defaultWidth: 200,
    defaultDepth: 150,
    height3d: 64,
    defaultColor: '#DAC8B2',
    defaultShade: '#B59E84',
    zLayer: 'furniture',
    paletteKind: 'wood',
    sizePresets: [
      { label: '精巧 180×130', width: 180, depth: 130 },
      { label: '標準 200×150', width: 200, depth: 150 },
      { label: '大更衣 240×180', width: 240, depth: 180 },
    ],
  },
  {
    type: 'cabinet',
    label: '一字收納櫃',
    category: 'cabinet',
    defaultWidth: 120,
    defaultDepth: 42,
    height3d: 34,
    defaultColor: '#D6C0A5',
    defaultShade: '#AE9476',
    zLayer: 'furniture',
    paletteKind: 'wood',
    sizePresets: [
      { label: '鞋櫃 100×38', width: 100, depth: 38 },
      { label: '餐邊櫃 140×45', width: 140, depth: 45 },
      { label: '矮斗櫃 120×42', width: 120, depth: 42 },
    ],
  },
  {
    type: 'cabinet_l',
    label: 'L 型轉角櫃',
    category: 'cabinet',
    defaultWidth: 170,
    defaultDepth: 120,
    height3d: 36,
    defaultColor: '#D6C0A5',
    defaultShade: '#AE9476',
    zLayer: 'furniture',
    paletteKind: 'wood',
    sizePresets: [
      { label: '玄關 150×100', width: 150, depth: 100 },
      { label: '標準 170×120', width: 170, depth: 120 },
      { label: '餐邊 210×140', width: 210, depth: 140 },
    ],
  },
  {
    type: 'tv_console',
    label: '電視櫃',
    category: 'living',
    defaultWidth: 190,
    defaultDepth: 44,
    height3d: 24,
    defaultColor: '#C09567',
    defaultShade: '#946D43',
    zLayer: 'furniture',
    paletteKind: 'wood',
    sizePresets: [
      { label: '160×42', width: 160, depth: 42 },
      { label: '190×44', width: 190, depth: 44 },
      { label: '240×45', width: 240, depth: 45 },
    ],
  },
  // 客廳
  {
    type: 'sofa_l',
    label: 'L 型沙發',
    category: 'living',
    defaultWidth: 255,
    defaultDepth: 155,
    height3d: 30,
    defaultColor: '#E0D3C0',
    defaultShade: '#B6A28A',
    zLayer: 'furniture',
    paletteKind: 'fabric',
    sizePresets: [
      { label: '精巧 230×145', width: 230, depth: 145 },
      { label: '標準 255×155', width: 255, depth: 155 },
      { label: '大器 285×170', width: 285, depth: 170 },
    ],
  },
  {
    type: 'sofa_i',
    label: '一字型沙發',
    category: 'living',
    defaultWidth: 215,
    defaultDepth: 92,
    height3d: 30,
    defaultColor: '#DDD0BD',
    defaultShade: '#B3A088',
    zLayer: 'furniture',
    paletteKind: 'fabric',
    sizePresets: [
      { label: '雙人 170×88', width: 170, depth: 88 },
      { label: '三人 215×92', width: 215, depth: 92 },
      { label: '四人 250×96', width: 250, depth: 96 },
    ],
  },
  {
    type: 'coffee_table',
    label: '茶几 / 桌',
    category: 'living',
    defaultWidth: 112,
    defaultDepth: 64,
    height3d: 18,
    defaultColor: '#C89E70',
    defaultShade: '#9B7247',
    zLayer: 'table',
    paletteKind: 'wood',
    sizePresets: [
      { label: '精巧 90×55', width: 90, depth: 55 },
      { label: '標準 112×64', width: 112, depth: 64 },
      { label: '大茶几 130×72', width: 130, depth: 72 },
    ],
  },
  // 臥室書房
  {
    type: 'bed_double',
    label: '雙人床',
    category: 'bedroom',
    defaultWidth: 180,
    defaultDepth: 195,
    height3d: 26,
    defaultColor: '#E6DACA',
    defaultShade: '#C2B097',
    zLayer: 'furniture',
    paletteKind: 'fabric',
    sizePresets: [
      { label: '標準雙人 150×190', width: 150, depth: 190 },
      { label: '雙人加大 180×195', width: 180, depth: 195 },
      { label: '特大 King 180×210', width: 180, depth: 210 },
    ],
  },
  {
    type: 'bed_single',
    label: '單人床',
    category: 'bedroom',
    defaultWidth: 105,
    defaultDepth: 190,
    height3d: 24,
    defaultColor: '#E0D6C6',
    defaultShade: '#98A89A',
    zLayer: 'furniture',
    paletteKind: 'fabric',
    sizePresets: [
      { label: '標準單人 90×190', width: 90, depth: 190 },
      { label: '單人加大 105×190', width: 105, depth: 190 },
      { label: '加寬 120×190', width: 120, depth: 190 },
    ],
  },
  {
    type: 'nightstand',
    label: '床頭櫃',
    category: 'bedroom',
    defaultWidth: 46,
    defaultDepth: 42,
    height3d: 22,
    defaultColor: '#C8A074',
    defaultShade: '#9E774D',
    zLayer: 'furniture',
    paletteKind: 'wood',
    sizePresets: [
      { label: '42×38', width: 42, depth: 38 },
      { label: '46×42', width: 46, depth: 42 },
      { label: '55×45', width: 55, depth: 45 },
    ],
  },
  {
    type: 'desk',
    label: '書桌',
    category: 'bedroom',
    defaultWidth: 135,
    defaultDepth: 60,
    height3d: 30,
    defaultColor: '#C8A074',
    defaultShade: '#9D754A',
    zLayer: 'table',
    paletteKind: 'wood',
    sizePresets: [
      { label: '110×55', width: 110, depth: 55 },
      { label: '135×60', width: 135, depth: 60 },
      { label: '160×68', width: 160, depth: 68 },
    ],
  },
  // 餐廚
  {
    type: 'dining_set_round',
    label: '圓形餐桌組',
    category: 'dining',
    defaultWidth: 108,
    defaultDepth: 108,
    height3d: 30,
    defaultColor: '#C89E70',
    defaultShade: '#9B7247',
    zLayer: 'table',
    paletteKind: 'wood',
    sizePresets: [
      { label: '三人 Ø95', width: 95, depth: 95 },
      { label: '四人 Ø108', width: 108, depth: 108 },
      { label: '六人 Ø128', width: 128, depth: 128 },
    ],
  },
  {
    type: 'dining_set_rect',
    label: '長形餐桌組',
    category: 'dining',
    defaultWidth: 155,
    defaultDepth: 85,
    height3d: 30,
    defaultColor: '#C29668',
    defaultShade: '#966D42',
    zLayer: 'table',
    paletteKind: 'wood',
    sizePresets: [
      { label: '四人 140×80', width: 140, depth: 80 },
      { label: '四~六人 155×85', width: 155, depth: 85 },
      { label: '六人 180×90', width: 180, depth: 90 },
    ],
  },
  {
    type: 'chair',
    label: '獨立餐椅',
    category: 'dining',
    defaultWidth: 46,
    defaultDepth: 48,
    height3d: 26,
    defaultColor: '#EAE0D1',
    defaultShade: '#9B7249',
    zLayer: 'chair',
    paletteKind: 'fabric',
    sizePresets: [
      { label: '標準 46×48', width: 46, depth: 48 },
      { label: '扶手椅 54×52', width: 54, depth: 52 },
    ],
  },
  // 家電與車庫
  {
    type: 'fridge',
    label: '電冰箱',
    category: 'appliance',
    defaultWidth: 70,
    defaultDepth: 72,
    height3d: 58,
    defaultColor: '#E3E7EB',
    defaultShade: '#A9B3BC',
    zLayer: 'furniture',
    paletteKind: 'appliance',
    sizePresets: [
      { label: '窄版 60×68', width: 60, depth: 68 },
      { label: '標準 70×72', width: 70, depth: 72 },
      { label: '對開大冰箱 91×75', width: 91, depth: 75 },
    ],
  },
  {
    type: 'washer',
    label: '洗衣機',
    category: 'appliance',
    defaultWidth: 62,
    defaultDepth: 62,
    height3d: 36,
    defaultColor: '#EFF1F4',
    defaultShade: '#8C97A1',
    zLayer: 'furniture',
    paletteKind: 'appliance',
    sizePresets: [
      { label: '標準 60×60', width: 60, depth: 60 },
      { label: '洗脫烘 64×72', width: 64, depth: 72 },
    ],
  },
  {
    type: 'car',
    label: '汽車 (車庫)',
    category: 'appliance',
    defaultWidth: 460,
    defaultDepth: 185,
    height3d: 48,
    defaultColor: '#DCE2E7',
    defaultShade: '#8D98A3',
    zLayer: 'furniture',
    paletteKind: 'appliance',
    sizePresets: [
      { label: '掀背小車 410×175', width: 410, depth: 175 },
      { label: '標準房車 460×185', width: 460, depth: 185 },
      { label: '休旅 SUV 485×192', width: 485, depth: 192 },
    ],
  },
  // 軟裝植栽
  {
    type: 'rug_rect',
    label: '矩形地毯',
    category: 'decor',
    defaultWidth: 230,
    defaultDepth: 175,
    height3d: 2,
    defaultColor: '#EFE7DA',
    defaultShade: '#C8B8A2',
    zLayer: 'rug',
    paletteKind: 'fabric',
    sizePresets: [
      { label: '200×140', width: 200, depth: 140 },
      { label: '230×175', width: 230, depth: 175 },
      { label: '280×200', width: 280, depth: 200 },
    ],
  },
  {
    type: 'rug_round',
    label: '圓形地毯',
    category: 'decor',
    defaultWidth: 160,
    defaultDepth: 160,
    height3d: 2,
    defaultColor: '#EAE0D1',
    defaultShade: '#BFB09A',
    zLayer: 'rug',
    paletteKind: 'fabric',
    sizePresets: [
      { label: 'Ø120', width: 120, depth: 120 },
      { label: 'Ø160', width: 160, depth: 160 },
      { label: 'Ø200', width: 200, depth: 200 },
    ],
  },
  {
    type: 'plant_fiddle',
    label: '琴葉榕盆栽',
    category: 'decor',
    defaultWidth: 52,
    defaultDepth: 52,
    height3d: 44,
    defaultColor: '#668C61',
    defaultShade: '#4B7247',
    zLayer: 'decor',
    paletteKind: 'fabric',
    sizePresets: [
      { label: '小盆 Ø40', width: 40, depth: 40 },
      { label: '中盆 Ø52', width: 52, depth: 52 },
      { label: '大盆 Ø68', width: 68, depth: 68 },
    ],
  },
  {
    type: 'plant_monstera',
    label: '龜背芋盆栽',
    category: 'decor',
    defaultWidth: 58,
    defaultDepth: 58,
    height3d: 40,
    defaultColor: '#5B8059',
    defaultShade: '#3D5F3B',
    zLayer: 'decor',
    paletteKind: 'fabric',
    sizePresets: [
      { label: '中盆 Ø48', width: 48, depth: 48 },
      { label: '標準 Ø58', width: 58, depth: 58 },
      { label: '大盆 Ø72', width: 72, depth: 72 },
    ],
  },
];

export const FLOOR_MATERIALS: { id: FloorMaterial; label: string }[] = [
  { id: 'oak', label: '日系暖橡木' },
  { id: 'walnut', label: '溫潤胡桃木' },
  { id: 'ash', label: '北歐白蠟木' },
  { id: 'gray_wood', label: '莫蘭迪灰木' },
  { id: 'terrazzo', label: '奶油磨石子' },
];

export const TILE_MATERIALS: { id: TileMaterial; label: string }[] = [
  { id: 'marble', label: '雪白大理石' },
  { id: 'slate', label: '質感岩板灰' },
  { id: 'travertine', label: '暖色洞石磚' },
  { id: 'hex', label: '復古六角磚' },
  { id: 'white', label: '純淨素面磚' },
];

export function getCatalogItem(type: FurnitureType): FurnitureCatalogItem {
  return FURNITURE_CATALOG.find((c) => c.type === type) || FURNITURE_CATALOG[0];
}
