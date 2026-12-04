export type RenderStyle = 'studio3d' | 'watercolor';
export type ViewMode = 'studio3d' | 'watercolor' | 'iso';

export type FloorMaterial = 'oak' | 'walnut' | 'ash' | 'gray_wood' | 'terrazzo';
export type TileMaterial = 'marble' | 'slate' | 'travertine' | 'hex' | 'white';
export type SurfaceMaterial = FloorMaterial | TileMaterial;

export interface RoomFloorZone {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  defaultMaterial: SurfaceMaterial;
}

export interface CustomFloorPatch {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  material: SurfaceMaterial;
}

export type ToolMode =
  | 'select'
  | 'wardrobe_i'
  | 'wardrobe_l'
  | 'curved_cabinet'
  | 'floor_patch'
  | 'text'
  | 'measure'
  | 'calibrate'
  | 'magic_floor'
  | 'magic_tile';

export type TextFontFamily = 'noto_sans' | 'noto_serif' | 'rounded' | 'mono';

export interface TextAnnotation {
  id: string;
  text: string;
  x: number; // cm
  y: number; // cm
  fontFamily: TextFontFamily;
  fontWeight: 300 | 500 | 700; // 300 細黑體, 500 加粗一級, 700 粗體
  fontSize: number; // cm-scaled px (default 18)
  color: string;
}

export interface SnapGuide {
  axis: 'x' | 'y';
  pos: number;
  from: number;
  to: number;
}

export type FurnitureCategory =
  | 'cabinet'
  | 'living'
  | 'bedroom'
  | 'dining'
  | 'appliance'
  | 'decor';

/**
 * 100% 完整涵蓋 NiBO 官網全部 16 類圖塊（含透天車庫汽車、獨立櫃子、餐桌椅組等）
 */
export type FurnitureType =
  | 'wardrobe'
  | 'wardrobe_l'
  | 'cabinet'
  | 'cabinet_l'
  | 'tv_console'
  | 'sofa_i'
  | 'sofa_l'
  | 'bed_double'
  | 'bed_single'
  | 'nightstand'
  | 'fridge'
  | 'washer'
  | 'car'
  | 'dining_set_round'
  | 'dining_set_rect'
  | 'desk'
  | 'coffee_table'
  | 'chair'
  | 'rug_rect'
  | 'rug_round'
  | 'plant_fiddle'
  | 'plant_monstera';

export type ZLayer = 'rug' | 'chair' | 'furniture' | 'table' | 'decor';

export interface Point {
  x: number; // cm
  y: number; // cm
}

export interface ArchWall {
  x: number;
  y: number;
  w: number;
  h: number;
  h3d: number;
}

export interface ArchColumn {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ArchWindow {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  t: number;
  horiz: boolean;
}

export interface ArchSlidingDoor {
  x: number;
  y: number;
  w: number;
  t: number;
}

export interface ArchDoor {
  hx: number;
  hy: number;
  w: number;
  startDeg: number;
  endDeg: number;
  jambAxis: 'x' | 'y';
  jamb1: number;
  jamb2: number;
  jambPos: number;
  wallT: number;
  entry?: boolean;
  ccw?: boolean;
}

export interface RoomLabel {
  name: string;
  ping: string;
  x: number;
  y: number;
  small?: boolean;
}

export interface FurnitureItem {
  id: string;
  type: FurnitureType;
  label: string;
  x: number; // center x (cm)
  y: number; // center y (cm)
  width: number; // cm
  depth: number; // cm
  height3d: number; // cm for 2.5D extrusion
  rotation: number; // degrees 0..359
  color: string;
  shadeColor: string;
  flipX?: boolean;
  flipY?: boolean;
  zLayer: ZLayer;
}

export interface CurvedCabinetItem {
  id: string;
  label: string;
  points: Point[]; // polyline points in cm
  depth: number; // cm
  cornerRadius: number; // cm
  color: string;
  shadeColor: string;
}

/** 客戶上傳墨線圖自動去白底＋魔術棒分層遮罩 */
export interface CustomInkLayer {
  originalDataUrl: string;
  transparentInkDataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  pxPerCm: number; // calibrated scale
  offsetX: number; // cm
  offsetY: number; // cm
  opacity: number;
  /** 魔術棒點擊產生的分區遮罩（木地板 / 磁磚） */
  zoneMasks: {
    id: string;
    surface: 'wood' | 'tile';
    maskDataUrl: string;
  }[];
}

export interface UnitPreset {
  id: string;
  projectId: string;
  code: string;
  name: string;
  subtitle: string;
  pingSummary: string;
  W: number;
  H: number;
  interior: { x: number; y: number; w: number; h: number };
  balcony?: { x: number; y: number; w: number; h: number };
  roomZones: RoomFloorZone[];
  tiles: { x: number; y: number; w: number; h: number }[];
  walls: ArchWall[];
  columns: ArchColumn[];
  shafts: ArchColumn[];
  windows: ArchWindow[];
  slidingDoor?: ArchSlidingDoor;
  doors: ArchDoor[];
  labels: RoomLabel[];
  dims: [number, number, number, number, string, number][];
  sampleFurniture: FurnitureItem[];
  sampleCurvedCabinets: CurvedCabinetItem[];
}

export interface ClearanceWarning {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  distanceCm: number;
  label: string;
}

export interface HistoryState {
  furniture: FurnitureItem[];
  curvedCabinets: CurvedCabinetItem[];
  textAnnotations: TextAnnotation[];
}
